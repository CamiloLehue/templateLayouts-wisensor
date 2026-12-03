import { memo, useMemo } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtNum } from "@/utils/format";
import type { LiveTimeSeries } from "../types/live.types";

/** Props for `LiveActivityChart`. */
export interface LiveActivityChartProps {
  series?: LiveTimeSeries | null;
  height?: number;
  positionsLabel?: string;
  emptyText?: string;
}

/**
 * Dual-axis Recharts activity chart rendering positions/minute (`Bar`)
 * against active tracks/minute (`Area`) over the past 60 minutes.
 */
export const LiveActivityChart = memo(function LiveActivityChart({
  series,
  height = 190,
  positionsLabel = "Posiciones/min",
  emptyText = "Sin actividad en la última hora.",
}: LiveActivityChartProps) {
  const points = useMemo(() => {
    if (!series?.t?.length) {
      return [];
    }
    return series.t.map((epoch, idx) => ({
      time: new Date(epoch * 1000).toLocaleTimeString("es-CL", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      positions: Number(series.positions[idx] ?? 0),
      tracks: Number(series.tracks[idx] ?? 0),
    }));
  }, [series]);

  if (points.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-border text-xs text-secondary">
        {emptyText}
      </div>
    );
  }

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={points}
          margin={{ top: 8, right: 8, left: -10, bottom: 0 }}
        >
          <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="3 3" />
          <XAxis
            dataKey="time"
            tick={{ fill: "#94a3b8", fontSize: 10 }}
            minTickGap={22}
          />
          <YAxis
            yAxisId="left"
            tick={{ fill: "#94a3b8", fontSize: 10 }}
            width={42}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#22d3ee", fontSize: 10 }}
            width={34}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0f172a",
              borderColor: "#334155",
              fontSize: 11,
            }}
            formatter={(value, name) => [fmtNum(Number(value ?? 0)), String(name)]}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            yAxisId="left"
            dataKey="positions"
            name={positionsLabel}
            fill="#1d4ed8"
            radius={[2, 2, 0, 0]}
            isAnimationActive={false}
          />
          <Area
            yAxisId="right"
            type="monotone"
            dataKey="tracks"
            name="Tracks/min"
            stroke="#22d3ee"
            strokeWidth={2}
            fill="rgba(34,211,238,0.14)"
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
