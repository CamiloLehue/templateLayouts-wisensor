import { useEffect, useMemo, useState } from "react";
import { IconBolt } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import {
  GeoColumnsSelector,
  useWorkspaceDatasets,
  type GeoColumnsSelection,
} from "@/features/workspace";
import { fmtNum } from "@/utils/format";
import { useReportActions, useReportOptions } from "../hooks/useReports";
import { REPORT_FORMATS } from "../libs/reportFormat";
import { reportsService } from "../services/reports.service";
import type { ReportJob } from "../types/reports.types";
import { ReportDoneSummary, ReportProgressCard } from "./ReportProgressCard";

/** Workspace DuckDB dataset report builder (`kind: "dataset"`) with section profiling and prewarm. */
export function DatasetReportForm({
  initialDataset = "",
  activeJobs,
  canMutate,
}: {
  initialDataset?: string;
  activeJobs: ReportJob[];
  canMutate: boolean;
}) {
  const datasetsQuery = useWorkspaceDatasets();
  const datasets = datasetsQuery.data ?? [];
  const { start } = useReportActions();

  const [dataset, setDataset] = useState(initialDataset);
  const [title, setTitle] = useState("");
  const [cols, setCols] = useState<GeoColumnsSelection>({});
  const [where, setWhere] = useState("");
  const [gapS, setGapS] = useState("600");
  const [selectedSections, setSelectedSections] = useState<string[] | null>(null);
  const [formats, setFormats] = useState<string[]>(["pdf", "xlsx", "csv"]);
  const [delim, setDelim] = useState(",");
  const [jobId, setJobId] = useState<string | null>(null);

  const optsQuery = useReportOptions(dataset);
  const opts = optsQuery.data;
  const activeSections = useMemo(
    () =>
      selectedSections ??
      (opts?.sections.filter((s) => s.available).map((s) => s.key) ?? []),
    [selectedSections, opts],
  );

  useEffect(() => {
    if (!canMutate || !dataset || !activeSections.length || opts?.large) return;
    const t = window.setTimeout(() => {
      void reportsService
        .prewarm({
          dataset,
          columns: Object.fromEntries(Object.entries(cols).filter(([, v]) => Boolean(v))),
          where: where.trim() || undefined,
          max_gap_s: Number(gapS) || 600,
          sections: activeSections,
          formats,
        })
        .catch(() => {});
    }, 600);
    return () => window.clearTimeout(t);
  }, [canMutate, dataset, cols, where, gapS, activeSections, formats, opts?.large]);

  const toggleSection = (key: string) => {
    setSelectedSections(
      activeSections.includes(key)
        ? activeSections.filter((x) => x !== key)
        : [...activeSections, key],
    );
  };

  const toggleFormat = (fmt: string) =>
    setFormats((prev) =>
      prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt],
    );

  const handleGenerate = async () => {
    try {
      const created = await start.mutateAsync({
        kind: "dataset",
        spec: {
          dataset,
          title: title.trim() || undefined,
          columns: Object.fromEntries(Object.entries(cols).filter(([, v]) => Boolean(v))),
          where: where.trim() || undefined,
          max_gap_s: Number(gapS) || 600,
          sections: activeSections,
          formats,
          csv_delimiter: delim,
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
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ds-rep-name">Dataset</Label>
            <select
              id="ds-rep-name"
              value={dataset}
              onChange={(e) => {
                setDataset(e.target.value);
                setCols({});
                setSelectedSections(null);
              }}
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
            >
              <option value="">— seleccionar dataset —</option>
              {datasets.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} ({fmtNum(d.rows ?? 0)} filas)
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="ds-rep-title">Título del informe</Label>
            <Input
              id="ds-rep-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={dataset ? `Informe consolidado · ${dataset}` : ""}
            />
          </div>
        </div>

        {dataset && (
          <GeoColumnsSelector
            dataset={dataset}
            datasets={datasets}
            value={cols}
            onChange={setCols}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ds-rep-where">Filtro SQL WHERE (opcional)</Label>
            <Input
              id="ds-rep-where"
              value={where}
              onChange={(e) => setWhere(e.target.value)}
              placeholder="ts >= '2026-01-01'"
            />
          </div>
          <div>
            <Label htmlFor="ds-rep-gap">Corte de visita (s)</Label>
            <Input
              id="ds-rep-gap"
              type="number"
              value={gapS}
              onChange={(e) => setGapS(e.target.value)}
            />
          </div>
        </div>

        {opts?.large && (
          <Alert variant="warning">
            Dataset muy grande ({fmtNum(opts.rows)} filas): algunas secciones punto a punto se desactivan para proteger memoria.
          </Alert>
        )}

        {opts && (
          <div className="space-y-3 border-t border-border/60 pt-3">
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-secondary">Secciones</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {opts.sections.map((s) => (
                  <Checkbox
                    key={s.key}
                    disabled={!s.available}
                    checked={activeSections.includes(s.key)}
                    onChange={() => toggleSection(s.key)}
                    label={s.available ? s.label : `${s.label} (${s.reason || "no disponible"})`}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-medium text-secondary">Formatos</p>
              <div className="flex flex-wrap gap-3">
                {REPORT_FORMATS.map((f) => (
                  <Checkbox
                    key={f.id}
                    checked={formats.includes(f.id)}
                    onChange={() => toggleFormat(f.id)}
                    label={f.label}
                  />
                ))}
              </div>
            </div>

            {formats.includes("csv") && (
              <div className="w-48">
                <Label htmlFor="ds-rep-delim">Separador CSV</Label>
                <select
                  id="ds-rep-delim"
                  value={delim}
                  onChange={(e) => setDelim(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary"
                >
                  <option value=",">coma ( , )</option>
                  <option value=";">punto y coma ( ; )</option>
                  <option value={"\t"}>tabulador</option>
                </select>
              </div>
            )}
          </div>
        )}

        <Button
          type="button"
          variant="solid"
          leftIcon={<IconBolt size={15} />}
          disabled={
            !canMutate ||
            !dataset ||
            !formats.length ||
            !activeSections.length ||
            start.isPending
          }
          isLoading={start.isPending}
          onClick={() => void handleGenerate()}
        >
          Generar informe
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
            Selecciona un dataset del workspace local para revisar secciones disponibles.
          </div>
        )}
      </div>
    </div>
  );
}
