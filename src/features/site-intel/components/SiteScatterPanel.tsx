import { useMemo } from "react";
import { useNavigate } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ScatterChartWidget } from "@/components/widgets";
import { colorFor, fmtNum } from "@/utils/format";
import type { Site360Response } from "../types/siteIntel.types";

interface SiteScatterPanelProps {
  data: Site360Response;
}

/** Hourly profile, distributions, lifecycle timeline, and clickable duration-vs-distance scatter. */
export function SiteScatterPanel({ data }: SiteScatterPanelProps) {
  const navigate = useNavigate();

  const hourlyRows = useMemo(
    () =>
      Array.from({ length: 24 }, (_, h) => ({
        hora: `${String(h).padStart(2, "0")}h`,
        embarcacion: data.profile.embarcacion?.[h] ?? 0,
        persona: data.profile.persona?.[h] ?? 0,
        otras: data.profile.otras?.[h] ?? 0,
      })),
    [data.profile],
  );

  const scatterRows = useMemo(
    () =>
      (data.advanced?.scatter ?? []).map((pt) => ({
        trackKey: pt.k,
        clase: pt.c,
        duracion: pt.d,
        distancia: pt.m,
        velocidad: pt.v ?? 1,
        color: colorFor(pt.c),
      })),
    [data.advanced?.scatter],
  );

  const distEntries = useMemo(
    () => Object.entries(data.distributions ?? {}),
    [data.distributions],
  );

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Perfil horario y dispersión duración vs distancia"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="mb-2 text-sm font-semibold text-primary">
            Perfil diario promedio (tracks/día por hora local)
          </h3>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyRows} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
                <XAxis dataKey="hora" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="embarcacion" stackId="a" fill="#06b6d4" />
                <Bar dataKey="persona" stackId="a" fill="#10b981" />
                <Bar dataKey="otras" stackId="a" fill="#64748b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <ScatterChartWidget
          title="Dispersión duración vs distancia"
          subtitle="Haz clic en un punto para inspeccionar el track en Revisión"
          data={scatterRows}
          xKey="duracion"
          yKey="distancia"
          zKey="velocidad"
          nameKey="trackKey"
          colorKey="color"
          xLabel="Duración (s)"
          yLabel="Distancia (m)"
          chartHeight={260}
          onPointClick={(point) => {
            const key = point.trackKey;
            if (key) {
              navigate(`/revision?track=${encodeURIComponent(String(key))}`);
            }
          }}
        />
      </section>

      {distEntries.length > 0 && (
        <section
          aria-label="Distribuciones de duración, distancia, SNR y velocidad"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          {distEntries.map(([name, hist]) => {
            const rows = hist.labels.map((label, idx) => ({
              rango: label,
              cantidad: hist.counts[idx] ?? 0,
            }));
            return (
              <div
                key={name}
                className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
              >
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold capitalize text-primary">{name}</h3>
                  <span className="font-mono text-xs text-secondary">
                    p50: {hist.p50 ?? "—"} · p90: {hist.p90 ?? "—"}
                  </span>
                </div>
                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
                      <XAxis dataKey="rango" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          border: "1px solid #334155",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="cantidad" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {data.lifecycle.length > 0 && (
        <section
          aria-label="Ciclo de vida histórico mensual"
          className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
        >
          <h3 className="mb-3 text-sm font-semibold text-primary">
            Ciclo de vida histórico del centro (mes a mes)
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {data.lifecycle.map((row) => (
              <div
                key={row.mes}
                className="rounded-lg border border-border/70 bg-background/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold text-primary">
                  <span className="capitalize">{row.label}</span>
                  <span>{fmtNum(row.tracks)} tracks</span>
                </div>
                <div className="mt-1 text-secondary">
                  {fmtNum(row.embarcaciones)} emb. · {fmtNum(row.personas)} pers. ·{" "}
                  {fmtNum(row.super_alertas ?? 0)} súper alertas
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
