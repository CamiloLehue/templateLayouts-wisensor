import { useMemo, useState } from "react";
import { IconBolt } from "@tabler/icons-react";
import { Button, Checkbox, Input } from "@/components/ui";
import { useSitesList } from "@/features/sites";
import { useReportActions, useReportPeriod } from "../hooks/useReports";
import type { ReportJob } from "../types/reports.types";
import { PeriodPickerBar } from "./PeriodPickerBar";
import { ReportDoneSummary, ReportProgressCard } from "./ReportProgressCard";

/** Multi-site batch closing report packaged in a ZIP archive (`kind: "lote"`). */
export function BatchReportForm({
  activeJobs,
  canMutate,
}: {
  activeJobs: ReportJob[];
  canMutate: boolean;
}) {
  const sitesQuery = useSitesList();
  const { start } = useReportActions();
  const p = useReportPeriod("vida");

  const [allSites, setAllSites] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [filter, setFilter] = useState("");
  const [includeKinds, setIncludeKinds] = useState<string[]>(["ejecutivo"]);
  const [withGlobal, setWithGlobal] = useState(true);
  const [jobId, setJobId] = useState<string | null>(null);

  const sites = useMemo(
    () =>
      [...(sitesQuery.data ?? [])].sort(
        (a, b) => (b.tracks_24h ?? 0) - (a.tracks_24h ?? 0),
      ),
    [sitesQuery.data],
  );

  const shownSites = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return sites.filter(
      (s) =>
        !q || `${s.id} ${s.name} ${s.empresa || ""}`.toLowerCase().includes(q),
    );
  }, [sites, filter]);

  const toggleKind = (k: string) =>
    setIncludeKinds((prev) =>
      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k],
    );

  const toggleSite = (id: number) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const targetCount = allSites ? sites.length : selectedIds.length;

  const handleGenerate = async () => {
    try {
      const created = await start.mutateAsync({
        kind: "lote",
        spec: {
          ...p.buildSpec(),
          include: includeKinds,
          include_global: withGlobal,
          site_ids: allSites ? undefined : selectedIds,
        },
      });
      setJobId(created.id);
    } catch {
      // Mutation onError surfaces feedback toast
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-4 rounded-xl border border-border bg-foreground p-4 text-xs">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Cierre · informes de todos los centros (ZIP)
          </h2>
          <p className="text-secondary">
            Genera centro por centro informes ejecutivos y/u operativos más el consolidado global en un archivo ZIP.
          </p>
        </div>

        <PeriodPickerBar
          period={p.period}
          onChange={p.setPeriod}
          since={p.since}
          until={p.until}
          onSinceChange={p.setSince}
          onUntilChange={p.setUntil}
        />

        <div className="space-y-2">
          <p className="text-[11px] font-medium text-secondary">Contenido por centro</p>
          <div className="flex flex-wrap gap-4">
            <Checkbox
              checked={includeKinds.includes("ejecutivo")}
              onChange={() => toggleKind("ejecutivo")}
              label="Ejecutivo PDF (Centro 360)"
            />
            <Checkbox
              checked={includeKinds.includes("operativo")}
              onChange={() => toggleKind("operativo")}
              label="Operativo PDF (últimos 14d máx.)"
            />
            <Checkbox
              checked={withGlobal}
              onChange={(e) => setWithGlobal(e.target.checked)}
              label="Incluir informe general global"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant={allSites ? "solid" : "outline"}
              onClick={() => setAllSites(true)}
            >
              Todos ({sites.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={!allSites ? "solid" : "outline"}
              onClick={() => setAllSites(false)}
            >
              Elegir ({selectedIds.length})
            </Button>
          </div>

          {!allSites && (
            <div className="space-y-2">
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Buscar centro…"
              />
              <div className="flex max-h-40 flex-wrap gap-2 overflow-auto rounded-lg border border-border bg-background/60 p-2">
                {shownSites.map((s) => (
                  <Checkbox
                    key={s.id}
                    checked={selectedIds.includes(s.id)}
                    onChange={() => toggleSite(s.id)}
                    label={s.name}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="solid"
          leftIcon={<IconBolt size={15} />}
          disabled={
            !canMutate ||
            !targetCount ||
            (!includeKinds.length && !withGlobal) ||
            start.isPending
          }
          isLoading={start.isPending}
          onClick={() => void handleGenerate()}
        >
          Generar {targetCount} centro(s)
        </Button>
      </div>

      <div>
        {jobId ? (
          <ReportProgressCard
            id={jobId}
            activeJobs={activeJobs}
            canMutate={canMutate}
            renderDone={(job) => <ReportDoneSummary job={job} />}
          />
        ) : (
          <div className="rounded-xl border border-border bg-foreground p-6 text-xs text-secondary">
            Ideal para cierres mensuales o semanales; el progreso se mantiene visible en la bandeja inferior.
          </div>
        )}
      </div>
    </div>
  );
}
