import { useMemo, useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { fmtNum } from "@/utils/format";
import type { Site360SiteItem } from "../types/siteIntel.types";

interface SiteGridProps {
  sites: Site360SiteItem[];
  onSelect: (siteId: number) => void;
}

/** Initial searchable site cards grid when `/360` is opened without `?site=`. */
export function SiteGrid({ sites, onSelect }: SiteGridProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.id).includes(q) ||
        (s.empresa ?? "").toLowerCase().includes(q) ||
        s.models.some((m) => m.toLowerCase().includes(q)),
    );
  }, [query, sites]);

  return (
    <section
      aria-label="Selección de centro para análisis 360"
      className="flex flex-col gap-4 rounded-xl border border-border bg-foreground p-5 shadow-xs"
    >
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-xl font-bold text-primary">Centro 360</h1>
          <p className="text-xs text-secondary">
            Selecciona un centro para ver pulso operativo, tendencias, cinemática, mapa 3D y comparativa de sensores.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <IconSearch
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar centros por nombre, modelo o ID…"
            className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-primary placeholder:text-secondary focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {!filtered.length ? (
        <p className="py-6 text-center text-xs text-secondary">
          No hay centros que coincidan con «{query}».
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((site) => (
            <button
              key={site.id}
              type="button"
              onClick={() => onSelect(site.id)}
              className="flex flex-col gap-2 rounded-xl border border-border/80 bg-background/60 p-4 text-left transition hover:border-accent"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-primary">
                    {site.name}
                  </div>
                  <div className="text-[11px] text-secondary">
                    #{site.id}
                    {site.empresa ? ` · ${site.empresa}` : ""}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    site.live
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-border bg-foreground text-secondary"
                  }`}
                >
                  {site.live ? "En vivo" : "Sin pulso"}
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {site.models.map((m) => (
                  <span
                    key={m}
                    className="rounded border border-border/70 bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary"
                  >
                    {m}
                  </span>
                ))}
              </div>

              <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-2 text-xs text-secondary">
                <span>
                  24h: <strong className="text-primary">{fmtNum(site.last24)}</strong>
                </span>
                <span>
                  Total: <strong className="text-primary">{fmtNum(site.total)}</strong>
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
