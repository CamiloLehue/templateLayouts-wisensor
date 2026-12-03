import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { IconDownload, IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { VideoAnalysisPanel } from "@/features/video-analytics";
import { fmtDate, fmtDur } from "@/utils/format";
import { fmtBytes, fromLocalInput, toLocalInput } from "../libs/caseFormat";
import { buildCaseItemFileUrl, casesService } from "../services/cases.service";
import type { CaseItem } from "../types/cases.types";

const META_LABELS: Record<string, string> = {
  duration_s: "Duración",
  codec: "Códec",
  width: "Ancho",
  height: "Alto",
  fps: "FPS",
  resolution: "Resolución",
  make: "Fabricante",
  model: "Modelo",
  doc_creator: "Autor",
  pages: "Páginas",
  words: "Palabras",
  points: "Puntos",
  centro: "Centro",
  clase_radar: "Clase radar",
  label: "Etiqueta humana",
  channel: "Canal NVR",
  track_key: "Track",
  end_ts: "Fin",
  zones: "Zonas",
};

interface CaseItemViewerProps {
  caseId: string;
  item: CaseItem;
  closed: boolean;
  canMutate: boolean;
  saving?: boolean;
  onSaveAnnotation: (payload: {
    itemId: string;
    notes?: string;
    event_ts?: number | null;
  }) => Promise<unknown>;
  onRemoveItem: (payload: { itemId: string; reason: string }) => Promise<unknown>;
  onReloadCase: () => void;
}

/**
 * Sticky evidence inspector for any case item: previews video+YOLO, audio, image, PDF,
 * extracted document text, SHA-256 fingerprint, EXIF/track metadata, and analyst notes.
 */
export function CaseItemViewer({
  caseId,
  item,
  closed,
  canMutate,
  saving = false,
  onSaveAnnotation,
  onRemoveItem,
  onReloadCase,
}: CaseItemViewerProps) {
  const navigate = useNavigate();
  const [notes, setNotes] = useState(item.notes ?? "");
  const [tsInput, setTsInput] = useState(() => toLocalInput(item.event_ts));

  const textQuery = useQuery({
    queryKey: ["cases", "item-text", caseId, item.id],
    enabled: Boolean(item.has_text),
    queryFn: ({ signal }) => casesService.getItemText(caseId, item.id, signal),
    staleTime: 60_000,
  });

  const metaEntries = Object.entries(item.meta ?? {}).filter(
    ([k, v]) =>
      k in META_LABELS &&
      v !== null &&
      v !== "" &&
      !(Array.isArray(v) && v.length === 0),
  );
  const isPdf = item.mime === "application/pdf";
  const dirty =
    notes !== (item.notes ?? "") || tsInput !== toLocalInput(item.event_ts);

  const handleRemove = async () => {
    if (!canMutate || closed) return;
    const reason = window.prompt(
      "Motivo para retirar este elemento (queda registrado en custodia):",
    );
    if (reason && reason.trim()) {
      await onRemoveItem({ itemId: item.id, reason: reason.trim() });
    }
  };

  return (
    <aside
      aria-label="Visor de elemento de prueba"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:sticky lg:top-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold text-primary">{item.name}</h3>
        {item.rel_path && (
          <a
            href={buildCaseItemFileUrl(caseId, item.id, "original", true)}
            download
            className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] font-medium text-primary hover:border-sky-500"
          >
            <IconDownload size={13} />
            Original
          </a>
        )}
      </div>

      {item.kind === "video" && (
        <VideoAnalysisPanel
          key={item.id}
          sourceType="case_item"
          sourceId={item.id}
          src={buildCaseItemFileUrl(caseId, item.id, "web")}
          analysis={item.analysis ?? null}
          onChange={onReloadCase}
        />
      )}

      {item.kind === "evidence" && item.ref && (
        <VideoAnalysisPanel
          key={item.id}
          sourceType="evidence"
          sourceId={item.ref}
          src={buildCaseItemFileUrl(caseId, item.id)}
          analysis={item.analysis ?? null}
          onChange={onReloadCase}
        />
      )}

      {item.kind === "audio" && (
        <div className="flex flex-col gap-2">
          {item.meta?.has_thumb && (
            <img
              src={buildCaseItemFileUrl(caseId, item.id, "thumb")}
              alt="Forma de onda"
              className="w-full rounded border border-border bg-slate-950"
            />
          )}
          <audio
            src={buildCaseItemFileUrl(caseId, item.id)}
            controls
            className="w-full"
          />
        </div>
      )}

      {item.kind === "image" && (
        <a
          href={buildCaseItemFileUrl(caseId, item.id)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            src={buildCaseItemFileUrl(caseId, item.id)}
            alt={item.name}
            className="max-h-72 w-full rounded-lg border border-border object-contain"
          />
        </a>
      )}

      {isPdf && (
        <iframe
          title={item.name}
          src={buildCaseItemFileUrl(caseId, item.id)}
          className="h-80 w-full rounded-lg border border-border bg-white"
        />
      )}

      {textQuery.data?.text && !isPdf && (
        <pre className="max-h-56 overflow-auto rounded-lg border border-border bg-background/70 p-2.5 text-xs whitespace-pre-wrap text-primary">
          {textQuery.data.text}
        </pre>
      )}

      {item.kind === "track" && item.ref && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            navigate(`/revision?track=${encodeURIComponent(item.ref as string)}`)
          }
        >
          Abrir track en Revisión
        </Button>
      )}

      <div className="rounded-lg border border-border/70 bg-background/50 p-2.5 text-[11px]">
        <div className="text-secondary">SHA-256</div>
        <code className="break-all font-mono text-primary">
          {item.sha256 ?? "—"}
        </code>
      </div>

      <dl className="grid grid-cols-2 gap-1.5 text-xs">
        <div className="rounded bg-background/40 px-2 py-1">
          <dt className="text-[10px] text-secondary">Tipo / Tamaño</dt>
          <dd className="text-primary">
            {item.kind_name ?? item.kind} · {fmtBytes(item.size)}
          </dd>
        </div>
        <div className="rounded bg-background/40 px-2 py-1">
          <dt className="text-[10px] text-secondary">Subido por</dt>
          <dd className="truncate text-primary">{item.uploaded_by ?? "—"}</dd>
        </div>
        {metaEntries.map(([key, val]) => (
          <div key={key} className="rounded bg-background/40 px-2 py-1">
            <dt className="text-[10px] text-secondary">{META_LABELS[key]}</dt>
            <dd className="truncate text-primary">
              {key === "end_ts"
                ? fmtDate(Number(val))
                : key === "duration_s"
                  ? fmtDur(Number(val))
                  : Array.isArray(val)
                    ? val.join(", ")
                    : String(val)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2 border-t border-border/60 pt-2 text-xs">
        <label className="flex flex-col gap-1 text-secondary">
          Hora del hecho
          <input
            type="datetime-local"
            value={tsInput}
            disabled={closed || !canMutate}
            onChange={(e) => setTsInput(e.target.value)}
            className="h-8 rounded border border-border bg-background px-2 text-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-secondary">
          Notas del analista
          <textarea
            rows={3}
            value={notes}
            disabled={closed || !canMutate}
            onChange={(e) => setNotes(e.target.value)}
            className="rounded border border-border bg-background p-2 text-primary"
          />
        </label>
        {!closed && canMutate && (
          <div className="flex items-center justify-between pt-1">
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!dirty}
              isLoading={saving}
              onClick={() =>
                void onSaveAnnotation({
                  itemId: item.id,
                  notes,
                  event_ts: fromLocalInput(tsInput),
                })
              }
            >
              Guardar anotación
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              leftIcon={<IconTrash size={13} />}
              onClick={() => void handleRemove()}
            >
              Retirar
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
