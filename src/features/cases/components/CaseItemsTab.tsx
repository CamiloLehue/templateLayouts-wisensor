import { useMemo, useRef, useState } from "react";
import { IconFolderUp, IconNotes, IconRadar, IconUpload } from "@tabler/icons-react";
import { Button, Modal } from "@/components/ui";
import { AnalysisSummaryBadge } from "@/features/video-analytics";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDur } from "@/utils/format";
import { fmtBytes, fromLocalInput } from "../libs/caseFormat";
import { buildCaseItemFileUrl, casesService } from "../services/cases.service";
import type { CaseDetail, CaseItem } from "../types/cases.types";
import { CaseItemViewer } from "./CaseItemViewer";

const KIND_FILTERS = [
  { id: "", label: "Todo" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "image", label: "Imágenes" },
  { id: "document", label: "Documentos" },
  { id: "track", label: "Radar" },
  { id: "note", label: "Notas" },
] as const;

interface UploadQueueRow {
  name: string;
  rel: string;
  size: number;
  status: "en cola" | "subiendo" | "ok" | "error";
  error?: string;
}

interface CaseItemsTabProps {
  detail: CaseDetail;
  closed: boolean;
  canMutate: boolean;
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
  onAddNote: (payload: { text: string; event_ts?: number | null }) => Promise<unknown>;
  onAddTracks: (trackKeys: string[]) => Promise<unknown>;
  onSaveAnnotation: (payload: {
    itemId: string;
    notes?: string;
    event_ts?: number | null;
  }) => Promise<unknown>;
  onRemoveItem: (payload: { itemId: string; reason: string }) => Promise<unknown>;
  onReloadCase: () => Promise<unknown>;
}

