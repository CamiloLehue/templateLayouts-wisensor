import { useState } from "react";
import { IconFileTypePdf } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { casesService } from "../services/cases.service";
import type { CaseDetail } from "../types/cases.types";

interface CaseReportTabProps {
  detail: CaseDetail;
  canMutate?: boolean;
}

/** Forensic case dossier PDF generator (`POST /cases/{cid}/report`). */
export function CaseReportTab({ detail, canMutate = false }: CaseReportTabProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const handleGenerate = async () => {
    if (!canMutate) return;
    setBusy(true);
    try {
      await casesService.downloadCasePdf(detail.id, detail.code);
      toast.success("Informe forense PDF generado y descargado");
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo generar el PDF del caso."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-foreground p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Informe forense del caso (PDF)
          </h2>
          <p className="mt-1 text-xs text-secondary">
            Incluye portada, sello de integridad criptográfica, inventario con SHA-256 completo, cuadros clave YOLO, trazas radar, notas y cadena de custodia.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="solid"
          disabled={!canMutate}
          isLoading={busy}
          leftIcon={<IconFileTypePdf size={15} />}
          onClick={() => void handleGenerate()}
        >
          Generar PDF
        </Button>
      </div>
    </div>
  );
}
