import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtNum } from "@/utils/format";
import { buildAgeSeriesPoints } from "../libs/chartHelpers";
import {
  CLASS_PALETTE,
  classBandColor,
  classColor,
  classLabel,
} from "../libs/classCheckConstants";
import type { TrackAssessmentResponse } from "../types/classification.types";

/** Props for `TrackSignals`. */
export interface TrackSignalsProps {
  assessment: TrackAssessmentResponse;
  height?: number;
}

/**
 * Stacked synchronized Recharts `ComposedChart` panels (`syncId="cc-signals"`)
 * comparing a track's telemetry against class P25–P75 bands and medians.
 */
export function TrackSignals({ assessment, height }: TrackSignalsProps) {
  const classes = useMemo(
    () =>
      assessment.classes && assessment.classes.length > 0
        ? assessment.classes
        : ["persona", "boya"],
    [assessment.classes],
  );

  const visibleRows = useMemo(() => {
    const meta = assessment.series_meta ?? [];
    const series = assessment.series;
    if (!series) {
      return [];
    }
    return meta.filter((m) => {
      const arr = series[m.key];
      return (
        Array.isArray(arr) &&
        arr.some((val) => val !== null && val !== undefined)
      );
    });
  }, [assessment.series, assessment.series_meta]);

  const perChartHeight = useMemo(() => {
    if (height && visibleRows.length > 0) {
      return Math.max(96, Math.floor(height / visibleRows.length));
    }
    return 124;
  }, [height, visibleRows.length]);

  const seriesAges = assessment.series?.age ?? [];
  const showTrackDots = seriesAges.length < 80;
  const reversedClasses = useMemo(() => [...classes].reverse(), [classes]);

  if (!assessment.series || visibleRows.length === 0) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-border bg-background/40 p-4 text-xs text-secondary">
        Sin series de señal disponibles para este track.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-4">
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary">
        <span className="inline-flex items-center gap-1.5 font-medium text-primary">
          <span
            className="inline-block h-0.5 w-4"
            style={{ backgroundColor: CLASS_PALETTE.track }}
          />
          Este track
        </span>
        {classes.map((cls) => (
          <span key={cls} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-3.5 rounded-xs border"
              style={{
                backgroundColor: classBandColor(cls),
                borderColor: classColor(cls),
              }}
            />
            {classLabel(cls)} típica (P25–P75 y mediana)
          </span>
        ))}
        <span className="ml-auto text-[11px] text-secondary">
          eje X: segundos desde que el radar abrió el track
        </span>
      </div>

      <div className="space-y-3">
        {visibleRows.map((meta, idx) => {
          const data = buildAgeSeriesPoints(
            meta.key,
            classes,
            assessment.age_curves,
            assessment.series,
          );
          const isLast = idx === visibleRows.length - 1;

          return (
            <div
              key={meta.key}
              className="rounded-md border border-border/60 bg-background/60 px-2 py-2"
            >
              <div className="mb-1 px-2 text-xs font-semibold text-primary">
                {meta.label}
                {meta.unit ? (
                  <span className="ml-1 font-normal text-secondary">
                    ({meta.unit})
                  </span>
                ) : null}
              </div>
              <div style={{ width: "100%", height: perChartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data}
                    syncId="cc-signals"
                    margin={{ top: 6, right: 12, bottom: isLast ? 16 : 4, left: 0 }}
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
                      tickFormatter={(val: number) => `${fmtNum(val, 0)} s`}
                      hide={!isLast}
                    />
                    <YAxis
                      width={46}
                      tick={{ fill: CLASS_PALETTE.muted, fontSize: 10 }}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        fontSize: 11,
                      }}
                      labelFormatter={(val) =>
                        `${fmtNum(Number(val), 1)} s desde el inicio`
                      }
                      formatter={(val, name) => {
                        if (Array.isArray(val)) {
                          return [
                            `${fmtNum(Number(val[0]), 2)} – ${fmtNum(Number(val[1]), 2)}`,
                            String(name),
                          ];
                        }
                        return [fmtNum(Number(val), 3), String(name)];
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
                        name={`${classLabel(cls)} · mediana`}
                        stroke={classColor(cls)}
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    ))}
                    <Line
                      type="monotone"
                      dataKey="track"
                      name="Este track"
                      stroke={CLASS_PALETTE.track}
                      strokeWidth={2.2}
                      dot={showTrackDots ? { r: 2.5, fill: CLASS_PALETTE.track } : false}
                      connectNulls
                      isAnimationActive={false}
                    />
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
