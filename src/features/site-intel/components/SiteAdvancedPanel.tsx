import { useMemo } from "react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { fmtDur, fmtNum } from "@/utils/format";
import type { Site360Advanced } from "../types/siteIntel.types";

interface SiteAdvancedPanelProps {
  advanced?: Site360Advanced | null;
}

/** 16-sector compass rose (`RadarChart`), per-class kinematics table, and DBSCAN hotspots. */
export function SiteAdvancedPanel({ advanced }: SiteAdvancedPanelProps) {
  const roseRows = useMemo(() => {
    const sectors = advanced?.rose?.sectors ?? [];
    const series = advanced?.rose?.series ?? {};
    return sectors.map((sector, idx) => ({
      sector,
      embarcacion: series.embarcacion?.[idx] ?? 0,
      persona: series.persona?.[idx] ?? 0,
      otras: series.otras?.[idx] ?? 0,
    }));
  }, [advanced?.rose]);

  if (!advanced) return null;

  if (advanced.error) {
    return (
      <section
        aria-label="Cinemática avanzada no disponible"
        className="rounded-xl border border-border bg-foreground p-4 text-xs text-secondary"
      >
        Analítica avanzada no disponible: {advanced.error}
      </section>
    );
  }

  return (
    <section
      aria-label="Cinemática, rosa de rumbos y zonas calientes"
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-primary">Rosa de rumbos (16 sectores)</h3>
            <span className="text-xs text-secondary">
              Muestra {fmtNum(advanced.sample ?? advanced.tracks)} tracks
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={roseRows}>
                <PolarGrid stroke="rgba(148, 163, 184, 0.2)" />
                <PolarAngleAxis dataKey="sector" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <PolarRadiusAxis tick={{ fill: "#64748b", fontSize: 9 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Radar
                  name="Embarcación"
                  dataKey="embarcacion"
                  stroke="#06b6d4"
                  fill="#06b6d4"
                  fillOpacity={0.28}
                />
                <Radar
                  name="Persona"
                  dataKey="persona"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.22}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-2 text-sm font-semibold text-primary">
            Cinemática por clase ({advanced.window_days} d recientes)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-[11px] uppercase text-secondary">
                <tr>
                  <th className="py-2 pr-3">Clase</th>
                  <th className="py-2 pr-3">Tracks</th>
                  <th className="py-2 pr-3">Vel. med (m/s)</th>
                  <th className="py-2 pr-3">p90 máx</th>
                  <th className="py-2 pr-3">Rectitud</th>
                  <th className="py-2">Noche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(advanced.kinematics ?? []).map((row) => (
                  <tr key={row.clase}>
                    <td className="py-2 pr-3 font-medium text-primary">{row.label}</td>
                    <td className="py-2 pr-3 font-mono">{fmtNum(row.tracks)}</td>
                    <td className="py-2 pr-3 font-mono">
                      {row.v_mean !== null ? row.v_mean.toFixed(2) : "—"}
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {row.v_max_p90 !== null ? row.v_max_p90.toFixed(2) : "—"}
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {row.rect !== null ? `${Math.round(row.rect * 100)}%` : "—"}
                    </td>
                    <td className="py-2 font-mono">{Math.round(row.night_share * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {(advanced.hotspots?.length ?? 0) > 0 && (
        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-3 text-sm font-semibold text-primary">
            Zonas calientes detectadas (DBSCAN)
          </h3>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
            {advanced.hotspots!.map((spot) => (
              <div
                key={spot.id}
                className="rounded-lg border border-border/70 bg-background/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold text-primary">
                  <span>Foco #{spot.id} · {spot.dominant}</span>
                  <span className="font-mono text-amber-300">{fmtNum(spot.tracks)} tracks</span>
                </div>
                <div className="mt-1 text-secondary">
                  {spot.inside
                    ? `Dentro de ${spot.zone}`
                    : spot.zone
                      ? `A ${fmtNum(spot.zone_dist_m)} m de ${spot.zone}`
                      : "Fuera de zonas"}
                </div>
                <div className="mt-1 font-mono text-[11px] text-secondary">
                  Radio {spot.radius_m} m · {Math.round(spot.night_share * 100)}% noche · dur.{" "}
                  {fmtDur(spot.dur_median)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
