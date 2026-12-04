import { fmtNum } from "@/utils/format";
import type {
  AlertEventDetails,
  AlertSeverity,
  LivePlaybackClock,
  LiveSiteStatus,
  LiveTrailItem,
} from "../types/live.types";

/** Lightweight external channel pushing playback clock updates without re-rendering map parents. */
export interface PlaybackClockChannel {
  get: () => LivePlaybackClock | null;
  set: (next: LivePlaybackClock) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createPlaybackClockChannel(): PlaybackClockChannel {
  let current: LivePlaybackClock | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (next: LivePlaybackClock) => {
      current = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Visual metadata for each live site replication status. */
export const LIVE_STATUS_META: Record<
  LiveSiteStatus,
  { label: string; shortLabel: string; color: string; chipClass: string }
> = {
  en_vivo: {
    label: "EN VIVO",
    shortLabel: "En operación",
    color: "#10b981",
    chipClass: "from-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
  },
  retrasado: {
    label: "RETRASADO",
    shortLabel: "Retrasado",
    color: "#f59e0b",
    chipClass: "from-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300",
  },
  detenido: {
    label: "DETENIDO",
    shortLabel: "Detenido",
    color: "#ef4444",
    chipClass: "from-red-500/15 border-red-500/40 text-red-700 dark:text-red-300",
  },
  sin_datos: {
    label: "SIN DATOS",
    shortLabel: "Sin datos",
    color: "#64748b",
    chipClass: "from-slate-500/15 border-slate-500/40 text-slate-700 dark:text-slate-300",
  },
};

/** Visual metadata for alert severities. */
export const ALERT_SEVERITY_META: Record<
  AlertSeverity,
  { label: string; color: string; badgeClass: string }
> = {
  critica: {
    label: "CRÍTICA",
    color: "#dc2626",
    badgeClass: "bg-red-600/20 text-red-300 border-red-500/40",
  },
  alta: {
    label: "ALTA",
    color: "#ef4444",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  },
  media: {
    label: "MEDIA",
    color: "#f59e0b",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  },
  baja: {
    label: "BAJA",
    color: "#38bdf8",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  },
};

const DETAIL_FORMATTERS: Record<
  string,
  [string, (value: number) => string]
> = {
  posiciones_dentro: ["dentro", (v) => `${fmtNum(v)} pos.`],
  permanencia_s: ["permanencia", (v) => `${fmtNum(v, 0)} s`],
  distancia_min_m: ["dist. mínima", (v) => `${fmtNum(v, 0)} m`],
  distancia_inicial_m: ["venía de", (v) => `${fmtNum(v, 0)} m`],
  velocidad_max_ms: ["vel. máx.", (v) => `${fmtNum(v, 1)} m/s`],
  duracion_cerca_s: ["rondando", (v) => `${fmtNum(v / 60, 1)} min`],
  rectitud: ["rectitud", (v) => fmtNum(v, 2)],
  detenido_s: ["detenido", (v) => `${fmtNum(v, 0)} s`],
  distancia_zona_m: ["a la zona", (v) => `${fmtNum(v, 0)} m`],
};

/** Format an elapsed relative age from an epoch timestamp in seconds. */
export function formatRelativeAgo(
  epochSeconds?: number | null,
  nowSeconds = Date.now() / 1000,
): string {
  if (!epochSeconds) {
    return "—";
  }
  const s = Math.max(0, nowSeconds - epochSeconds);
  if (s < 60) {
    return `${Math.round(s)} s`;
  }
  if (s < 3600) {
    return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  }
  if (s < 86400) {
    return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  }
  return `${Math.floor(s / 86400)} d`;
}

/** Compact relative age label (`45s`, `3m05`, `2h15`) for track feeds. */
export function formatShortAgo(
  epochSeconds?: number | null,
  nowSeconds = Date.now() / 1000,
): string {
  if (!epochSeconds) {
    return "—";
  }
  const s = Math.max(0, nowSeconds - epochSeconds);
  if (s < 60) {
    return `${Math.round(s)}s`;
  }
  if (s < 3600) {
    return `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, "0")}`;
  }
  return `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
}

/** Convert rule evaluation telemetry metrics into human-readable Spanish chips. */
export function formatDetailChips(details?: AlertEventDetails): string[] {
  if (!details) {
    return [];
  }
  const chips: string[] = [];
  for (const [key, rawVal] of Object.entries(details)) {
    const entry = DETAIL_FORMATTERS[key];
    if (!entry || rawVal == null) {
      continue;
    }
    const num = Number(rawVal);
    if (!Number.isFinite(num)) {
      continue;
    }
    chips.push(`${entry[0]} ${entry[1](num)}`);
  }
  return chips;
}

const ENDED_THRESHOLD_S = 25;

function lastIndexBefore(absTimes: number[], clockEpoch: number): number {
  let lo = 0;
  let hi = absTimes.length - 1;
  let match = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (absTimes[mid] <= clockEpoch) {
      match = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return match;
}

export interface LiveLineFeatureProperties {
  track_key: string;
  label: string;
  color: string;
  opacity: number;
  ended: boolean;
}

export interface LiveHeadFeatureProperties {
  track_key: string;
  label: string;
  color: string;
  bearing: number;
  speed: number | null;
  isHot: boolean;
}

export interface LivePlaybackCollections {
  lines: GeoJSON.FeatureCollection<GeoJSON.LineString, LiveLineFeatureProperties>;
  heads: GeoJSON.FeatureCollection<GeoJSON.Point, LiveHeadFeatureProperties>;
  activeCount: number;
}

/**
 * Compute `[lon, lat]` interpolated GeoJSON FeatureCollections for Mapbox GPU
 * `source.setData()` playback at a delayed `clockEpoch` timestamp.
 */
export function buildLivePlaybackFeatureCollections(
  trails: LiveTrailItem[],
  clockEpoch: number,
  tailSeconds = 120,
  hotTrackKeys?: Set<string>,
  preparedAbsTimes?: number[][],
): LivePlaybackCollections {
  const lineFeatures: Array<
    GeoJSON.Feature<GeoJSON.LineString, LiveLineFeatureProperties>
  > = [];
  const headFeatures: Array<
    GeoJSON.Feature<GeoJSON.Point, LiveHeadFeatureProperties>
  > = [];
  let activeCount = 0;

  for (let i = 0; i < trails.length; i += 1) {
    const tr = trails[i];
    if (!tr.pts?.length || !tr.ts?.length || tr.pts.length !== tr.ts.length) {
      continue;
    }
    const abs = preparedAbsTimes?.[i] ?? tr.ts.map((offset) => tr.t0 + offset);
    const k = lastIndexBefore(abs, clockEpoch);
    if (k < 0) {
      continue;
    }
    const ageAfterEnd = clockEpoch - abs[abs.length - 1];
    if (ageAfterEnd > tailSeconds) {
      continue;
    }

    const ended = k === abs.length - 1 && clockEpoch - abs[k] > ENDED_THRESHOLD_S;
    const tailStartIdx = Math.max(
      0,
      lastIndexBefore(abs, clockEpoch - tailSeconds) + 1,
    );

    let headLat = tr.pts[k][0];
    let headLon = tr.pts[k][1];
    if (k < abs.length - 1) {
      const span = Math.max(0.001, abs[k + 1] - abs[k]);
      const frac = Math.max(0, Math.min(1, (clockEpoch - abs[k]) / span));
      headLat += (tr.pts[k + 1][0] - tr.pts[k][0]) * frac;
      headLon += (tr.pts[k + 1][1] - tr.pts[k][1]) * frac;
    }

    const lineCoords: Array<[number, number]> = tr.pts
      .slice(tailStartIdx, k + 1)
      .filter((pt) => Number.isFinite(pt[0]) && Number.isFinite(pt[1]))
      .map((pt) => [pt[1], pt[0]]);

    if (Number.isFinite(headLat) && Number.isFinite(headLon)) {
      lineCoords.push([headLon, headLat]);
    }

    if (lineCoords.length >= 2) {
      lineFeatures.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: lineCoords },
        properties: {
          track_key: tr.track_key,
          label: tr.raw || tr.clase,
          color: tr.color || "#38bdf8",
          opacity: ended ? 0.3 : 0.92,
          ended,
        },
      });
    }

    if (!ended && Number.isFinite(headLat) && Number.isFinite(headLon)) {
      activeCount += 1;
      headFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [headLon, headLat] },
        properties: {
          track_key: tr.track_key,
          label: tr.raw || tr.clase,
          color: tr.color || "#38bdf8",
          bearing: Number.isFinite(tr.heading) ? Number(tr.heading) : 0,
          speed: tr.speed ?? null,
          isHot: Boolean(hotTrackKeys?.has(tr.track_key)),
        },
      });
    }
  }

  return {
    lines: { type: "FeatureCollection", features: lineFeatures },
    heads: { type: "FeatureCollection", features: headFeatures },
    activeCount,
  };
}

let sharedAudioCtx: AudioContext | null = null;

/** Play an unobtrusive Web Audio chime when new alerts arrive. */
export function beepAlert(severity: AlertSeverity = "media"): void {
  try {
    const Ctor =
      typeof window !== "undefined"
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        : undefined;
    if (!Ctor) {
      return;
    }
    sharedAudioCtx ||= new Ctor();
    const tones =
      severity === "critica" || severity === "alta" ? [880, 660, 880] : [660];
    tones.forEach((freq, idx) => {
      if (!sharedAudioCtx) return;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      const startAt = sharedAudioCtx.currentTime + idx * 0.18;
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.15, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.16);
      osc.connect(gain).connect(sharedAudioCtx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.17);
    });
  } catch {
    // Web Audio may be blocked by browser autoplay policies
  }
}
