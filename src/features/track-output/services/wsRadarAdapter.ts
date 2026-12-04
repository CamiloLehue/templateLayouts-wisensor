import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  WsRadarBufferedTrackSummary,
  WsRadarChannel,
  WsRadarParseResult,
  WsServerStreamInput,
  WsServerStreamRecord,
  WsServerStreamTestResult,
} from "../types/trackOutput.types";

export const WS_RADAR_CHANNELS: readonly WsRadarChannel[] = [
  "magosRadar",
  "nanoRadar",
  "spotter",
];

interface WsSpeedObj {
  source?: string | number | null;
  parsedValue?: number | null;
}

interface WsPositionInput {
  lat?: number;
  lon?: number;
  lng?: number;
  speed?: WsSpeedObj | number | null;
  heading?: number | null;
  snr?: number | null;
  zona?: string | null;
  ts?: number | string | null;
}

interface WsTrackInput {
  trackId?: string;
  mergedTrackIds?: string[];
  positions?: WsPositionInput[];
  behaviorClass?: string | null;
  rcs?: number | null;
}

const DEFAULT_CHANNEL_PRIORITY: readonly WsRadarChannel[] = [
  "magosRadar",
  "nanoRadar",
  "spotter",
];

/** Sample multi-radar frame matching external `/api-system/wsRadar` schema (safe demo values). */
export const DEFAULT_WS_RADAR_SAMPLE = JSON.stringify(
  {
    nanoRadar: [],
    magosRadar: [
      {
        trackId: "T4497278",
        mergedTrackIds: ["T4497298", "T4497299"],
        trackColor: "#ff4081",
        positions: [
          {
            lat: -42.5334495,
            lon: -73.771633,
            speed: { source: "0.0", parsedValue: 0 },
            heading: 202.1,
            snr: 27.9,
            zona: "Area Libre",
            nivel: 0,
            ts: 1796408391.787,
          },
        ],
        behaviorClass: "bolla",
        behaviorConfidence: 0.726,
        behaviorSource: "cinematica_confinada",
        rcs: 122.93,
      },
    ],
    magosRadarExcluded: ["T4495379"],
    spotter: [],
    actividad: { camaras: [] },
  },
  null,
  2,
);

/** Normalize raw `wsRadar` behavior classes before sending to Analyzer (`bolla` -> `boya`). */
export function normalizeWsBehaviorClass(
  rawClass?: string | null,
): string | null {
  if (!rawClass) return null;
  const trimmed = rawClass.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "bolla") return "boya";
  return trimmed;
}

/** Mask secret query tokens in WebSocket URLs before rendering or logging. */
export function maskWsUrlToken(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  return trimmed.replace(/([?&]token=)[^&\s]+/gi, "$1***");
}

function toIsoTimestamp(rawTs: number | string | null | undefined): string {
  if (typeof rawTs === "number" && Number.isFinite(rawTs)) {
    const ms = rawTs > 1e11 ? rawTs : rawTs * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof rawTs === "string" && rawTs.trim()) {
    const parsedNum = Number(rawTs);
    if (Number.isFinite(parsedNum)) {
      const ms = parsedNum > 1e11 ? parsedNum : parsedNum * 1000;
      return new Date(ms).toISOString();
    }
    const parsedDate = Date.parse(rawTs);
    if (!Number.isNaN(parsedDate)) {
      return new Date(parsedDate).toISOString();
    }
  }
  return new Date().toISOString();
}

