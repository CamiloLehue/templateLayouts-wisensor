import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { IconArrowLeft, IconFileTypePdf } from "@tabler/icons-react";
import { Alert, Button, HelpHint } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import {
  ActivityHeatGrid,
  BehaviorSummaryPanel,
  ScopeSummary,
} from "@/features/panorama";
import {
  SiteInlineName,
  SiteProvenanceModal,
  useRenameSite,
} from "@/features/sites";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDur, fmtEpoch, fmtNum } from "@/utils/format";
import { PdfBatchModal } from "../components/PdfBatchModal";
import { SensorComparisonPanel } from "../components/SensorComparisonPanel";
import { Site360Map3D } from "../components/Site360Map3D";
import { SiteAdvancedPanel } from "../components/SiteAdvancedPanel";
import { SiteGrid } from "../components/SiteGrid";
import { SitePulseTiles } from "../components/SitePulseTiles";
import { SiteScatterPanel } from "../components/SiteScatterPanel";
import {
  useSite360Overview,
  useSite360Sites,
} from "../hooks/useSite360";
import { SITE360_DETAIL_QUERY_KEY, SITE360_SITES_QUERY_KEY } from "../services/siteIntel.service";
import type { Site360TopTrack } from "../types/siteIntel.types";

const PERIODS = [
  { id: "24h", label: "24 h" },
  { id: "hoy", label: "Hoy" },
  { id: "7d", label: "7 días" },
  { id: "mes", label: "Mes actual" },
  { id: "mes_anterior", label: "Mes anterior" },
  { id: "30d", label: "30 días" },
  { id: "90d", label: "90 días" },
  { id: "vida", label: "Toda la vida" },
  { id: "custom", label: "Rango" },
] as const;

