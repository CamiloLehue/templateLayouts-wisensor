const LOCALE = "es-CL";
const DASH = "—";

/**
 * Palette of 12 distinct hex colors for deterministic categorical styling.
 */
export const PALETTE = [
  "#3b82f6",
  "#ef4444",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#14b8a6",
  "#6366f1",
  "#e11d48",
] as const;

/**
 * Format a numeric value with es-CL locale grouping and up to `d` fraction digits.
 */
export function fmtNum(n: number | null | undefined, d = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) {
    return DASH;
  }
  return Number(n).toLocaleString(LOCALE, { maximumFractionDigits: d });
}

/**
 * Format a duration in seconds into compact seconds, minutes, hours, or days.
 */
export function fmtDur(s: number | null | undefined): string {
  if (s === null || s === undefined || Number.isNaN(s)) {
    return DASH;
  }
  const rounded = Math.round(s);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  if (rounded < 3600) {
    return `${Math.floor(rounded / 60)}m ${rounded % 60}s`;
  }
  const hours = Math.floor(rounded / 3600);
  if (hours < 48) {
    return `${hours}h ${Math.floor((rounded % 3600) / 60)}m`;
  }
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/**
 * Format a Unix epoch timestamp (in seconds), treating 0 as a valid timestamp.
 */
export function fmtEpoch(t: number | null | undefined): string {
  if (t === null || t === undefined || Number.isNaN(t)) {
    return DASH;
  }
  return new Date(t * 1000).toLocaleString(LOCALE);
}

/**
 * Format a Unix timestamp (in seconds), returning a dash when falsy.
 */
export function fmtDate(t: number | null | undefined): string {
  if (!t) {
    return DASH;
  }
  return new Date(t * 1000).toLocaleString(LOCALE);
}

/**
 * Format a distance in meters as meters (< 1000) or kilometers (>= 1000).
 */
export function fmtDist(m: number | null | undefined): string {
  if (m === null || m === undefined || Number.isNaN(m)) {
    return DASH;
  }
  if (m >= 1000) {
    return `${fmtNum(m / 1000, 2)} km`;
  }
  return `${fmtNum(m, 0)} m`;
}

/**
 * Deterministically map a string or numeric key to one of the colors in `PALETTE`.
 */
export function colorFor(key: string | number): string {
  let h = 0;
  for (const c of String(key)) {
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  }
  return PALETTE[h % PALETTE.length];
}
