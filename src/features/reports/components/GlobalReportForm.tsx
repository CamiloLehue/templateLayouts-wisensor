import { useState } from "react";
import { IconBolt } from "@tabler/icons-react";
import { Button, Checkbox } from "@/components/ui";
import { useReportActions, useReportPeriod } from "../hooks/useReports";
import { REPORT_FORMATS } from "../libs/reportFormat";
import type { ReportJob } from "../types/reports.types";
import { PeriodPickerBar } from "./PeriodPickerBar";
import { ReportDoneSummary, ReportProgressCard } from "./ReportProgressCard";

/** Global multi-site consolidated report generator (`kind: "global"`). */
export function GlobalReportForm({
  activeJobs,
  canMutate,
}: {
  activeJobs: ReportJob[];
  canMutate: boolean;
}) {
  const { start } = useReportActions();
  const p = useReportPeriod("vida");
  const [formats, setFormats] = useState<string[]>(["pdf", "xlsx", "csv"]);
  const [jobId, setJobId] = useState<string | null>(null);

  const toggleFmt = (fmt: string) =>
    setFormats((prev) =>
      prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt],
    );

  const handleGenerate = async () => {
    try {
      const created = await start.mutateAsync({
        kind: "global",
        spec: { ...p.buildSpec(), formats },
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
            Informe general global · todos los centros
          </h2>
          <p className="text-secondary">
            Cierre consolidado del repositorio: KPIs globales, tabla por centro, clases, evolución diaria/mensual y súper alertas por zona.
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-secondary">Período</p>
          <PeriodPickerBar
            period={p.period}
            onChange={p.setPeriod}
            since={p.since}
            until={p.until}
            onSinceChange={p.setSince}
            onUntilChange={p.setUntil}
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-secondary">Formatos</p>
          <div className="flex flex-wrap gap-3">
            {REPORT_FORMATS.map((f) => (
              <Checkbox
                key={f.id}
                checked={formats.includes(f.id)}
                onChange={() => toggleFmt(f.id)}
                label={`${f.label} (${f.desc})`}
              />
            ))}
          </div>
        </div>

        <Button
          type="button"
          variant="solid"
          leftIcon={<IconBolt size={15} />}
          disabled={!canMutate || !formats.length || start.isPending}
          isLoading={start.isPending}
          onClick={() => void handleGenerate()}
        >
          Generar informe global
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
            Se genera en segundo plano con avance en porcentaje y notificación al terminar.
          </div>
        )}
      </div>
    </div>
  );
}
