import { useWorkspaceDatasetDetail } from "../hooks/useWorkspace";
import type { GeoColumnsSelection, WorkspaceDatasetItem } from "../types/workspace.types";

export interface GeoColumnsSelectorProps {
  dataset: string;
  datasets: WorkspaceDatasetItem[];
  value: GeoColumnsSelection;
  onChange: (next: GeoColumnsSelection) => void;
  showTime?: boolean;
  showEntity?: boolean;
}

/** Semantic column override selector (`lat`, `lon`, `time`, `entity`) with automatic profile hints. */
export function GeoColumnsSelector({
  dataset,
  datasets,
  value,
  onChange,
  showTime = true,
  showEntity = true,
}: GeoColumnsSelectorProps) {
  const summary = datasets.find((d) => d.name === dataset);
  const detailQuery = useWorkspaceDatasetDetail(dataset || null);
  const columns =
    detailQuery.data?.columns ?? summary?.columns ?? [];
  const sug = detailQuery.data?.suggested ?? summary?.suggested ?? {};

  const fields: Array<{
    key: keyof GeoColumnsSelection;
    label: string;
    hint?: string | null;
    visible: boolean;
  }> = [
    { key: "lat", label: "Latitud", hint: sug.lat, visible: true },
    { key: "lon", label: "Longitud", hint: sug.lon, visible: true },
    { key: "time", label: "Tiempo", hint: sug.time, visible: showTime },
    { key: "entity", label: "Entidad / ID de track", hint: sug.entity, visible: showEntity },
  ];

  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {fields
        .filter((f) => f.visible)
        .map((f) => (
          <label key={f.key} className="block text-xs">
            <span className="mb-1 flex items-center justify-between text-secondary">
              <span>{f.label}</span>
              <span className="font-mono text-[10px] opacity-80">
                auto: {f.hint || "—"}
              </span>
            </span>
            <select
              aria-label={f.label}
              value={value[f.key] ?? ""}
              onChange={(e) =>
                onChange({ ...value, [f.key]: e.target.value || undefined })
              }
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary"
            >
              <option value="">(automático: {f.hint || "—"})</option>
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </label>
        ))}
    </div>
  );
}
