import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  NormalizedTrackOutputEnvelope,
  NormalizedTrackOutputItem,
  PlatformCreatedKey,
  PlatformIngestResponse,
  PlatformOutputResponse,
  PlatformPipelineInput,
  PlatformPipelineRecord,
  PlatformTestResult,
  TrackOutputExecutionMode,
} from "../types/trackOutput.types";

export const PLATFORMS_QUERY_KEY = ["track-output", "platforms"] as const;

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

async function requestPlatformV1Json<T>(
  subpath: string,
  apiKey: string,
  init?: RequestInit,
): Promise<T> {
  const url = `${getApiBase()}${subpath}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      "X-API-Key": apiKey,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const body = (await response.json().catch(() => null)) as
    | (T & { detail?: string; error?: string })
    | null;
  if (!response.ok) {
    throw new Error(
      body?.detail ||
        body?.error ||
        `Error ${response.status} al consultar ${url}`,
    );
  }
  return (body ?? {}) as T;
}

/** Client for managing isolated external platform pipelines (`/api/platforms*`). */
export const platformsService = {
  list(signal?: AbortSignal): Promise<PlatformPipelineRecord[]> {
    return analyzerHttp.get<PlatformPipelineRecord[]>("/platforms", { signal });
  },
  get(id: string, signal?: AbortSignal): Promise<PlatformPipelineRecord> {
    return analyzerHttp.get<PlatformPipelineRecord>(
      `/platforms/${encodeURIComponent(id)}`,
      { signal },
    );
  },
  create(payload: PlatformPipelineInput): Promise<PlatformPipelineRecord> {
    return analyzerHttp.post<PlatformPipelineRecord>("/platforms", payload);
  },
  update(
    id: string,
    payload: Partial<PlatformPipelineInput>,
  ): Promise<PlatformPipelineRecord> {
    return analyzerHttp.put<PlatformPipelineRecord>(
      `/platforms/${encodeURIComponent(id)}`,
      payload,
    );
  },
  toggle(id: string, enabled?: boolean): Promise<PlatformPipelineRecord> {
    return analyzerHttp.post<PlatformPipelineRecord>(
      `/platforms/${encodeURIComponent(id)}/toggle`,
      enabled === undefined ? {} : { enabled },
    );
  },
  remove(id: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(
      `/platforms/${encodeURIComponent(id)}`,
    );
  },
  testInput(
    payload: Partial<PlatformPipelineInput> & { id?: string },
  ): Promise<PlatformTestResult> {
    return analyzerHttp.post<PlatformTestResult>("/platforms/test", payload);
  },
  rotateKey(
    id: string,
    opts?: { name?: string; revoke_previous?: boolean },
  ): Promise<PlatformCreatedKey> {
    return analyzerHttp.post<PlatformCreatedKey>(
      `/platforms/${encodeURIComponent(id)}/keys`,
      opts ?? {},
    );
  },
  previewOutput(
    id: string,
    opts?: { limit?: number; onlyAlerts?: boolean },
    signal?: AbortSignal,
  ): Promise<PlatformOutputResponse> {
    const params = new URLSearchParams();
    if (opts?.limit) params.set("limit", String(opts.limit));
    if (opts?.onlyAlerts) params.set("only_alerts", "true");
    const qs = params.toString();
    return analyzerHttp.get<PlatformOutputResponse>(
      `/platforms/${encodeURIComponent(id)}/preview-output${qs ? `?${qs}` : ""}`,
      { signal },
    );
  },
};

/** Direct external API push (`POST /api/v1/platforms/{slug}/ingest`) authenticated via `X-API-Key`. */
export function ingestPlatformV1(
  slug: string,
  apiKey: string,
  payload: unknown,
): Promise<PlatformIngestResponse> {
  return requestPlatformV1Json<PlatformIngestResponse>(
    `/v1/platforms/${encodeURIComponent(slug)}/ingest`,
    apiKey,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

/** Direct isolated platform output fetch (`GET /api/v1/platforms/{slug}/output`). */
export function fetchPlatformOutputV1(
  slug: string,
  apiKey: string,
  opts?: { limit?: number; onlyAlerts?: boolean },
): Promise<PlatformOutputResponse> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.onlyAlerts) params.set("only_alerts", "true");
  const qs = params.toString();
  return requestPlatformV1Json<PlatformOutputResponse>(
    `/v1/platforms/${encodeURIComponent(slug)}/output${qs ? `?${qs}` : ""}`,
    apiKey,
    { method: "GET" },
  );
}

/** Adapts `/api/v1/platforms/{slug}/output` or `/preview-output` into the standard UI envelope. */
export function adaptPlatformOutputToEnvelope(
  resp: PlatformOutputResponse,
  executionMode: TrackOutputExecutionMode = "api_real",
): NormalizedTrackOutputEnvelope {
  const resultados: NormalizedTrackOutputItem[] = (resp.resultados ?? []).map(
    (rec, idx) => {
      const [sitePart] = rec.track_key.split("-");
      const parsedSite = Number(sitePart);
      const centroId =
        rec.codigo_centro ?? (Number.isFinite(parsedSite) ? parsedSite : null);
      const conf =
        typeof rec.prediction?.confidence === "number"
          ? Math.round(rec.prediction.confidence * 100)
          : null;
      const evVideo = rec.evidence?.[0]?.video ?? null;
      return {
        evento_id: `${resp.platform.slug}:${rec.track_key}#${idx}`,
        centro_id: centroId,
        track_key: rec.track_key,
        clase_fuente:
          rec.source?.normalized ?? rec.source?.raw ?? null,
        categoria_final: rec.categoria_final ?? rec.final_class ?? null,
        estado_verificacion:
          rec.estado_verificacion ?? rec.status ?? "sin_modelo",
        confianza_pct: conf,
        margin:
          typeof rec.prediction?.margin === "number"
            ? Number(rec.prediction.margin.toFixed(3))
            : null,
        probs: rec.prediction?.probs ?? null,
        model_id: rec.prediction?.model_id ?? null,
        alerta_robo_sugerida: Boolean(rec.alerta_robo_sugerida),
        evidencia_video_url: buildEvidenceUrl(evVideo),
        timestamp_iso: rec.updated_at
          ? new Date(rec.updated_at * 1000).toISOString()
          : resp.generado_en,
      };
    },
  );

  return {
    generado_en: resp.generado_en,
    modo_ejecucion: executionMode,
    fuente_endpoint: `/api/v1/platforms/${resp.platform.slug}/output`,
    regla_alerta: resp.regla_alerta,
    total: resp.total ?? resultados.length,
    resultados,
  };
}

/** Generates copy-ready integration endpoints and commands dedicated to one platform. */
export function buildPlatformSnippets(
  platform: PlatformPipelineRecord,
  origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:8000",
  apiKey?: string,
) {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const keyToken = apiKey?.trim() || `<API_KEY_DE_${platform.slug.toUpperCase()}>`;
  const ingestUrl = `${cleanOrigin}${platform.ingest_endpoint}`;
  const outputUrl = `${cleanOrigin}${platform.output_endpoint}`;
  return {
    ingestUrl,
    outputUrl,
    outputCurl: `curl -sS "${outputUrl}?limit=50" \\\n  -H "X-API-Key: ${keyToken}"`,
    ingestCurl: `curl -sS -X POST "${ingestUrl}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${keyToken}" \\\n  -d '{"points":[{"track_id":"T-101","lat":-42.53,"lon":-73.77,"velocidad":2.1,"clasificacion":"boatSmall"}]}'`,
    outputPython: `import httpx\nr = httpx.get("${outputUrl}", headers={"X-API-Key": "${keyToken}"})\nprint(r.json()["resultados"])`,
  };
}
