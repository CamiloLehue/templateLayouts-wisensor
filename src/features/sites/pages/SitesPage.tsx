import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  Alert,
  Button,
  HelpHint,
  Input,
  WorkflowContextBar,
} from "@/components/ui";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { fmtDate, fmtNum } from "@/utils/format";
import { SiteEditor } from "../components/SiteEditor";
import { SiteInlineName } from "../components/SiteInlineName";
import { useNvrsList, useRenameSite, useSitesList } from "../hooks/useSites";

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

/**
 * Full-page management view for sites, zone layer visibility, radar position estimation,
 * data provenance inspection, and NVR camera channel mapping.
 */
export function SitesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { canMutate, isReadOnly } = usePermissions();
  const toast = useToast();

  const sitesQuery = useSitesList();
  const nvrsQuery = useNvrsList();
  const renameMutation = useRenameSite();

  const siteParamRaw = searchParams.get("site");
  const siteFromUrl =
    siteParamRaw && /^\d+$/.test(siteParamRaw.trim())
      ? Number(siteParamRaw.trim())
      : null;

  const [manualSelectedId, setManualSelectedId] = useState<number | null>(null);
  const selectedId = manualSelectedId ?? siteFromUrl;
  const setSelectedId = (id: number | null) => setManualSelectedId(id);
  const [query, setQuery] = useState("");

  const allSites = useMemo(() => sitesQuery.data ?? [], [sitesQuery.data]);
  const filteredSites = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return allSites;
    }
    return allSites.filter((site) =>
      `${site.id} ${site.name} ${site.empresa ?? ""}`
        .toLowerCase()
        .includes(trimmed),
    );
  }, [allSites, query]);

  const handleRenameSite = async (siteId: number, name: string) => {
    if (!canMutate) {
      return;
    }
    try {
      const updated = await renameMutation.mutateAsync({ siteId, name });
      toast.success(
        name
          ? `Centro renombrado a «${updated.name}»`
          : "Se restauró el nombre de origen",
      );
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "No se pudo renombrar el centro."),
      );
      throw err;
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />
      <WorkflowContextBar
        title="Configuración de centros"
        currentStep="sites"
        preset="sites"
        siteId={selectedId}
        nextStep={{ label: "Dibujar / importar zonas", to: "/zonas" }}
      />
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-primary">
              Sitios y capas
            </h1>
            {isReadOnly && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-secondary">
                Solo lectura
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-secondary">
            Cada centro con sus zonas vigentes, capas activas, pines, NVR y
            cámaras para rescatar evidencia.
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo se vinculan centros, zonas y NVR?"
              description="Selecciona un centro a la izquierda para activar sus capas (módulos o perímetros), ubicar radares y asociar canales de cámaras NVR para rescate de clips."
            />
          </div>
        </div>

        <span className="inline-flex w-fit items-center rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-primary">
          {allSites.length} {allSites.length === 1 ? "centro" : "centros"}
        </span>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <aside className="flex flex-col rounded-xl border border-border bg-foreground p-4 shadow-xs xl:col-span-4">
          <div className="mb-3">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar centro…"
              aria-label="Buscar centro"
              className="text-xs"
            />
          </div>

          {sitesQuery.isError && (
            <Alert variant="error" className="mb-3">
              {extractErrorMessage(
                sitesQuery.error,
                "Error al cargar los centros.",
              )}
            </Alert>
          )}

          {sitesQuery.isLoading ? (
            <p className="py-8 text-center text-xs text-secondary">
              Cargando centros…
            </p>
          ) : filteredSites.length === 0 ? (
            <p className="py-8 text-center text-xs text-secondary">
              {allSites.length === 0
                ? "No hay centros disponibles."
                : "Ningún centro coincide con la búsqueda."}
            </p>
          ) : (
            <div className="max-h-[720px] space-y-2 overflow-y-auto pr-1">
              {filteredSites.map((site) => {
                const isSelected = selectedId === site.id;
                const zonesSummary = Object.entries(
                  site.zones_by_category ?? {},
                )
                  .map(([cat, count]) => `${count} ${cat}`)
                  .join(" · ");

                return (
                  <div
                    key={site.id}
                    className={`rounded-lg border p-3 transition ${
                      isSelected
                        ? "border-blue-500 bg-background"
                        : "border-border bg-background/40 hover:bg-background"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedId(site.id)}
                        className="min-w-0 flex-1 cursor-pointer rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <div className="truncate text-sm font-semibold text-primary">
                          {site.name}
                        </div>
                        <div className="mt-1 truncate text-xs text-secondary">
                          {site.empresa || "—"}
                          {zonesSummary ? ` · ${zonesSummary}` : ""}
                        </div>
                        <div className="mt-0.5 text-xs text-secondary">
                          {fmtNum(site.tracks_24h ?? 0)} tracks 24 h · último{" "}
                          {fmtDate(site.last_seen)}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <SiteInlineName
                          siteId={site.id}
                          name={site.name}
                          hideLabel
                          disabled={!canMutate}
                          isSaving={renameMutation.isPending}
                          onRename={handleRenameSite}
                        />
                        {site.nvr_name && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-500">
                            NVR
                          </span>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          title="Abrir Centro 360"
                          onClick={() => navigate(`/360?site=${site.id}`)}
                          className="px-2 py-1 text-xs"
                        >
                          360
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <main className="xl:col-span-8">
          {selectedId !== null ? (
            <SiteEditor
              key={selectedId}
              siteId={selectedId}
              nvrs={nvrsQuery.data ?? []}
            />
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary shadow-xs">
              <p className="font-medium text-primary">Seleccione un centro.</p>
              <p className="text-xs text-secondary">
                Edita sus capas activas, radares y canales de cámara NVR o crea zonas geográficas primero.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => navigate("/zonas")}
                >
                  Gestionar zonas geográficas
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => navigate("/repositorio")}
                >
                  Revisar réplica de centros
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
