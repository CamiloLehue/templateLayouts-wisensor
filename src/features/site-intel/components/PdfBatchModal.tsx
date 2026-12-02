import { useMemo, useState } from "react";
import { Modal } from "@/components/ui";
import { siteIntelService } from "../services/siteIntel.service";
import type { Site360SiteItem } from "../types/siteIntel.types";

interface PdfBatchModalProps {
  open: boolean;
  onClose: () => void;
  currentSiteId: number;
  period: string;
  since?: number;
  until?: number;
  sites: Site360SiteItem[];
}

/** Light modal configuring PDF export for the current center or selected multi-site batch. */
export function PdfBatchModal({
  open,
  onClose,
  currentSiteId,
  period,
  since,
  until,
  sites,
}: PdfBatchModalProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([currentSiteId]);

  const toggleSite = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const downloadHref = useMemo(
    () =>
      siteIntelService.buildBatchPdfUrl({
        period,
        siteIds: selectedIds.length ? selectedIds : [currentSiteId],
        since,
        until,
      }),
    [currentSiteId, period, selectedIds, since, until],
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Exportar informe PDF"
      subtitle="Genera un dossier PDF con KPIs, mapas, cobertura y comparativas del período activo."
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs text-secondary">
          <span>Centros incluidos ({selectedIds.length})</span>
          <button
            type="button"
            className="text-accent hover:underline"
            onClick={() => setSelectedIds(sites.map((s) => s.id))}
          >
            Seleccionar todos
          </button>
        </div>

        <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-background/60 p-2">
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

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-secondary hover:text-primary"
          >
            Cancelar
          </button>
          <a
            href={downloadHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
          >
            Descargar PDF
          </a>
        </div>
      </div>
    </Modal>
  );
}
