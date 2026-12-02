import type {
  AgeCurveClassData,
  AgeCurveSeriesMetric,
  TrackSeriesData,
} from "../types/classification.types";

/** Unified chart point on the track age axis (`age` in seconds). */
export type AgeChartPoint = {
  age: number;
  track?: number | null;
} & Record<string, number | [number, number] | null | undefined>;

/**
 * Merge class-level age quartile curves (`q25`, `q50`, `q75`) and an optional
 * single-track series onto a shared sorted `age` axis for Recharts.
 */
export function buildAgeSeriesPoints(
  metricKey: string,
  classes: readonly string[],
  ageCurves?: Record<string, AgeCurveClassData>,
  trackSeries?: TrackSeriesData,
): AgeChartPoint[] {
  const byAge = new Map<number, AgeChartPoint>();

  const ensurePoint = (age: number): AgeChartPoint => {
    const rounded = Math.round(age * 100) / 100;
    let point = byAge.get(rounded);
    if (!point) {
      point = { age: rounded };
      byAge.set(rounded, point);
    }
    return point;
  };

  const trackAges = trackSeries?.age ?? [];
  const hasTrack = trackAges.length > 0;
  const maxTrackAge = hasTrack
    ? trackAges.reduce((max, val) => (val > max ? val : max), -Infinity)
    : 0;
  const ageCutoff = hasTrack ? Math.max(maxTrackAge + 10, 15) : Infinity;

  if (trackSeries?.age?.length && Array.isArray(trackSeries[metricKey])) {
    const values = trackSeries[metricKey];
    trackSeries.age.forEach((rawAge, idx) => {
      if (rawAge === null || rawAge === undefined || Number.isNaN(rawAge)) {
        return;
      }
      const point = ensurePoint(rawAge);
      point.track = values[idx] ?? null;
    });
  }

  for (const classKey of classes) {
    const curve = ageCurves?.[classKey];
    const metric = curve?.[metricKey] as AgeCurveSeriesMetric | undefined;
    if (!curve?.age?.length || !metric || Array.isArray(metric)) {
      continue;
    }
    curve.age.forEach((rawAge, idx) => {
      const centerAge = rawAge + 2.5;
      if (centerAge > ageCutoff) {
        return;
      }
      const point = ensurePoint(centerAge);
      const lo = metric.q25[idx];
      const med = metric.q50[idx];
      const hi = metric.q75[idx];
      if (lo != null && hi != null) {
        point[`band_${classKey}`] = [lo, hi];
      }
      if (med != null) {
        point[`q50_${classKey}`] = med;
      }
    });
  }

  return [...byAge.values()].sort((a, b) => a.age - b.age);
}
