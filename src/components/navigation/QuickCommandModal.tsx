import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IconArrowRight,
  IconRadar2,
  IconRoute,
  IconSearch,
} from "@tabler/icons-react";
import { useNavigate } from "react-router";
import type { NavigationItem } from "@/config/ConfigServer";
import { Modal } from "@/components/ui";
import { SITES_QUERY_KEY, sitesService, type SiteSummary } from "@/features/sites";

const ROUTE_KEYWORDS: Record<string, string> = {
  "/": "inicio resumen estado replica api modelo siguientes pasos",
  "/live": "vivo radar mapa alertas tiempo real centro",
  "/panorama": "panorama centros comparativa movimientos",
  "/360": "ficha centro 360 resumen radar camaras",
  "/casos": "casos incidentes robo cultivo evidencia",
  "/revision": "revision tracks alertas confirmar falso positivo embarcacion persona",
  "/videoanalitica": "videoanalitica camaras vision clips deteciones",
  "/informes": "informes pdf reporte historial",
  "/verificacion-categorias": "verificacion categorias etiquetas entrenamiento boya embarcacion persona",
  "/modelo-ml": "modelo ml confiabilidad entrenar precision activar clasificador",
  "/integraciones": "api v1 classify integraciones nvr key token sandbox probar",
  "/sitios": "sitios centros capas radares camaras nvr",
  "/zonas": "zonas poligonos geografia balsa",
  "/repositorio": "repositorio mongo replica duckdb sincronizacion",
  "/workspace": "workspace sql consultas tablas duckdb",
  "/analisis-zonas": "analisis zonas entradas salidas permanencia",
  "/tracks": "tracks similitud trayectoria busqueda",
  "/relaciones": "relaciones correlaciones embarcaciones",
};

const TRACK_KEY_REGEX = /^\d+:\d+$/;

export interface QuickCommandModalProps {
  open: boolean;
  onClose: () => void;
  navigationItems: NavigationItem[];
}

/**
 * Paleta rápida (`Ctrl/⌘K` o `/`) para saltar a vistas, centros o un `track_key` en Revisión.
 */
export function QuickCommandModal({
  open,
  onClose,
  navigationItems,
}: QuickCommandModalProps) {
  if (!open) {
    return null;
  }

  return (
    <QuickCommandModalContent
      onClose={onClose}
      navigationItems={navigationItems}
    />
  );
}

function QuickCommandModalContent({
  onClose,
  navigationItems,
}: Omit<QuickCommandModalProps, "open">) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const sitesQuery = useQuery<SiteSummary[]>({
    queryKey: SITES_QUERY_KEY,
    queryFn: async ({ signal }) => {
      try {
        return await sitesService.list(signal);
      } catch {
        return [];
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const normalizedQuery = query.trim().toLowerCase();
  const trimmedQuery = query.trim();
  const isTrackKey = TRACK_KEY_REGEX.test(trimmedQuery);

  const uniqueRoutes = useMemo(() => {
    const seen = new Set<string>();
    return navigationItems.filter((item) => {
      if (seen.has(item.link)) return false;
      seen.add(item.link);
      return true;
    });
  }, [navigationItems]);

  const filteredRoutes = useMemo(() => {
    if (!normalizedQuery) return uniqueRoutes.slice(0, 8);
    return uniqueRoutes.filter((item) => {
      const keywords = ROUTE_KEYWORDS[item.link] ?? "";
      return `${item.name} ${item.category} ${item.link} ${keywords}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [normalizedQuery, uniqueRoutes]);

  const filteredSites = useMemo(() => {
    const sites = sitesQuery.data ?? [];
    if (!normalizedQuery) return sites.slice(0, 5);
    return sites
      .filter((site) =>
        `${site.name} ${site.empresa ?? ""} ${site.id}`
          .toLowerCase()
          .includes(normalizedQuery),
      )
      .slice(0, 6);
  }, [normalizedQuery, sitesQuery.data]);

  const goTo = (to: string) => {
    onClose();
    navigate(to);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (isTrackKey) {
      goTo(`/revision?track=${encodeURIComponent(trimmedQuery)}`);
      return;
    }
    if (filteredRoutes.length > 0) {
      goTo(filteredRoutes[0].link);
      return;
    }
    if (filteredSites.length > 0) {
      goTo(`/360?site=${filteredSites[0].id}`);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Ir rápido a una vista, centro o track"
      subtitle="Atajo global (Ctrl/⌘K). Pega un track_key (ej. 3:511103), busca un centro o abre cualquier pantalla."
      size="lg"
    >
      <div className="space-y-4">
        <div className="relative">
          <IconSearch
            size={17}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-secondary"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar vista, centro o pegar track_key (ej. 3:511103)..."
            aria-label="Buscar vista, centro o track_key"
            className="w-full rounded-lg border border-border bg-background py-2.5 pr-3 pl-9 text-sm text-primary outline-none focus:border-brand-100"
          />
        </div>

        {isTrackKey && (
          <div className="rounded-lg border border-brand-100/40 bg-brand-100/10 p-2.5">
            <button
              type="button"
              onClick={() =>
                goTo(`/revision?track=${encodeURIComponent(trimmedQuery)}`)
              }
              className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-primary hover:bg-background/60"
            >
              <span className="flex items-center gap-2">
                <IconRoute size={16} className="text-brand-100" />
                Abrir track {trimmedQuery} en Revisión
              </span>
              <IconArrowRight size={15} className="text-secondary" />
            </button>
          </div>
        )}

        <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
          {filteredRoutes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Pantallas del sistema ({filteredRoutes.length})
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {filteredRoutes.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.link}
                      type="button"
                      onClick={() => goTo(item.link)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-left transition-colors hover:border-brand-100/60 hover:bg-background"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon size={17} className="shrink-0 text-secondary" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-primary">
                            {item.name}
                          </span>
                          <span className="block truncate text-[11px] uppercase tracking-wide text-secondary">
                            {item.category}
                          </span>
                        </span>
                      </span>
                      <IconArrowRight
                        size={14}
                        className="shrink-0 text-secondary"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredSites.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Centros de cultivo ({filteredSites.length})
              </p>
              <div className="space-y-1.5">
                {filteredSites.map((site) => (
                  <div
                    key={site.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => goTo(`/360?site=${site.id}`)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-brand-100"
                    >
                      <IconRadar2
                        size={16}
                        className="shrink-0 text-secondary"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-primary">
                          {site.name}
                        </span>
                        <span className="block truncate text-[11px] text-secondary">
                          {site.empresa ?? "Centro"} · ID {site.id}
                          {typeof site.tracks_24h === "number"
                            ? ` · ${site.tracks_24h} tracks 24h`
                            : ""}
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => goTo(`/live?site=${site.id}`)}
                        className="rounded border border-border bg-foreground px-2 py-1 text-[11px] text-secondary hover:border-brand-100/60 hover:text-primary"
                      >
                        En vivo
                      </button>
                      <button
                        type="button"
                        onClick={() => goTo(`/sitios?site=${site.id}`)}
                        className="rounded border border-border bg-foreground px-2 py-1 text-[11px] text-secondary hover:border-brand-100/60 hover:text-primary"
                      >
                        Capas/Zonas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isTrackKey &&
            filteredRoutes.length === 0 &&
            filteredSites.length === 0 && (
              <p className="py-6 text-center text-sm text-secondary">
                Sin coincidencias para "{trimmedQuery}". Prueba con un nombre de
                centro, pantalla (API, Modelo, Casos) o un track_key (`sitio:id`).
              </p>
            )}
        </div>
      </div>
    </Modal>
  );
}
