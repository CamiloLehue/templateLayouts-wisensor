import type { ReviewTrackRow } from "@/features/review";
import type {
  IntegrationSnippets,
  NormalizedTrackOutputEnvelope,
  NormalizedTrackOutputItem,
  TrackAlertRuleConfig,
  TrackOutputExecutionMode,
  TrackOutputInputMode,
  TrackOutputRunResult,
  TrackVerificationStatus,
  V1ClassifiedTrackRecord,
  V1ClassifyPointsPayload,
  V1ClassifyResponse,
  V1ClassifyTracksPayload,
  V1DetectionsPayload,
  V1DetectionsResponse,
} from "../types/trackOutput.types";

/** Regla anti-robo por defecto (Opción A): alerta en persona o embarcación validada o confiable. */
export const DEFAULT_ALERT_RULE: TrackAlertRuleConfig = {
  categorias: ["persona", "embarcacion"],
  solo_confiables_o_validados: true,
};

export const ENDPOINT_BY_MODE: Record<TrackOutputInputMode, string> = {
  classify_points: "/api/v1/classify",
  classify_tracks: "/api/v1/classify",
  detections: "/api/v1/detections",
  track_get: "/api/v1/tracks/{site_id}/{track_id}",
  ws_radar: "/api/v1/classify",
};

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
}

