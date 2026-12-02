import { fmtNum } from "@/utils/format";
import type {
  ClassCheckWindowDays,
  ClassPairKey,
  RadarClassKey,
} from "../types/classification.types";

/** Color tokens shared across ClassCheck charts, gauges, and badges. */
export const CLASS_PALETTE = {
  persona: "#fb7185",
  boya: "#fbbf24",
  embarcacion: "#22d3ee",
  track: "#f8fafc",
  personaBand: "rgba(251, 113, 133, .16)",
  boyaBand: "rgba(251, 191, 36, .14)",
  embarcacionBand: "rgba(34, 211, 238, .13)",
  muted: "#8a96b8",
  grid: "#1e293b",
} as const;

/** Feature group badge and bar colors. */
export const GROUP_COLORS: Record<string, string> = {
  Movimiento: "#38bdf8",
  Señal: "#a78bfa",
};

/** Singular display labels per radar class. */
export const CLASS_LABEL: Record<string, string> = {
  persona: "Persona",
  boya: "Boya",
  embarcacion: "Embarcación",
};

/** Plural display labels per radar class. */
export const CLASS_PLURAL: Record<string, string> = {
  persona: "personas",
  boya: "boyas",
  embarcacion: "embarcaciones",
};

/** Ordered class comparison pairs for ClassCheck and TrackClassCheck. */
export const CLASS_PAIRS: ReadonlyArray<
  readonly [ClassPairKey, string, readonly RadarClassKey[]]
> = [
  ["persona-boya", "Persona · Boya", ["persona", "boya"]],
  ["embarcacion-boya", "Embarcación · Boya", ["embarcacion", "boya"]],
  ["embarcacion-persona", "Embarcación · Persona", ["embarcacion", "persona"]],
  ["todas", "Las tres", ["persona", "embarcacion", "boya"]],
];

/** Explanatory notes for each directed source-vs-behavior suspect list. */
export const SUSPECT_TEXT: Record<string, string> = {
  persona_como_boya:
    "Posibles falsas alarmas de intrusión: objetos fijos o clutter clasificados como persona.",
  boya_como_persona:
    "Riesgo de intrusión no detectada: movimiento de persona clasificado como boya.",
  embarcacion_como_boya:
    "Embarcaciones que se comportan como objeto fijo: fondeadas, jaulas o reflejos clasificados como embarcación.",
  boya_como_embarcacion:
    "Riesgo de embarcación no detectada: desplazamiento y firma de embarcación clasificados como boya.",
  embarcacion_como_persona:
    "Movimiento lento y errático de persona etiquetado como embarcación: personas en pasarelas, botes pequeños o confusión de radar.",
  persona_como_embarcacion:
    "Se desplazan como embarcación pero la fuente dice persona: posible bote o lancha clasificado como persona.",
};

/** Available lookback windows in ClassCheck. */
export const CLASSCHECK_WINDOWS: ReadonlyArray<
  readonly [ClassCheckWindowDays, string]
> = [
  [1, "24 h"],
  [3, "3 días"],
  [7, "7 días"],
  [14, "14 días"],
  [30, "30 días"],
];

/** Evolution metrics displayed in the track age-curves grid. */
export const AGE_SERIES_META: ReadonlyArray<readonly [string, string, string]> = [
  ["snr", "SNR", "dB"],
  ["rcs_instantaneo", "RCS instantáneo", "m²"],
  ["velocidad", "Velocidad", "m/s"],
  ["tasa_giro", "Tasa de giro", "°/s"],
  ["varianza_doppler", "Varianza Doppler", ""],
  ["rango", "Rango al radar", "m"],
];

/** Resolve the list of radar classes represented by a `pair` key. */
export function classesOf(pair?: string | null): RadarClassKey[] {
  const match = CLASS_PAIRS.find(([key]) => key === pair) ?? CLASS_PAIRS[0];
  return [...match[2]];
}

/** Return the stroke/accent color for a radar class key. */
export function classColor(classKey: string): string {
  if (classKey === "persona") return CLASS_PALETTE.persona;
  if (classKey === "boya") return CLASS_PALETTE.boya;
  if (classKey === "embarcacion") return CLASS_PALETTE.embarcacion;
  return "#94a3b8";
}

/** Return the translucent band fill color for a radar class key. */
export function classBandColor(classKey: string): string {
  if (classKey === "persona") return CLASS_PALETTE.personaBand;
  if (classKey === "boya") return CLASS_PALETTE.boyaBand;
  if (classKey === "embarcacion") return CLASS_PALETTE.embarcacionBand;
  return "rgba(148, 163, 184, .12)";
}

/** Return the capitalized label for a radar class key. */
export function classLabel(classKey: string): string {
  return CLASS_LABEL[classKey] ?? classKey;
}

/** Return the lowercase label for a radar class key. */
export function classLowerLabel(classKey?: string | null): string {
  if (!classKey) return "";
  return (CLASS_LABEL[classKey] ?? classKey).toLowerCase();
}

/** Return the plural label for a radar class key. */
export function classPlural(classKey: string): string {
  return CLASS_PLURAL[classKey] ?? classKey;
}

/** Capitalize the first character of a string. */
export function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Format a `[0, 1]` ratio as a localized percentage string. */
export function fmtRatioPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${fmtNum(value * 100, digits)}%`;
}

/** Format a `[0, 1]` ML metric ratio with fixed 1-decimal dot percentage. */
export function fmtMlPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${(value * 100).toFixed(1)}%`;
}

/** Format a feature value with precision adapted to magnitude and optional unit. */
export function fmtFeatureValue(
  value: number | null | undefined,
  unit?: string,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
  const unitSuffix = unit && unit !== "CV" ? ` ${unit}` : "";
  return `${fmtNum(value, digits)}${unitSuffix}`;
}