/** Evidence grid, batch uploader, note/track modals, and right-hand sticky inspector. */
export function CaseItemsTab({
  detail,
  closed,
  canMutate,
  selectedItemId,
  onSelectItem,
  onAddNote,
  onAddTracks,
  onSaveAnnotation,
  onRemoveItem,
  onReloadCase,
}: CaseItemsTabProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const [kindFilter, setKindFilter] = useState<string>("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteTs, setNoteTs] = useState("");
  const [trackKeysText, setTrackKeysText] = useState("");
  const [submittingModal, setSubmittingModal] = useState(false);
  const [queue, setQueue] = useState<UploadQueueRow[]>([]);

  const filteredItems = useMemo(
    () =>
      detail.items.filter(
        (item) =>
          !kindFilter ||
          item.kind === kindFilter ||
          (kindFilter === "video" && item.kind === "evidence"),
      ),
    [detail.items, kindFilter],
  );

  const selectedItem =
    detail.items.find((item) => item.id === selectedItemId) ?? null;

  const groupedByFolder = useMemo(() => {
    const map: Record<string, CaseItem[]> = {};
    for (const item of filteredItems) {
      const metaFolder =
        typeof item.meta?.folder === "string" ? item.meta.folder : "";
      const parts = (item.rel_path ?? "").split("/");
      const pathFolder = parts.length > 3 ? parts.slice(2, -1).join("/") : "";
      const folder = metaFolder || pathFolder;
      if (!map[folder]) map[folder] = [];
      map[folder].push(item);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredItems]);

  const handleUploadFiles = async (files: FileList | null, withFolder = false) => {
    if (!files || !files.length || closed || !canMutate) return;
    const entries = Array.from(files).map((file) => {
      const webkitPath = (file as File & { webkitRelativePath?: string })
        .webkitRelativePath;
      const rel =
        withFolder && webkitPath
          ? webkitPath.split("/").slice(0, -1).join("/")
          : "";
      return { file, rel };
    });

    const base = queue.length;
    setQueue((prev) => [
      ...prev,
      ...entries.map((entry) => ({
        name: entry.file.name,
        rel: entry.rel,
        size: entry.file.size,
        status: "en cola" as const,
      })),
    ]);

    let okCount = 0;
    let errCount = 0;
    for (let i = 0; i < entries.length; i += 1) {
      const idx = base + i;
      setQueue((prev) =>
        prev.map((row, j) => (j === idx ? { ...row, status: "subiendo" } : row)),
      );
      try {
        await casesService.uploadFile(detail.id, {
          file: entries[i].file,
          rel_path: entries[i].rel,
        });
        okCount += 1;
        setQueue((prev) =>
          prev.map((row, j) => (j === idx ? { ...row, status: "ok" } : row)),
        );
      } catch (error) {
        errCount += 1;
        setQueue((prev) =>
          prev.map((row, j) =>
            j === idx
              ? { ...row, status: "error", error: getErrorMessage(error) }
              : row,
          ),
        );
      }
    }
    await onReloadCase();
    if (okCount > 0 && errCount === 0) {
      toast.success(`${okCount} archivo(s) subidos correctamente`);
    } else if (okCount > 0) {
      toast.info(`${okCount} subido(s), ${errCount} con error`);
    } else {
      toast.error(`No se pudieron subir los ${errCount} archivo(s)`);
    }
  };

  const handleSaveNote = async () => {
    if (!noteText.trim()) return;
    setSubmittingModal(true);
    try {
      await onAddNote({
        text: noteText.trim(),
        event_ts: fromLocalInput(noteTs),
      });
      setNoteText("");
      setNoteTs("");
      setNoteOpen(false);
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleSaveTracks = async () => {
    const keys = trackKeysText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!keys.length) return;
    setSubmittingModal(true);
    try {
      await onAddTracks(keys);
      setTrackKeysText("");
      setTrackOpen(false);
    } finally {
      setSubmittingModal(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div className="flex flex-col gap-4">
        {!closed && canMutate ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-foreground/80 p-5 text-center text-xs">
            <p className="text-primary">
              Sube archivos o carpetas completas (video, audio, imágenes, PDF, Word, texto). Se calcula SHA-256 y se dispara YOLO sobre videos.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconUpload size={14} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Elegir archivos
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconFolderUp size={14} />}
                onClick={() => dirInputRef.current?.click()}
              >
                Elegir carpeta
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                void handleUploadFiles(e.target.files, false);
                e.target.value = "";
              }}
            />
            <input
              ref={dirInputRef}
              type="file"
              multiple
              hidden
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              onChange={(e) => {
                void handleUploadFiles(e.target.files, true);
                e.target.value = "";
              }}
            />

            {queue.length > 0 && (
              <div className="mt-2 w-full space-y-1 text-left">
                {queue.map((row, idx) => (
                  <div
                    key={`${row.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded border border-border/60 bg-background/60 px-2.5 py-1 text-[11px]"
                  >
                    <span className="truncate text-primary">{row.name}</span>
                    <span className="font-mono text-secondary">
                      {fmtBytes(row.size)} · {row.error ?? row.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-foreground p-3 text-xs text-secondary">
            {closed
              ? `El caso está ${detail.status}: no admite nuevos elementos.`
              : "Modo solo lectura."}
          </div>
        )}

        <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {KIND_FILTERS.map((f) => (
                <button
                  key={f.id || "all"}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    kindFilter === f.id
                      ? "bg-contrast text-contrast-100"
                      : "border border-border bg-background text-secondary hover:text-primary"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {!closed && canMutate && (
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<IconNotes size={14} />}
                  onClick={() => setNoteOpen(true)}
                >
                  + Nota
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<IconRadar size={14} />}
                  onClick={() => setTrackOpen(true)}
                >
                  + Track
                </Button>
              </div>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-secondary">
              Sin elementos en esta categoría.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {groupedByFolder.map(([folder, items]) => (
                <div key={folder || "root"} className="flex flex-col gap-2">
                  {folder && (
                    <div className="text-xs font-semibold text-secondary">
                      Carpeta: {folder}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => {
                      const active = selectedItem?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectItem(item.id)}
                          className={`flex flex-col gap-1.5 rounded-lg border p-2.5 text-left transition ${
                            active
                              ? "border-sky-500 bg-sky-500/10"
                              : "border-border/80 bg-background/50 hover:border-sky-500/50"
                          }`}
                        >
                          {item.meta?.has_thumb ? (
                            <img
                              src={buildCaseItemFileUrl(detail.id, item.id, "thumb")}
                              alt=""
                              loading="lazy"
                              className="h-24 w-full rounded object-cover"
                            />
                          ) : (
                            <div className="flex h-12 items-center justify-center rounded border border-border/50 bg-foreground text-xs font-semibold uppercase text-secondary">
                              {item.kind_name ?? item.kind}
                            </div>
                          )}
                          <div className="truncate text-xs font-semibold text-primary">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-secondary">
                            {item.kind_name ?? item.kind} · {fmtBytes(item.size)}
                            {item.meta?.duration_s
                              ? ` · ${fmtDur(item.meta.duration_s)}`
                              : ""}
                          </div>
                          {item.analysis && (
                            <AnalysisSummaryBadge analysis={item.analysis} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        {selectedItem ? (
          <CaseItemViewer
            key={selectedItem.id}
            caseId={detail.id}
            item={selectedItem}
            closed={closed}
            canMutate={canMutate}
            onSaveAnnotation={onSaveAnnotation}
            onRemoveItem={async (payload) => {
              await onRemoveItem(payload);
              onSelectItem(null);
            }}
            onReloadCase={onReloadCase}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-foreground p-8 text-center text-xs text-secondary">
            Selecciona un elemento para ver sus metadatos, SHA-256 y videoanalítica.
          </div>
        )}
      </div>

      <Modal
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        size="md"
        title="Nueva nota del caso"
      >
        <div className="flex flex-col gap-3 text-xs">
          <textarea
            rows={6}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Observaciones, declaraciones, hallazgos…"
            className="rounded-lg border border-border bg-background p-2.5 text-primary"
          />
          <label className="flex flex-col gap-1 text-secondary">
            Hora del hecho (opcional)
            <input
              type="datetime-local"
              value={noteTs}
              onChange={(e) => setNoteTs(e.target.value)}
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setNoteOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!noteText.trim()}
              isLoading={submittingModal}
              onClick={() => void handleSaveNote()}
            >
              Guardar nota
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={trackOpen}
        onClose={() => setTrackOpen(false)}
        size="md"
        title="Agregar tracks de radar"
        subtitle="Se guarda una instantánea JSON con SHA-256, se protege contra retención y se adjuntan videos NVR."
      >
        <div className="flex flex-col gap-3 text-xs">
          <label className="flex flex-col gap-1 text-secondary">
            Claves de track (centro-id separadas por coma o salto de línea)
            <textarea
              rows={4}
              value={trackKeysText}
              onChange={(e) => setTrackKeysText(e.target.value)}
              placeholder="10-123456"
              className="rounded-lg border border-border bg-background p-2.5 font-mono text-primary"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTrackOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!trackKeysText.trim()}
              isLoading={submittingModal}
              onClick={() => void handleSaveTracks()}
            >
              Agregar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