function extractSpeed(rawSpeed: WsPositionInput["speed"]): number {
  if (typeof rawSpeed === "number" && Number.isFinite(rawSpeed)) {
    return rawSpeed;
  }
  if (rawSpeed && typeof rawSpeed === "object") {
    if (
      typeof rawSpeed.parsedValue === "number" &&
      Number.isFinite(rawSpeed.parsedValue)
    ) {
      return rawSpeed.parsedValue;
    }
    if (rawSpeed.source !== undefined && rawSpeed.source !== null) {
      const parsed = Number(rawSpeed.source);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

/**
 * Convert an incoming multi-radar `wsRadar` JSON payload into flat Analyzer `points` (`POINT_COLS`).
 */
export function parseWsRadarFrame(
  frameInput: string | Record<string, unknown>,
  options: {
    siteId: number;
    channels?: WsRadarChannel[];
  },
): WsRadarParseResult {
  const payload =
    typeof frameInput === "string"
      ? (JSON.parse(frameInput) as unknown)
      : frameInput;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("El mensaje wsRadar debe ser un objeto JSON.");
  }

  const obj = payload as Record<string, unknown>;
  const hasKnownKey =
    "magosRadar" in obj ||
    "nanoRadar" in obj ||
    "spotter" in obj ||
    "magosRadarExcluded" in obj;
  if (!hasKnownKey) {
    throw new Error(
      "El JSON no contiene canales wsRadar (magosRadar, nanoRadar o spotter).",
    );
  }

  const activeChannels =
    options.channels !== undefined
      ? options.channels
      : [...DEFAULT_CHANNEL_PRIORITY];

  const excludedRaw = Array.isArray(obj.magosRadarExcluded)
    ? obj.magosRadarExcluded
    : [];
  const excludedSet = new Set(
    excludedRaw.map((id) => String(id).trim()).filter(Boolean),
  );

  const byChannel: Record<WsRadarChannel, number> = {
    magosRadar: 0,
    nanoRadar: 0,
    spotter: 0,
  };
  const points: Array<Record<string, unknown>> = [];
  const trackIds: string[] = [];
  const seenTrackIds = new Set<string>();
  let excludedSkipped = 0;

  for (const ch of activeChannels) {
    const rawTracks = Array.isArray(obj[ch]) ? (obj[ch] as WsTrackInput[]) : [];
    for (const track of rawTracks) {
      if (!track || typeof track !== "object") continue;
      const tid = String(track.trackId ?? "").trim();
      if (!tid) continue;
      if (excludedSet.has(tid)) {
        excludedSkipped += 1;
        continue;
      }

      const positions = Array.isArray(track.positions) ? track.positions : [];
      const normalizedCls = normalizeWsBehaviorClass(track.behaviorClass);
      const corrId =
        Array.isArray(track.mergedTrackIds) && track.mergedTrackIds.length > 0
          ? String(track.mergedTrackIds[0])
          : undefined;
      let addedForTrack = 0;

      for (const pos of positions) {
        if (!pos || typeof pos !== "object") continue;
        if (typeof pos.lat !== "number" || typeof (pos.lon ?? pos.lng) !== "number") {
          continue;
        }
        points.push({
          codigo_centro: options.siteId,
          track_id: tid,
          ...(corrId ? { id_correlacion: corrId } : {}),
          fechaDate: toIsoTimestamp(pos.ts),
          clasificacion: normalizedCls ?? "unknown",
          latitud: pos.lat,
          longitud: pos.lon ?? pos.lng,
          heading: typeof pos.heading === "number" ? pos.heading : 0,
          velocidad: extractSpeed(pos.speed),
          snr: typeof pos.snr === "number" ? pos.snr : 0,
          ...(typeof track.rcs === "number" ? { rcs: track.rcs } : {}),
          zona: pos.zona ? String(pos.zona) : "Area Libre",
          modulo: ch,
          artefacto_naval: ch,
        });
        byChannel[ch] += 1;
        addedForTrack += 1;
      }

      if (addedForTrack > 0 && !seenTrackIds.has(tid)) {
        seenTrackIds.add(tid);
        trackIds.push(tid);
      }
    }
  }

  return {
    points,
    trackIds,
    excludedSkipped,
    byChannel,
  };
}

/**
 * Append incoming points into a sliding in-memory per-track buffer (deduplicating timestamps).
 */
export function appendWsBuffer(
  prevBuffer: Record<string, Array<Record<string, unknown>>>,
  incomingPoints: Array<Record<string, unknown>>,
  maxPointsPerTrack = 60,
): Record<string, Array<Record<string, unknown>>> {
  if (incomingPoints.length === 0) return prevBuffer;

  const next: Record<string, Array<Record<string, unknown>>> = { ...prevBuffer };

  for (const pt of incomingPoints) {
    const tid = String(pt.track_id ?? "").trim();
    if (!tid) continue;
    const existing = next[tid] ? [...next[tid]] : [];
    const tsKey = String(pt.fechaDate ?? "");
    const idx = existing.findIndex((item) => String(item.fechaDate ?? "") === tsKey);
    if (idx >= 0) {
      existing[idx] = pt;
    } else {
      existing.push(pt);
    }
    existing.sort((a, b) =>
      String(a.fechaDate ?? "").localeCompare(String(b.fechaDate ?? "")),
    );
    next[tid] =
      existing.length > maxPointsPerTrack
        ? existing.slice(existing.length - maxPointsPerTrack)
        : existing;
  }

  return next;
}

/** Flatten all per-track buffered points into one array suitable for `/api/v1/classify` or `/detections`. */
export function flattenWsBuffer(
  buffer: Record<string, Array<Record<string, unknown>>>,
): Array<Record<string, unknown>> {
  return Object.values(buffer).flat();
}

/** Summarize buffered tracks for display in the `wsRadar` inspector UI. */
export function summarizeWsBuffer(
  buffer: Record<string, Array<Record<string, unknown>>>,
): WsRadarBufferedTrackSummary[] {
  return Object.entries(buffer)
    .map(([trackId, pts]) => {
      const last = pts[pts.length - 1] ?? {};
      return {
        trackId,
        pointCount: pts.length,
        lastTimestampIso: String(last.fechaDate ?? ""),
        lastSourceClass: last.clasificacion ? String(last.clasificacion) : null,
        lastZone: last.zona ? String(last.zona) : null,
      };
    })
    .sort((a, b) => b.lastTimestampIso.localeCompare(a.lastTimestampIso));
}

export const WS_STREAMS_QUERY_KEY = ["track-output", "ws-streams"] as const;

/** HTTP client for server-side 24/7 WebSocket radar streams (`/api/ws-streams*`). */
export const wsStreamsService = {
  list(signal?: AbortSignal): Promise<WsServerStreamRecord[]> {
    return analyzerHttp.get<WsServerStreamRecord[]>("/ws-streams", { signal });
  },
  create(payload: WsServerStreamInput): Promise<WsServerStreamRecord> {
    return analyzerHttp.post<WsServerStreamRecord>("/ws-streams", payload);
  },
  update(
    id: string,
    payload: Partial<WsServerStreamInput>,
  ): Promise<WsServerStreamRecord> {
    return analyzerHttp.put<WsServerStreamRecord>(
      `/ws-streams/${encodeURIComponent(id)}`,
      payload,
    );
  },
  toggle(id: string, enabled?: boolean): Promise<WsServerStreamRecord> {
    return analyzerHttp.post<WsServerStreamRecord>(
      `/ws-streams/${encodeURIComponent(id)}/toggle`,
      enabled === undefined ? {} : { enabled },
    );
  },
  remove(id: string): Promise<{ ok?: boolean }> {
    return analyzerHttp.del<{ ok?: boolean }>(
      `/ws-streams/${encodeURIComponent(id)}`,
    );
  },
  test(payload: Partial<WsServerStreamInput> & { id?: string }): Promise<WsServerStreamTestResult> {
    return analyzerHttp.post<WsServerStreamTestResult>("/ws-streams/test", payload);
  },
};
