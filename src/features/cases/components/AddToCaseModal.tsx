import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { Button, Modal } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useCasesList } from "../hooks/useCases";
import {
  CASES_LIST_QUERY_KEY,
  caseDetailKey,
  casesService,
} from "../services/cases.service";

interface AddToCaseModalProps {
  open: boolean;
  trackKeys: string[];
  onClose: () => void;
}

/**
 * Reusable modal invoked from ReviewPage to attach single/batch radar tracks (plus their
 * NVR evidence and snapshot hashes) into an open forensic case.
 */
export function AddToCaseModal({
  open,
  trackKeys,
  onClose,
}: AddToCaseModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const casesQuery = useCasesList();

  const openCases = useMemo(
    () =>
      (casesQuery.data?.cases ?? []).filter(
        (c) => c.status === "abierto" || c.status === "en_analisis",
      ),
    [casesQuery.data?.cases],
  );

  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const resolvedCaseId =
    selectedCaseId && openCases.some((c) => c.id === selectedCaseId)
      ? selectedCaseId
      : (openCases[0]?.id ?? "");

  const attachMutation = useMutation({
    mutationFn: async () => {
      await casesService.addTracks(resolvedCaseId, trackKeys);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CASES_LIST_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: caseDetailKey(resolvedCaseId) }),
      ]);
      toast.success(
        "Track agregado al caso con instantánea, período protegido y videos NVR.",
      );
      onClose();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "No se pudo agregar al caso."));
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Agregar a caso forense"
      subtitle="Se guarda el recorrido completo con SHA-256, se protege de la retención y se copian los videos NVR."
    >
      {casesQuery.isLoading ? (
        <div className="py-4 text-center text-xs text-secondary">
          Cargando casos abiertos…
        </div>
      ) : openCases.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p className="text-xs text-secondary">
            No hay casos abiertos o en análisis todavía.
          </p>
          <Button
            type="button"
            size="sm"
            variant="solid"
            onClick={() => {
              onClose();
              navigate("/casos");
            }}
          >
            Ir a Casos forenses
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs text-secondary">
            Seleccionar caso ({trackKeys.length} track{trackKeys.length === 1 ? "" : "s"})
            <select
              value={resolvedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
            >
              {openCases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!resolvedCaseId || trackKeys.length === 0}
              isLoading={attachMutation.isPending}
              onClick={() => void attachMutation.mutateAsync()}
            >
              Agregar
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