function toLocalDatetimeInput(epochSeconds?: number): string {
  if (!epochSeconds || !Number.isFinite(epochSeconds)) return "";
  const d = new Date(epochSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

/**
 * Centro 360 full-site intelligence workspace (`/360`, fed by `/site360*`).
 */
export default function SiteIntelPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canMutate } = usePermissions();
  const renameSite = useRenameSite();
  const [pdfOpen, setPdfOpen] = useState(false);

  const rawSite = searchParams.get("site");
  const parsedSite = rawSite ? Number(rawSite) : NaN;
  const siteId = Number.isFinite(parsedSite) && parsedSite > 0 ? parsedSite : null;
  const period = searchParams.get("period") || "7d";
  const mode: "historico" | "vivo" =
    searchParams.get("mode") === "vivo" ? "vivo" : "historico";

  const rawSince = searchParams.get("since");
  const rawUntil = searchParams.get("until");
  const since = rawSince && Number.isFinite(Number(rawSince)) ? Number(rawSince) : undefined;
  const until = rawUntil && Number.isFinite(Number(rawUntil)) ? Number(rawUntil) : undefined;

  const [customFromInput, setCustomFromInput] = useState<string>(() =>
    toLocalDatetimeInput(since),
  );
  const [customToInput, setCustomToInput] = useState<string>(() =>
    toLocalDatetimeInput(until),
  );

  const sitesQuery = useSite360Sites();
  const overview = useSite360Overview({ siteId, period, since, until });

  const d = overview.data;

  const updateParams = (mutate: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    mutate(next);
    setSearchParams(next, { replace: true });
  };

  const updateSite = (nextId: number | null) => {
    updateParams((next) => {
      if (nextId) next.set("site", String(nextId));
      else next.delete("site");
    });
  };

  const updatePeriod = (nextPeriod: string) => {
    updateParams((next) => {
      next.set("period", nextPeriod);
      if (nextPeriod !== "custom") {
        next.delete("since");
        next.delete("until");
      }
    });
  };

  const applyCustomRange = () => {
    const lo = customFromInput ? Math.floor(new Date(customFromInput).getTime() / 1000) : NaN;
    const hi = customToInput ? Math.floor(new Date(customToInput).getTime() / 1000) : NaN;
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
      toast.error("Indica un rango válido (hasta posterior a desde).");
      return;
    }
    updateParams((next) => {
      next.set("period", "custom");
      next.set("since", String(lo));
      next.set("until", String(hi));
    });
  };

  const updateMode = (nextMode: "historico" | "vivo") => {
    updateParams((next) => {
      if (nextMode === "vivo") next.set("mode", "vivo");
      else next.delete("mode");
    });
  };

  const handleRenameSite = async (id: number, name: string) => {
    try {
      await renameSite.mutateAsync({ siteId: id, name });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: SITE360_SITES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: SITE360_DETAIL_QUERY_KEY }),
      ]);
      toast.success("Nombre del centro actualizado");
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo actualizar el nombre del centro."));
    }
  };

  const topTrackColumns = useMemo<TableColumn<Site360TopTrack>[]>(
    () => [
      {
        key: "track_key",
        header: "Track",
        sortable: true,
        render: (val) => (
          <span className="font-mono font-semibold text-sky-400">{String(val)}</span>
        ),
      },
      {
        key: "clase",
        header: "Clase",
        sortable: true,
        render: (val, row) => (
          <span>
            <strong className="text-primary">{String(val)}</strong>
            {row.raw && <span className="ml-1.5 text-secondary">({row.raw})</span>}
          </span>
        ),
      },
      {
        key: "model",
        header: "Sensor",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{String(val ?? "—")}</span>,
      },
      {
        key: "t",
        header: "Inicio",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtEpoch(Number(val))}</span>,
      },
      {
        key: "duracion",
        header: "Duración",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtDur(val as number | null)}</span>,
      },
      {
        key: "distancia",
        header: "Distancia",
        sortable: true,
        render: (val) => <span className="font-mono">{fmtNum(val as number | null)} m</span>,
      },
      {
        key: "snr",
        header: "SNR",
        sortable: true,
        render: (val) => (
          <span className="font-mono">{val !== null ? fmtNum(Number(val), 1) : "—"}</span>
        ),
      },
    ],
    [],
  );

  const missingCustomRange =
    period === "custom" && (since === undefined || until === undefined || until <= since);

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      {!siteId ? (
        <>
          {sitesQuery.isError && (
            <Alert variant="error">
              <strong>No se pudieron cargar los centros 360:</strong>{" "}
              {getErrorMessage(sitesQuery.error)}
            </Alert>
          )}
          {sitesQuery.isLoading ? (
            <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
              Cargando catálogo de centros 360…
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-foreground px-4 py-2.5">
                <HelpHint
                  label="¿Para qué usar Vista 360?"
                  description="Elige un centro para ver sus zonas, horarios de mayor riesgo de robo, sensores activos e historial completo de embarcaciones y personas."
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => navigate("/sitios")}
                >
                  Configurar centros y NVR
                </Button>
              </div>
              <SiteGrid sites={sitesQuery.data ?? []} onSelect={updateSite} />
            </>
          )}
        </>
      ) : (
        <>
          <section
            aria-label="Cabecera del centro 360"
            className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
          >
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => updateSite(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-secondary transition hover:text-primary"
                >
                  <IconArrowLeft size={14} />
                  Centros
                </button>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SiteInlineName
                      siteId={siteId}
                      name={d?.site.name ?? `Centro ${siteId}`}
                      disabled={!canMutate}
                      isSaving={renameSite.isPending}
                      onRename={handleRenameSite}
                    />
                    <SiteProvenanceModal siteId={siteId} siteName={d?.site.name} />
                    {overview.isEnriching && (
                      <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300">
                        Completando mapa y cinemática…
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-secondary">
                    {d?.site.empresa ? `${d.site.empresa} · ` : ""}
                    {d?.sensors.map((s) => `${s.model} (${s.serial})`).join(" · ") ||
                      "Cargando sensores…"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap rounded-lg border border-border bg-background p-0.5">
                  {PERIODS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updatePeriod(item.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        period === item.id
                          ? "bg-contrast text-contrast-100"
                          : "text-secondary hover:text-primary"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/live?site=${siteId}`)}
                >
                  Ver en vivo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPdfOpen(true)}
                  leftIcon={<IconFileTypePdf size={15} />}
                >
                  Informe PDF
                </Button>
              </div>
            </div>

            {period === "custom" && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5 text-xs">
                <label className="flex items-center gap-1.5 text-secondary">
                  Desde
                  <input
                    type="datetime-local"
                    value={customFromInput}
                    onChange={(e) => setCustomFromInput(e.target.value)}
                    className="h-8 rounded border border-border bg-background px-2 text-xs text-primary"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-secondary">
                  Hasta
                  <input
                    type="datetime-local"
                    value={customToInput}
                    onChange={(e) => setCustomToInput(e.target.value)}
                    className="h-8 rounded border border-border bg-background px-2 text-xs text-primary"
                  />
                </label>
                <Button type="button" size="sm" variant="solid" onClick={applyCustomRange}>
                  Aplicar rango
                </Button>
              </div>
            )}
          </section>

          {missingCustomRange && (
            <Alert variant="info">
              Selecciona fecha y hora de inicio y término para consultar el rango personalizado.
            </Alert>
          )}

          {overview.isError && (
            <Alert variant="error">
              <strong>Error cargando Centro 360:</strong> {getErrorMessage(overview.error)}
            </Alert>
          )}

          {overview.isLoading && !d && (
            <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
              Calculando inteligencia 360 del centro…
            </div>
          )}

          {d && (
            <>
              <ScopeSummary
                scope={d.scope}
                tracks={d.kpis.tracks}
                extraCell={{
                  label: "Total histórico centro",
                  value: fmtNum(d.data_total),
                  hint: `Desde ${fmtEpoch(d.data_from)}`,
                }}
              />

              {d.narrative && d.narrative.length > 0 && (
                <section
                  aria-label="Lectura ejecutiva del centro"
                  className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
                >
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-secondary">
                    Lectura automática · {d.period.label}
                  </div>
                  <ul className="flex flex-col gap-1 text-sm text-primary">
                    {d.narrative.map((line, idx) => (
                      <li key={idx}>• {line}</li>
                    ))}
                  </ul>
                </section>
              )}

              <SitePulseTiles data={d} />

              <Site360Map3D
                siteId={siteId}
                mode={mode}
                onModeChange={updateMode}
                mapData={d.map}
                canMutate={canMutate}
              />

              <BehaviorSummaryPanel behavior={d.behavior} hideSites />

              {d.kpis.tracks === 0 ? (
                <Alert variant="info">
                  Sin tracks registrados para este centro dentro de la ventana seleccionada.
                </Alert>
              ) : (
                <>
                  <section
                    aria-label="Patrón semanal del centro"
                    className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
                  >
                    <h2 className="mb-3 text-sm font-semibold text-primary">
                      Mapa horario semanal (hora local America/Santiago)
                    </h2>
                    <ActivityHeatGrid matrix={d.heat} />
                  </section>

                  <SiteAdvancedPanel advanced={d.advanced} />

                  <SiteScatterPanel data={d} />

                  <SensorComparisonPanel
                    key={`${siteId}-${period}-${since ?? ""}-${until ?? ""}`}
                    siteId={siteId}
                    period={period}
                    since={since}
                    until={until}
                    peers={d.peers}
                    initialComparison={d.comparison}
                  />

                  <section aria-label="Tracks más extensos del período">
                    <DataTableWidget
                      title="Tracks destacados por duración"
                      subtitle="Haz clic en una fila para inspeccionar el track en Revisión"
                      data={d.top_tracks ?? []}
                      columns={topTrackColumns}
                      pageSize={10}
                      rowKey={(row) => row.track_key}
                      onRowClick={(row) =>
                        navigate(`/revision?track=${encodeURIComponent(row.track_key)}`)
                      }
                    />
                  </section>
                </>
              )}
            </>
          )}

          <PdfBatchModal
            key={`${siteId}-${pdfOpen ? "open" : "closed"}`}
            open={pdfOpen}
            onClose={() => setPdfOpen(false)}
            currentSiteId={siteId}
            period={period}
            since={since}
            until={until}
            sites={sitesQuery.data ?? []}
          />
        </>
      )}
    </div>
  );
}
