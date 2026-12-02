import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtNum } from "@/utils/format";
import type { HomeHourlyBucket } from "../types/home.types";

/** Props for `HomeActivityChart`. */
export interface HomeActivityChartProps {
  buckets?: HomeHourlyBucket[] | null;
  height?: number;
}

/**
 * Stacked hourly bar chart contrasting personas, embarcaciones, and other
 * track classifications recorded since local midnight.
 */
export function HomeActivityChart({
  buckets,
  height = 230,
}: HomeActivityChartProps) {
  const data = useMemo(
    () =>
      (buckets ?? []).map((item) => ({
        hour: `${String(item.h).padStart(2, "0")}:00`,
        persona: item.persona,
        embarcacion: item.embarcacion,
        otros: Math.max(0, item.n - item.persona - item.embarcacion),
      })),
    [buckets],
  );

  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-border text-xs text-secondary">
        Sin tracks todavía hoy.
      </div>
    );
  }

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="rgba(148,163,184,0.16)" strokeDasharray="3 3" />
          <XAxis
            dataKey="hour"
            tick={{ fill: "#94a3b8", fontSize: 10 }}
            minTickGap={18}
          />
          <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} width={38} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0f172a",
              borderColor: "#334155",
              fontSize: 11,
            }}
            formatter={(val, name) => [fmtNum(Number(val ?? 0)), String(name)]}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            dataKey="persona"
            name="Personas"
            stackId="a"
            fill="#fb7185"
            isAnimationActive={false}
          />
          <Bar
            dataKey="embarcacion"
            name="Embarcaciones"
            stackId="a"
            fill="#22d3ee"
            isAnimationActive={false}
          />
          <Bar
            dataKey="otros"
            name="Otros"
            stackId="a"
            fill="#475569"
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
