import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { colorFor, fmtNum } from "@/utils/format";

interface TrendChartsProps {
  daily?: { days: string[]; series: Record<string, number[]> };
  hourly?: { t: number[]; series: Record<string, number[]> };
  classes: string[];
}

/** Stacked Recharts area trends for daily and recent-72h hourly activity by class. */
export function TrendCharts({ daily, hourly, classes }: TrendChartsProps) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const visibleClasses = useMemo(
    () => classes.filter((c) => !hidden[c]),
    [classes, hidden],
  );

  const dailyRows = useMemo(() => {
    const days = daily?.days ?? [];
    const series = daily?.series ?? {};
    return days.map((day, idx) => {
      const row: Record<string, string | number> = { label: day.slice(5) };
      for (const cls of visibleClasses) {
        row[cls] = series[cls]?.[idx] ?? 0;
      }
      return row;
    });
  }, [daily, visibleClasses]);

  const hourlyRows = useMemo(() => {
    const ts = hourly?.t ?? [];
    const series = hourly?.series ?? {};
    return ts.map((epoch, idx) => {
      const dt = new Date(epoch * 1000);
      const label = `${String(dt.getDate()).padStart(2, "0")}/${String(
        dt.getMonth() + 1,
      ).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}h`;
      const row: Record<string, string | number> = { label };
      for (const cls of visibleClasses) {
        row[cls] = series[cls]?.[idx] ?? 0;
      }
      return row;
    });
  }, [hourly, visibleClasses]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-secondary mr-1">Clases:</span>
        {classes.map((cls) => {
          const off = Boolean(hidden[cls]);
          const color = colorFor(cls);
          return (
            <button
              key={cls}
              type="button"
              onClick={() => setHidden((prev) => ({ ...prev, [cls]: !prev[cls] }))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition ${
                off
                  ? "border-border/50 bg-background/40 text-secondary line-through opacity-60"
                  : "border-border bg-background/80 text-primary"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              {cls}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-primary">Actividad diaria</h3>
            <span className="text-xs text-secondary">{dailyRows.length} días</span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyRows} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => fmtNum(Number(v))}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                {visibleClasses.map((cls) => (
                  <Area
                    key={cls}
                    type="monotone"
                    dataKey={cls}
                    stackId="1"
                    stroke={colorFor(cls)}
                    fill={colorFor(cls)}
                    fillOpacity={0.28}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-primary">Pulso por hora (hasta 72 h)</h3>
            <span className="text-xs text-secondary">{hourlyRows.length} horas</span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyRows} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickFormatter={(v) => fmtNum(Number(v))}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                {visibleClasses.map((cls) => (
                  <Area
                    key={cls}
                    type="monotone"
                    dataKey={cls}
                    stackId="1"
                    stroke={colorFor(cls)}
                    fill={colorFor(cls)}
                    fillOpacity={0.28}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
