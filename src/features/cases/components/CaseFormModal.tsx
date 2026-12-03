import { useMemo, useState } from "react";
import { Button, Modal } from "@/components/ui";
import { useSitesList } from "@/features/sites";
import { fromLocalInput, toLocalInput } from "../libs/caseFormat";
import type { CaseDetail, CaseInput } from "../types/cases.types";

const PRIORITIES = ["baja", "media", "alta", "critica"] as const;

interface CaseFormModalProps {
  open: boolean;
  initial?: CaseDetail | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (payload: CaseInput) => Promise<unknown>;
}

/** Modal to create a new forensic case or edit metadata/sites/window of an existing one. */
export function CaseFormModal({
  open,
  initial,
  busy = false,
  onClose,
  onSubmit,
}: CaseFormModalProps) {
  const sitesQuery = useSitesList();
  const [siteFilter, setSiteFilter] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [priority, setPriority] = useState<string>(initial?.priority ?? "media");
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(", "));
  const [siteIds, setSiteIds] = useState<number[]>(initial?.site_ids ?? []);
  const [sinceInput, setSinceInput] = useState(() =>
    toLocalInput(
      initial ? initial.since : Math.floor(Date.now() / 1000) - 6 * 3600,
    ),
  );
  const [untilInput, setUntilInput] = useState(() =>
    toLocalInput(initial ? initial.until : Math.floor(Date.now() / 1000)),
  );
  const [importRadar, setImportRadar] = useState(true);

  const visibleSites = useMemo(() => {
    const q = siteFilter.trim().toLowerCase();
    const list = sitesQuery.data ?? [];
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || String(s.id).includes(q),
    );
  }, [siteFilter, sitesQuery.data]);

  const toggleSite = (id: number) => {
    setSiteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    if (!title.trim()) return;
    await onSubmit({
      title: title.trim(),
      description,
      priority,
      site_ids: siteIds,
      since: fromLocalInput(sinceInput),
      until: fromLocalInput(untilInput),
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      import_radar: importRadar,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? `Editar ${initial.code}` : "Nuevo caso forense"}
      subtitle="Vincula centros, ventana temporal y preservación de trazas radar en DuckDB."
    >
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-secondary sm:col-span-2">
          Título *
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej.: Ingreso no autorizado módulo 3"
            className="h-9 rounded-lg border border-border bg-background px-3 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary sm:col-span-2">
          Descripción
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-lg border border-border bg-background p-2.5 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Prioridad
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Etiquetas (separadas por coma)
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Desde
          <input
            type="datetime-local"
            value={sinceInput}
            onChange={(e) => setSinceInput(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
          />
        </label>

        <label className="flex flex-col gap-1 text-secondary">
          Hasta
          <input
            type="datetime-local"
            value={untilInput}
            onChange={(e) => setUntilInput(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-2.5 text-primary"
          />
        </label>

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <div className="flex items-center justify-between text-secondary">
            <span>Centros involucrados ({siteIds.length})</span>
            <input
              type="text"
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              placeholder="Filtrar centros…"
              className="h-7 w-44 rounded border border-border bg-background px-2 text-[11px] text-primary"
            />
          </div>
          <div className="grid max-h-32 grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-border bg-background/60 p-2 sm:grid-cols-2">
            {visibleSites.map((site) => (
              <label
                key={site.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-primary hover:bg-foreground"
              >
                <input
                  type="checkbox"
                  checked={siteIds.includes(site.id)}
                  onChange={() => toggleSite(site.id)}
                />
                <span className="truncate">{site.name}</span>
                <span className="ml-auto font-mono text-[10px] text-secondary">
                  #{site.id}
                </span>
              </label>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-secondary sm:col-span-2">
          <input
            type="checkbox"
            checked={importRadar}
            onChange={(e) => setImportRadar(e.target.checked)}
          />
          Preservar el radar del período frente a políticas de retención
        </label>

        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={!title.trim()}
            isLoading={busy}
            onClick={() => void handleSave()}
          >
            Guardar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
