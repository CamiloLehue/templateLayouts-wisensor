import { useState } from "react";
import { IconDownload } from "@tabler/icons-react";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { siteIntelService } from "../services/siteIntel.service";
import type { GeneratedReportRecord, Site360SiteItem } from "../types/siteIntel.types";

interface PdfBatchModalProps {
  open: boolean;
  onClose: () => void;
  currentSiteId: number;
  period: string;
  since?: number;
  until?: number;
  sites: Site360SiteItem[];
}

interface ReadyReport {
  siteId: number;
  siteName: string;
  report: GeneratedReportRecord;
}

/** Light modal configuring PDF generation via `/reports/site` or `/reports/operational`. */
export function PdfBatchModal({
  open,
  onClose,
  currentSiteId,
  period,
  since,
  until,
  sites,
}: PdfBatchModalProps) {
  const toast = useToast();
  const [selectedIds, setSelectedIds] = useState<number[]>([currentSiteId]);
  const [kind, setKind] = useState<"ejecutivo" | "operativo">("ejecutivo");
  const [generating, setGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [readyReports, setReadyReports] = useState<ReadyReport[]>([]);

  const toggleSite = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleGenerate = async () => {
    const targets = selectedIds.length ? selectedIds : [currentSiteId];
    setGenerating(true);
    try {
      const results: ReadyReport[] = [];
      for (const sid of targets) {
        const report = await siteIntelService.generateSiteReport({
          siteId: sid,
          period,
          kind,
          since,
          until,
        });
        const matched = sites.find((s) => s.id === sid);
        results.push({
          siteId: sid,
          siteName: matched?.name ?? `Centro ${sid}`,
          report,
        });
      }
      setReadyReports(results);
      toast.success(
        results.length === 1
          ? "Informe PDF listo para descargar"
          : `${results.length} informes PDF generados`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo generar el informe PDF."));
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (reportId: string) => {
    setDownloadingId(reportId);
    try {
      await siteIntelService.downloadReport(reportId, "pdf");
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo descargar el PDF."));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Exportar informe PDF"
      subtitle="Genera informes ejecutivos o operativos en PDF usando el servicio oficial de reportes."
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-secondary">Tipo:</span>
          {(
            [
              { id: "ejecutivo", label: "Ejecutivo 360" },
              { id: "operativo", label: "Operativo detalle" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKind(opt.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                kind === opt.id
                  ? "bg-contrast text-contrast-100"
                  : "border border-border bg-background text-secondary hover:text-primary"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs text-secondary">
          <span>Centros incluidos ({selectedIds.length})</span>
          <button
            type="button"
            className="text-sky-400 hover:underline"
            onClick={() => setSelectedIds(sites.map((s) => s.id))}
          >
            Seleccionar todos
          </button>
        </div>

        <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-background/60 p-2">
          {sites.map((site) => {
            const checked = selectedIds.includes(site.id);
            return (
              <label
                key={site.id}
                className="flex cursor-pointer items-center justify-between rounded px-2 py-1 text-xs hover:bg-foreground"
              >
                <span className="flex items-center gap-2 text-primary">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSite(site.id)}
                  />
                  {site.name}
                </span>
                <span className="font-mono text-[11px] text-secondary">#{site.id}</span>
              </label>
            );
          })}
        </div>

        {readyReports.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
            {readyReports.map(({ siteId: sid, siteName, report }) => (
              <div
                key={report.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="truncate font-medium text-primary">
                  {report.title || siteName} ({sid})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="solid"
                  isLoading={downloadingId === report.id}
                  onClick={() => void handleDownload(report.id)}
                  leftIcon={<IconDownload size={13} />}
                >
                  Descargar PDF
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="solid"
            isLoading={generating}
            onClick={() => void handleGenerate()}
          >
            Generar PDF
          </Button>
        </div>
      </div>
    </Modal>
  );
}
