import { fmtNum } from "@/utils/format";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

interface ActivityHeatGridProps {
  matrix: number[][];
  nightRange?: [number, number];
  emptyMessage?: string;
}

/** 7x24 weekday vs local hour heatmap highlighting nighttime radar band (21-07h). */
export function ActivityHeatGrid({
  matrix,
  nightRange = [21, 7],
  emptyMessage = "Sin suficientes muestras para construir el mapa horario.",
}: ActivityHeatGridProps) {
  if (!matrix.length) {
    return <p className="text-xs text-secondary">{emptyMessage}</p>;
  }

  const maxVal = Math.max(1, ...matrix.flat());
  const [nightStart, nightEnd] = nightRange;
  const isNightHour = (h: number) => h >= nightStart || h < nightEnd;

  return (
    <div className="flex flex-col gap-1 overflow-x-auto">
      <div className="grid min-w-[640px] grid-cols-[44px_repeat(24,minmax(18px,1fr))] gap-1 text-[10px] text-secondary">
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span
            key={hour}
            className={`text-center font-mono ${
              isNightHour(hour) ? "font-semibold text-sky-300" : ""
            }`}
          >
            {hour}
          </span>
        ))}

        {matrix.map((row, dayIdx) => (
          <div key={WEEKDAYS[dayIdx] ?? dayIdx} className="contents">
            <span className="flex items-center text-[11px] font-medium text-secondary">
              {WEEKDAYS[dayIdx] ?? `D${dayIdx + 1}`}
            </span>
            {row.map((val, hour) => {
              const intensity = val > 0 ? 0.18 + 0.82 * Math.sqrt(val / maxVal) : 0;
              const bg =
                val > 0
                  ? `rgba(56, 189, 248, ${intensity.toFixed(2)})`
                  : isNightHour(hour)
                    ? "rgba(30, 41, 59, 0.7)"
                    : "rgba(15, 23, 42, 0.35)";
              return (
                <div
                  key={`${dayIdx}-${hour}`}
                  className={`flex h-6 items-center justify-center rounded text-[10px] font-mono transition ${
                    val > 0 ? "text-slate-950 font-semibold" : "text-secondary/50"
                  }`}
                  style={{ backgroundColor: bg }}
                  title={`${WEEKDAYS[dayIdx]} ${String(hour).padStart(2, "0")}:00 · ${fmtNum(val)} tracks`}
                >
                  {val > 0 ? val : ""}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-secondary">
        Horas resaltadas ({String(nightStart).padStart(2, "0")}:00–
        {String(nightEnd).padStart(2, "0")}:00) corresponden a franja nocturna.
      </p>
    </div>
  );
}