function buildEvidenceUrl(rawPath?: string | null): string | null {
  if (!rawPath) return null;
  if (/^https?:\/\//i.test(rawPath)) return rawPath;
  const normalizedPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  if (normalizedPath.startsWith("/api/")) return normalizedPath;
  return `${getApiBase()}${normalizedPath}`;
}

async function requestV1Json<T>(
  v1Subpath: string,
  apiKey: string,
  init?: RequestInit,
): Promise<T> {
  const url = `${getApiBase()}${v1Subpath}`;
  const headers: Record<string, string> = {
    "X-API-Key": apiKey,
    ...(init?.body ? { "Content-Type": "application/json" } : {}),
  };
  const response = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const body = (await response.json().catch(() => null)) as
    | (T & { detail?: string; error?: string })
    | null;
  if (!response.ok) {
    const detail =
      body?.detail ||
      body?.error ||
      `Error ${response.status} al consultar ${url}`;
    throw new Error(detail);
  }
  return (body ?? {}) as T;
}

/** Execute `POST /api/v1/classify` (`tracks` or `points`) bypassing `analyzerHttp` auth side effects. */
export function executeClassifyV1(
  apiKey: string,
  payload: V1ClassifyTracksPayload | V1ClassifyPointsPayload,
): Promise<V1ClassifyResponse> {
  return requestV1Json<V1ClassifyResponse>("/v1/classify", apiKey, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Execute `POST /api/v1/detections` (persists incoming points and classifies when active model exists). */
export function executeDetectionsV1(
  apiKey: string,
  payload: V1DetectionsPayload,
): Promise<V1DetectionsResponse> {
  return requestV1Json<V1DetectionsResponse>("/v1/detections", apiKey, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Execute `GET /api/v1/tracks/{site_id}/{track_id}` to fetch full track classification state. */
export function fetchTrackV1(
  apiKey: string,
  siteId: string | number,
  trackId: string,
): Promise<V1ClassifiedTrackRecord> {
  return requestV1Json<V1ClassifiedTrackRecord>(
    `/v1/tracks/${encodeURIComponent(String(siteId))}/${encodeURIComponent(trackId)}`,
    apiKey,
    { method: "GET" },
  );
}

function parseSiteIdFromTrackKey(trackKey: string): number | null {
  const match = trackKey.match(/^(\d+)-/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function resolveStatus(record: V1ClassifiedTrackRecord): TrackVerificationStatus | string {
  if (record.status) return record.status;
  if (record.validated) return "validado";
  if (typeof record.reliable === "boolean") {
    return record.reliable ? "confiable" : "revisar";
  }
  if (typeof record.prediction?.reliable === "boolean") {
    return record.prediction.reliable ? "confiable" : "revisar";
  }
  return record.class || record.final_class || record.prediction?.class
    ? "confiable"
    : "sin_modelo";
}

function resolveCategory(record: V1ClassifiedTrackRecord): string | null {
  return (
    record.final_class ??
    record.validated?.label ??
    record.class ??
    record.prediction?.class ??
    null
  );
}

function resolveConfidencePct(record: V1ClassifiedTrackRecord): number | null {
  const rawConf =
    typeof record.confidence === "number"
      ? record.confidence
      : typeof record.prediction?.confidence === "number"
        ? record.prediction.confidence
        : null;
  if (rawConf === null) return null;
  return Math.round(rawConf * 100);
}

/** Evaluate Option A anti-theft rule on normalized category + verification status. */
export function evaluateTheftAlert(
  category: string | null,
  status: TrackVerificationStatus | string,
  rule: TrackAlertRuleConfig,
): boolean {
  if (!category || !rule.categorias.includes(category)) {
    return false;
  }
  if (rule.solo_confiables_o_validados) {
    return status === "validado" || status === "confiable";
  }
  return status !== "sin_modelo";
}

function mapRecordToNormalized(
  record: V1ClassifiedTrackRecord,
  rule: TrackAlertRuleConfig,
  nowIso: string,
): NormalizedTrackOutputItem {
  const category = resolveCategory(record);
  const status = resolveStatus(record);
  const firstClip = record.evidence?.find((ev) => Boolean(ev.video))?.video ?? null;
  const epochTs = record.validated?.at ?? record.prediction?.predicted_at ?? null;
  const timestampIso = epochTs ? new Date(epochTs * 1000).toISOString() : nowIso;

  return {
    evento_id: record.track_key,
    centro_id: parseSiteIdFromTrackKey(record.track_key),
    track_key: record.track_key,
    clase_fuente: record.source?.normalized ?? record.source?.raw ?? null,
    categoria_final: category,
    estado_verificacion: status,
    confianza_pct: resolveConfidencePct(record),
    margin:
      typeof record.prediction?.margin === "number"
        ? Number(record.prediction.margin.toFixed(3))
        : null,
    probs: record.probs ?? record.prediction?.probs ?? null,
    model_id: record.prediction?.model_id ?? null,
    alerta_robo_sugerida: evaluateTheftAlert(category, status, rule),
    evidencia_video_url: buildEvidenceUrl(firstClip),
    timestamp_iso: timestampIso,
  };
}

function extractRecords(
  mode: TrackOutputInputMode,
  raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord,
): V1ClassifiedTrackRecord[] {
  if (mode === "track_get") {
    return [raw as V1ClassifiedTrackRecord];
  }
  if (mode === "detections") {
    return (raw as V1DetectionsResponse).results ?? [];
  }
  return (raw as V1ClassifyResponse).results ?? [];
}

/** Normalize any `/api/v1/*` backend response shape into a unified external anti-theft envelope. */
export function normalizeTrackOutputs(params: {
  mode: TrackOutputInputMode;
  executionMode: TrackOutputExecutionMode;
  rule: TrackAlertRuleConfig;
  raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
  generatedAtIso?: string;
  sourceEndpointOverride?: string;
}): NormalizedTrackOutputEnvelope {
  const nowIso = params.generatedAtIso ?? new Date().toISOString();
  const records = extractRecords(params.mode, params.raw);
  const resultados = records.map((rec) =>
    mapRecordToNormalized(rec, params.rule, nowIso),
  );

  const detRaw =
    params.mode === "detections" ||
    (params.mode === "ws_radar" &&
      "received" in params.raw &&
      "inserted" in params.raw)
      ? (params.raw as V1DetectionsResponse)
      : undefined;

  return {
    generado_en: nowIso,
    modo_ejecucion: params.executionMode,
    fuente_endpoint: params.sourceEndpointOverride ?? ENDPOINT_BY_MODE[params.mode],
    regla_alerta: params.rule,
    ...(detRaw
      ? {
          ingesta: {
            recibidos: detRaw.received ?? 0,
            insertados: detRaw.inserted ?? 0,
            tracks: detRaw.tracks ?? 0,
          },
        }
      : {}),
    total: resultados.length,
    resultados,
  };
}

function parseProbsSafely(
  raw: ReviewTrackRow["probs"],
): Record<string, number> | undefined {
  if (!raw) return undefined;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, number>;
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Build both the native `/api/v1/classify` response and normalized alert envelope
 * from recent server tracks (`POST /review/tracks`).
 */
export function buildRecentTracksPreviewResult(
  rows: readonly ReviewTrackRow[],
  rule: TrackAlertRuleConfig,
  activeModelId?: string | null,
): TrackOutputRunResult | null {
  if (!rows || rows.length === 0) return null;

  const limited = rows.slice(0, 4);
  const records: V1ClassifiedTrackRecord[] = limited.map((row) => {
    const status: TrackVerificationStatus = row.label
      ? "validado"
      : row.pred
        ? row.reliable
          ? "confiable"
          : "revisar"
        : "sin_modelo";

    const probs = parseProbsSafely(row.probs);
    return {
      track_key: row.track_key,
      final_class: row.label ?? row.pred ?? null,
      status,
      validated: row.label
        ? { label: row.label, at: row.t_end || undefined }
        : null,
      prediction: row.pred
        ? {
            class: row.pred,
            confidence: typeof row.conf === "number" ? row.conf : 0,
            reliable: Boolean(row.reliable),
            probs,
            model_id: activeModelId ?? undefined,
            predicted_at: row.t_end || undefined,
          }
        : null,
      source: {
        raw: row.clasificacion ?? row.clase_fuente ?? null,
        normalized: row.clase_fuente ?? null,
      },
    };
  });

  const maxEpoch = Math.max(...limited.map((r) => r.t_end || 0), 0);
  const raw: V1ClassifyResponse = { results: records };
  const normalized = normalizeTrackOutputs({
    mode: "classify_tracks",
    executionMode: "api_real",
    rule,
    raw,
    generatedAtIso: maxEpoch
      ? new Date(maxEpoch * 1000).toISOString()
      : new Date().toISOString(),
  });
  return { raw, normalized };
}

/**
 * Convert recent server tracks (`POST /review/tracks`) into a live-output preview envelope
 * so operators immediately see how Analyzer categorizes tracks upon opening `/salida-tracks`.
 */
export function buildRecentTracksPreview(
  rows: readonly ReviewTrackRow[],
  rule: TrackAlertRuleConfig,
  activeModelId?: string | null,
): NormalizedTrackOutputEnvelope | null {
  return buildRecentTracksPreviewResult(rows, rule, activeModelId)?.normalized ?? null;
}

/** Build authentic JSON preset aligned with `rt_detalle` (`POINT_COLS`) for the chosen input mode. */
export function buildDefaultInputPayload(
  mode: TrackOutputInputMode,
  sampleTrackKey = "265-208287",
): string {
  const [rawSite, ...trackParts] = sampleTrackKey.split("-");
  const siteNum = Number(rawSite) || 265;
  const trackStr = trackParts.join("-") || "208287";

  if (mode === "classify_tracks") {
    return JSON.stringify({ tracks: [sampleTrackKey] }, null, 2);
  }

  const now = Date.now();
  const points = [
    {
      codigo_centro: siteNum,
      track_id: trackStr,
      fechaDate: new Date(now - 30_000).toISOString(),
      clasificacion: "boatSmall",
      latitud: -42.6121,
      longitud: -73.7512,
      heading: 118.4,
      velocidad: 2.3,
      snr: 16.8,
      rcs: 12.4,
      tasa_giro: 0.45,
      zona: "Perímetro Bahía",
      modulo: "Módulo Norte",
    },
    {
      codigo_centro: siteNum,
      track_id: trackStr,
      fechaDate: new Date(now).toISOString(),
      clasificacion: "boatSmall",
      latitud: -42.6119,
      longitud: -73.7507,
      heading: 121.0,
      velocidad: 2.5,
      snr: 17.2,
      rcs: 12.9,
      tasa_giro: 0.32,
      zona: "Perímetro Bahía",
      modulo: "Módulo Norte",
    },
  ];

  if (mode === "detections") {
    return JSON.stringify({ points, classify: true }, null, 2);
  }

  return JSON.stringify({ points }, null, 2);
}

/** Deterministic client-only demo execution clearly flagged as `simulado`. */
export function simulateTrackOutputFlow(
  mode: TrackOutputInputMode,
  options: {
    rule: TrackAlertRuleConfig;
    siteId?: number;
    trackId?: string;
  },
): TrackOutputRunResult {
  const site = options.siteId ?? 265;
  const track = options.trackId || "208287";
  const key = `${site}-${track}`;
  const nowEpoch = Math.floor(Date.now() / 1000);

  let raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;

  if (mode === "ws_radar") {
    raw = {
      results: [
        {
          track_key: key,
          final_class: "boya",
          status: "confiable",
          prediction: {
            class: "boya",
            confidence: 0.73,
            margin: 0.41,
            reliable: true,
            probs: { boya: 0.73, embarcacion: 0.19, persona: 0.08 },
            model_id: "demo-rf-sim",
            predicted_at: nowEpoch,
          },
          source: { raw: "bolla", normalized: "boya" },
        },
      ],
    };
  } else if (mode === "classify_points") {
    raw = {
      results: [
        {
          track_key: key,
          class: "embarcacion",
          confidence: 0.94,
          reliable: true,
          probs: { embarcacion: 0.94, persona: 0.04, boya: 0.02 },
        },
      ],
    };
  } else if (mode === "detections") {
    raw = {
      received: 2,
      inserted: 2,
      tracks: 1,
      results: [
        {
          track_key: key,
          final_class: "persona",
          status: "confiable",
          prediction: {
            class: "persona",
            confidence: 0.92,
            margin: 0.64,
            reliable: true,
            probs: { persona: 0.92, embarcacion: 0.06, boya: 0.02 },
            model_id: "demo-rf-sim",
            predicted_at: nowEpoch,
          },
          source: { raw: "unknown", normalized: "desconocido" },
          evidence: [],
        },
      ],
    };
  } else {
    const record: V1ClassifiedTrackRecord = {
      track_key: key,
      final_class: "embarcacion",
      status: "confiable",
      validated: null,
      prediction: {
        class: "embarcacion",
        confidence: 0.95,
        margin: 0.72,
        reliable: true,
        probs: { embarcacion: 0.95, persona: 0.03, boya: 0.02 },
        model_id: "demo-rf-sim",
        predicted_at: nowEpoch,
      },
      source: { raw: "boatSmall", normalized: "embarcacion" },
      evidence: [
        {
          id: "demo-ev-1",
          status: "done",
          channel: 1,
          video: "/v1/evidence/demo-ev-1/video",
        },
      ],
    };
    raw = mode === "track_get" ? record : { results: [record] };
  }

  return {
    raw,
    normalized: normalizeTrackOutputs({
      mode,
      executionMode: "simulado",
      rule: options.rule,
      raw,
    }),
  };
}

/** Generate ready-to-copy cURL, TypeScript fetch, and Python integration snippets. */
export function buildIntegrationSnippets(params: {
  mode: TrackOutputInputMode;
  origin: string;
  apiKey: string;
  payloadJson: string;
  siteId: string;
  trackId: string;
  targetEndpointOverride?: "/api/v1/classify" | "/api/v1/detections";
}): IntegrationSnippets {
  const baseOrigin = params.origin.replace(/\/+$/, "");
  const safeKey = params.apiKey.trim() || "TU_API_KEY";
  const resolvedSubpath = params.targetEndpointOverride ?? ENDPOINT_BY_MODE[params.mode];
  const requiredScope =
    resolvedSubpath === "/api/v1/detections" ? "ingest" : "read";

  if (params.mode === "track_get") {
    const endpoint = `${baseOrigin}/api/v1/tracks/${encodeURIComponent(params.siteId || "265")}/${encodeURIComponent(params.trackId || "208287")}`;
    return {
      endpoint,
      method: "GET",
      requiredScope,
      curl: `curl -X GET "${endpoint}" \\\n  -H "X-API-Key: ${safeKey}"`,
      typescript: `const res = await fetch("${endpoint}", {\n  headers: { "X-API-Key": "${safeKey}" },\n});\nconst track = await res.json();`,
      python: `import requests\n\nres = requests.get("${endpoint}", headers={"X-API-Key": "${safeKey}"}, timeout=10)\nprint(res.json())`,
    };
  }

  const endpoint = `${baseOrigin}${resolvedSubpath}`;
  const compactPayload = params.payloadJson.replace(/\s+/g, " ").trim();

  return {
    endpoint,
    method: "POST",
    requiredScope,
    curl: `curl -X POST "${endpoint}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${safeKey}" \\\n  -d '${compactPayload}'`,
    typescript: `const res = await fetch("${endpoint}", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    "X-API-Key": "${safeKey}",\n  },\n  body: JSON.stringify(${compactPayload}),\n});\nconst output = await res.json();`,
    python: `import json\nimport requests\n\npayload = json.loads(${JSON.stringify(compactPayload)})\nres = requests.post(\n  "${endpoint}",\n  headers={"X-API-Key": "${safeKey}"},\n  json=payload,\n  timeout=10,\n)\nprint(res.json())`,
  };
}
