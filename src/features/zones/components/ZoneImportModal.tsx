import { useId, useState, type FormEvent } from "react";
import { Alert, Button, Label, Modal } from "@/components/ui";

/** Props for `ZoneImportModal`. */
export interface ZoneImportModalProps {
  open: boolean;
  onClose: () => void;
  isImporting?: boolean;
  onImport: (geojson: unknown) => Promise<void>;
}

/**
 * Accessible modal for pasting a GeoJSON `FeatureCollection` or `Feature`
 * and importing it into the backend via `/zones/import-json`.
 */
export function ZoneImportModal({
  open,
  onClose,
  isImporting = false,
  onImport,
}: ZoneImportModalProps) {
  const textareaId = useId();
  const [rawJson, setRawJson] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRawJson("");
      setErrorMessage(null);
    }
  }

  const handleClose = () => {
    if (isImporting) {
      return;
    }
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = rawJson.trim();
    if (!trimmed) {
      setErrorMessage("Pega un objeto GeoJSON válido antes de importar.");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      const detail =
        err instanceof Error && err.message ? err.message : "sintaxis inválida";
      setErrorMessage(`JSON inválido: ${detail}`);
      return;
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      setErrorMessage(
        "El JSON debe ser un objeto GeoJSON (FeatureCollection o Feature).",
      );
      return;
    }

    setErrorMessage(null);
    try {
      await onImport(parsed);
      onClose();
    } catch (err) {
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message
          : "No se pudieron importar las zonas.";
      setErrorMessage(detail);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeOnBackdrop={!isImporting}
      title="Pegar zonas en JSON / GeoJSON"
      subtitle="FeatureCollection o Feature con properties.name, color, radius_m (Point) o buffer_m (LineString)."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

        <div>
          <Label htmlFor={textareaId} required>
            GeoJSON (FeatureCollection o Feature)
          </Label>
          <textarea
            id={textareaId}
            rows={12}
            value={rawJson}
            onChange={(event) => setRawJson(event.target.value)}
            disabled={isImporting}
            placeholder='{"type":"FeatureCollection","features":[...]}'
            className="block w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-primary placeholder-secondary transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isImporting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="solid"
            isLoading={isImporting}
            loadingText="Importando…"
          >
            Importar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
