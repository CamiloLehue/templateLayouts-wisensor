import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtNum } from "@/utils/format";
import { buildAgeSeriesPoints } from "../libs/chartHelpers";
import {
  AGE_SERIES_META,
  CLASS_LABEL,
  CLASS_PALETTE,
  GROUP_COLORS,
  classBandColor,
  classColor,
  classLabel,
  classLowerLabel,
  classPlural,
  fmtRatioPct,
} from "../libs/classCheckConstants";
import type {
  AgeCurveClassData,
  AgeCurveSeriesMetric,
  ClassCheckConsistency,
  ClassCheckFeature,
  RadarClassKey,
} from "../types/classification.types";

/** Props for `ConsistencyMatrix`. */
export interface ConsistencyMatrixProps {
  classes: RadarClassKey[];
  matrix: ClassCheckConsistency["matrix"];
}

function matrixCellBackground(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) {
    return "rgba(15, 23, 42, 0.7)";
  }
  const clamped = Math.max(0, Math.min(1, ratio));
  const alpha = (0.14 + clamped * 0.72).toFixed(2);
  return `rgba(37, 99, 235, ${alpha})`;
}

/**
 * Source-label vs. observed-behavior consistency matrix table.
 */
export function ConsistencyMatrix({ classes, matrix }: ConsistencyMatrixProps) {
  const columns = [...classes, "ambiguo"] as const;

  return (
    <div className="space-y-1.5">
      <div className="text-xs text-secondary">
        Etiqueta de la fuente (filas) vs comportamiento observado (columnas)
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left font-medium text-secondary">
                Fuente \ Observado
              </th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="px-2 py-1 text-center font-semibold text-primary"
                >
                  {col === "ambiguo" ? "Ambiguo" : classLabel(col)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {classes.map((rowClass) => (
              <tr key={rowClass}>
                <th className="px-2 py-1.5 text-left font-semibold text-primary">
                  {classLabel(rowClass)}
                </th>
                {columns.map((col) => {
                  const val = matrix[rowClass]?.[col];
                  return (
                    <td
                      key={col}
                      className="rounded px-2 py-2 text-center font-mono font-semibold text-slate-50"
                      style={{ backgroundColor: matrixCellBackground(val) }}
                      title={`Etiqueta ${classLowerLabel(rowClass)} → se comporta como ${
                        col === "ambiguo" ? "ambiguo" : classLowerLabel(col)
                      }: ${fmtRatioPct(val)}`}
                    >
                      {fmtRatioPct(val)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Props for `ScoreHistogramChart`. */
export interface ScoreHistogramChartProps {
  classes: RadarClassKey[];
  counts: Record<string, number>;
  consistency: ClassCheckConsistency;
}

const SCORE_BINS = Array.from(
  { length: 20 },
  (_, idx) => `${idx * 5}–${idx * 5 + 5}%`,
);

function normalizeHistogram(values: number[] | undefined): number[] {
  const arr = values ?? [];
  const sum = arr.reduce((acc, val) => acc + val, 0) || 1;
  return SCORE_BINS.map((_, idx) =>
    Number((((arr[idx] ?? 0) / sum) * 100).toFixed(2)),
  );
}

/**
 * Recharts `BarChart` showing the score distribution with shaded ambiguous/threshold band.
 */
export function ScoreHistogramChart({
  classes,
  counts,
  consistency,
}: ScoreHistogramChartProps) {
  const isTwoClass = classes.length === 2;
  const hist = isTwoClass
    ? (consistency.p_hist ?? consistency.own_hist)
    : consistency.own_hist;
  const loIdx = isTwoClass ? 6 : 0;
  const hiIdx = isTwoClass
    ? 13
    : Math.max(0, Math.min(19, Math.round(consistency.threshold * 20) - 1));

  const data = useMemo(() => {
    const normalizedByClass = Object.fromEntries(
      classes.map((cls) => [cls, normalizeHistogram(hist[cls])]),
    );
    return SCORE_BINS.map((bin, idx) => {
      const row: Record<string, string | number> = { bin };
      for (const cls of classes) {
        row[cls] = normalizedByClass[cls]?.[idx] ?? 0;
      }
      return row;
    });
  }, [classes, hist]);

  const reversedClasses = useMemo(() => [...classes].reverse(), [classes]);

  return (
    <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <h3 className="text-sm font-semibold text-primary">
        Cómo se reparte el puntaje de comportamiento
      </h3>
      <p className="mt-1 text-xs text-secondary">
        {isTwoClass
          ? `Si la clasificación fuera perfecta, las ${classPlural(classes[1])} quedarían a la izquierda y las ${classPlural(classes[0])} a la derecha. La franja gris (30–70%) es zona ambigua.`
          : `Probabilidad que el perfil asigna a la clase que informó la fuente. Lo ideal es que todo quede a la derecha; la franja gris (< ${fmtNum(consistency.threshold * 100, 0)}%) no confirma la etiqueta.`}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-secondary">
        {classes.map((cls) => (
          <span key={cls} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: classColor(cls) }}
            />
            <span>
              Etiquetadas {classLowerLabel(cls)} ({fmtNum(counts[cls])})
            </span>
          </span>
        ))}
      </div>
      <div className="mt-2 h-[250px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
            <CartesianGrid stroke={CLASS_PALETTE.grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="bin"
              interval={3}
              tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
            />
            <YAxis
              width={42}
              tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: 11,
              }}
              formatter={(value, name) => [
                `${fmtNum(Number(value), 1)}% de la clase`,
                String(name),
              ]}
            />
            <ReferenceArea
              x1={SCORE_BINS[loIdx]}
              x2={SCORE_BINS[hiIdx]}
              fill="rgba(148, 163, 184, 0.14)"
            />
            {reversedClasses.map((cls, idx) => (
              <Bar
                key={cls}
                dataKey={cls}
                name={`Etiquetadas ${classLowerLabel(cls)} (${fmtNum(counts[cls])})`}
                fill={classColor(cls)}
                fillOpacity={idx === 0 ? 0.85 : 0.7}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Props for `FeaturePowerChart`. */
export interface FeaturePowerChartProps {
  features: ClassCheckFeature[];
}

/**
 * Horizontal Recharts `BarChart` ranking each feature's discriminative power.
 */
export function FeaturePowerChart({ features }: FeaturePowerChartProps) {
  const rows = useMemo(
    () =>
      features.map((feat) => ({
        label: feat.label,
        powerPct: Number(((feat.power ?? 0) * 100).toFixed(1)),
        auc: feat.auc,
        group: feat.group,
        color: GROUP_COLORS[feat.group] ?? "#38bdf8",
      })),
    [features],
  );

  const chartHeight = Math.max(220, features.length * 24 + 36);

  return (
    <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <h3 className="text-sm font-semibold text-primary">
        Poder discriminante de cada variable
      </h3>
      <p className="mt-1 text-xs text-secondary">
        0% = no distingue · 100% = separa por completo.{" "}
        <span style={{ color: GROUP_COLORS.Movimiento }}>■ movimiento</span>{" "}
        <span style={{ color: GROUP_COLORS.Señal }}>■ señal</span>
      </p>
      <div className="mt-3 w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 8, right: 24, left: 16, bottom: 8 }}
          >
            <CartesianGrid stroke={CLASS_PALETTE.grid} strokeDasharray="3 3" />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
              tickFormatter={(v: number) => `${v}%`}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={148}
              interval={0}
              tick={{ fill: "#cbd5e1", fontSize: 11 }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                fontSize: 11,
              }}
              formatter={(val, _name, item) => {
                const payload = item?.payload as { auc?: number | null } | undefined;
                const aucText =
                  payload?.auc != null
                    ? ` · AUC ${fmtNum(payload.auc, 3)}`
                    : "";
                return [`${fmtNum(Number(val), 0)}%${aucText}`, "Poder"];
              }}
            />
            <Bar dataKey="powerPct" name="Poder discriminante" isAnimationActive={false}>
              {rows.map((entry) => (
                <Cell key={entry.label} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Props for `AgeCurvesGrid`. */
export interface AgeCurvesGridProps {
  classes: RadarClassKey[];
  ageCurves: Record<string, AgeCurveClassData>;
}

/**
 * Grid of Recharts `ComposedChart` panels showing how track signal and motion
 * metrics evolve with track age (median + P25–P75 band).
 */
export function AgeCurvesGrid({ classes, ageCurves }: AgeCurvesGridProps) {
  const visibleMetrics = useMemo(
    () =>
      AGE_SERIES_META.filter(([key]) =>
        classes.some((cls) => {
          const metric = ageCurves[cls]?.[key] as
            | AgeCurveSeriesMetric
            | undefined;
          return metric?.q50?.some((val) => val !== null && val !== undefined);
        }),
      ),
    [classes, ageCurves],
  );

  const reversedClasses = useMemo(() => [...classes].reverse(), [classes]);

  if (visibleMetrics.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-primary">
          Evolución durante la vida del track
        </h3>
        <div className="text-xs text-secondary">
          {classes.map((cls, idx) => (
            <span key={cls}>
              {idx > 0 ? " · " : ""}
              <span style={{ color: classColor(cls) }}>
                ━ {classLowerLabel(cls)}
              </span>
            </span>
          ))}{" "}
          · mediana y franja P25–P75 cada 5 s
        </div>
      </div>
      <p className="mt-1 text-xs text-secondary">
        Cómo cambian el SNR, el RCS y el movimiento desde que el radar abre el
        track. Sirve para ver si una clase «crece» en señal o cambia de patrón
        con el tiempo.
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visibleMetrics.map(([key, label, unit]) => {
          const data = buildAgeSeriesPoints(key, classes, ageCurves);
          return (
            <div
              key={key}
              className="rounded-lg border border-border/70 bg-background/50 p-3"
            >
              <div className="mb-1.5 text-xs font-semibold text-primary">
                {label}
                {unit ? ` (${unit})` : ""}
              </div>
              <div className="h-[170px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data}
                    margin={{ top: 6, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke={CLASS_PALETTE.grid}
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="age"
                      type="number"
                      domain={[0, "dataMax"]}
                      tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
                      tickFormatter={(v: number) => `${v}s`}
                    />
                    <YAxis
                      width={42}
                      tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        fontSize: 11,
                      }}
                      labelFormatter={(v) =>
                        `${fmtNum(Number(v) - 2.5, 0)}–${fmtNum(Number(v) + 2.5, 0)} s`
                      }
                      formatter={(value, name) => {
                        if (Array.isArray(value)) {
                          return [
                            `${fmtNum(Number(value[0]), 2)}–${fmtNum(Number(value[1]), 2)}${unit ? ` ${unit}` : ""}`,
                            String(name),
                          ];
                        }
                        return [
                          `${fmtNum(Number(value), 3)} ${unit}`.trim(),
                          String(name),
                        ];
                      }}
                    />
                    {reversedClasses.map((cls) => (
                      <Area
                        key={`band-${cls}`}
                        type="monotone"
                        dataKey={`band_${cls}`}
                        name={`${classLabel(cls)} P25–P75`}
                        stroke="none"
                        fill={classBandColor(cls)}
                        fillOpacity={1}
                        connectNulls
                        isAnimationActive={false}
                      />
                    ))}
                    {reversedClasses.map((cls) => (
                      <Line
                        key={`q50-${cls}`}
                        type="monotone"
                        dataKey={`q50_${cls}`}
                        name={`${classLabel(cls)} mediana`}
                        stroke={classColor(cls)}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    ))}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Props for `FeatureDensityGrid`. */
export interface FeatureDensityGridProps {
  classes: RadarClassKey[];
  features: ClassCheckFeature[];
}

function buildFeatureDensityData(
  feature: ClassCheckFeature,
  classes: RadarClassKey[],
) {
  const midpoints = feature.edges
    .slice(0, -1)
    .map((edge, idx) =>
      Number(((edge + (feature.edges[idx + 1] ?? edge)) / 2).toFixed(4)),
    );

  return midpoints.map((x, idx) => {
    const point: Record<string, number> = { x };
    for (const cls of classes) {
      point[cls] = feature.density[cls]?.[idx] ?? 0;
    }
    return point;
  });
}

/**
 * Grid of per-feature Recharts `AreaChart` density curves with dashed median markers.
 */
export function FeatureDensityGrid({
  classes,
  features,
}: FeatureDensityGridProps) {
  const reversedClasses = useMemo(() => [...classes].reverse(), [classes]);

  if (features.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-primary">
          Distribución de cada variable
        </h3>
        <div className="text-xs text-secondary">
          {classes.map((cls, idx) => (
            <span key={cls}>
              {idx > 0 ? " · " : ""}
              <span style={{ color: classColor(cls) }}>
                ━ {classLowerLabel(cls)}
              </span>
            </span>
          ))}{" "}
          · línea punteada = mediana
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {features.map((feat) => {
          const data = buildFeatureDensityData(feat, classes);
          return (
            <div
              key={feat.key}
              className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-background/50 p-3"
            >
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-xs"
                  style={{
                    backgroundColor: GROUP_COLORS[feat.group] ?? "#94a3b8",
                  }}
                />
                <span className="truncate font-semibold text-primary">
                  {feat.label}
                </span>
                <span
                  className="ml-auto font-mono text-[11px] text-secondary"
                  title="Poder discriminante"
                >
                  {fmtNum((feat.power ?? 0) * 100, 0)}%
                </span>
              </div>

              <div className="h-[120px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data}
                    margin={{ top: 6, right: 6, left: 6, bottom: 4 }}
                  >
                    <XAxis
                      dataKey="x"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
                    />
                    <YAxis hide />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        fontSize: 11,
                      }}
                      labelFormatter={(v) =>
                        `${fmtNum(Number(v), 3)} ${feat.unit}`.trim()
                      }
                      formatter={(val, name) => [
                        `${fmtNum(Number(val) * 100, 1)}%`,
                        String(name),
                      ]}
                    />
                    {reversedClasses.map((cls) => (
                      <Area
                        key={cls}
                        type="monotone"
                        dataKey={cls}
                        name={CLASS_LABEL[cls] ?? cls}
                        stroke={classColor(cls)}
                        fill={classBandColor(cls)}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    ))}
                    {classes.map((cls) => {
                      const q50 = feat.stats[cls]?.q50;
                      if (q50 === null || q50 === undefined) {
                        return null;
                      }
                      return (
                        <ReferenceLine
                          key={`ref-${cls}`}
                          x={q50}
                          stroke={classColor(cls)}
                          strokeDasharray="3 3"
                        />
                      );
                    })}
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                {classes.map((cls) => (
                  <span key={cls} style={{ color: classColor(cls) }}>
                    {(CLASS_LABEL[cls] ?? cls).charAt(0)}{" "}
                    {fmtNum(feat.stats[cls]?.q50, 3)}
                  </span>
                ))}
                {feat.unit && (
                  <span className="ml-auto text-secondary">{feat.unit}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
