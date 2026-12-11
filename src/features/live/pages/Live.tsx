import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Marker, Popup, type MapRef } from "react-map-gl";
import { useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { IconAdjustments, IconX } from "@tabler/icons-react";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  resolveMapInstance,
  type GeoJsonZoneInput,
} from "@/components/baseMap";
import { Alert, BentoTile, Button, Input } from "@/components/ui";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import {
  SiteInlineName,
  SiteProvenanceModal,
  useRenameSite,
} from "@/features/sites";
import { cn } from "@/libs/clsx";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { AlertCard } from "../components/AlertCard";
import { AlertRuleModal } from "../components/AlertRuleModal";
import { AlertsTab } from "../components/AlertsTab";
import { LiveActivityChart } from "../components/LiveActivityChart";
import {
  LiveOverviewPlaybackReadout,
  LivePollCountdown,
  LiveRelativeAgo,
} from "../components/LiveClockText";
import { LiveSitePanel } from "../components/LiveSitePanel";
import { LiveTracksLayer3D } from "../components/LiveTracksLayer3D";
import {
  useAlertEvents,
  useLiveOverview,
  useLiveTracks,
  useLiveZones,
  useNowEpoch,
} from "../hooks/useLive";
import {
  ALERT_SEVERITY_META,
  LIVE_STATUS_META,
  beepAlert,
  createPlaybackClockChannel,
} from "../libs/liveHelpers";
import { LIVE_OVERVIEW_KEY } from "../services/live.service";
import type {
  AlertEvent,
  LiveLayerVisibility,
  LiveOverviewSite,
  LiveSiteStatus,
  LiveTracksBBox,
  LiveTrailItem,
} from "../types/live.types";

const LAYERS_STORAGE_KEY = "wa.live.layers";
const POLL_INTERVAL_S = 15;
const ZONES_MIN_ZOOM = 10;
const TRACKS_MIN_ZOOM = 11;

type SiteFilterKey = "activos" | LiveSiteStatus | "todos";

const SITE_FILTERS: ReadonlyArray<[SiteFilterKey, string]> = [
  ["activos", "Con datos"],
  ["en_vivo", "En operación"],
  ["retrasado", "Retrasado"],
  ["detenido", "Detenido"],
  ["todos", "Todos"],
];

const DEFAULT_LAYERS: LiveLayerVisibility = {
  zones: true,
  tracks: true,
  alerts: true,
  labels: true,
  sound: false,
};

function readStoredLayers(): LiveLayerVisibility {
  try {
    const raw = localStorage.getItem(LAYERS_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYERS;
    return {
      ...DEFAULT_LAYERS,
      ...(JSON.parse(raw) as Partial<LiveLayerVisibility>),
    };
  } catch {
    return DEFAULT_LAYERS;
  }
}

function writeStoredLayers(next: LiveLayerVisibility): void {
  try {
    localStorage.setItem(LAYERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

interface TopBarProps {
  title?: string;
  topTitle?: string;
  children?: ReactNode;
}

function TopBar({
  title = "Radares y sitios",
  topTitle = "Centro de monitoreo en vivo",
  children,
}: TopBarProps) {
  return (
    <div className="relative flex flex-wrap items-center justify-between gap-2 w-full bg-linear-to-l from-foreground to-background  min-h-13">
      <div className="flex flex-col shrink-0 px-5 py-1.5">
        <h2 className="text-brand-200 font-normal text-xs sm:text-sm text-left tracking-[0.21rem] text-nowrap">
          {topTitle}
        </h2>
        <h1 className="text-primary leading-5 font-medium text-lg sm:text-xl text-left tracking-[0.2rem] text-nowrap">
          {title}
        </h1>
      </div>
      <div className="flex-1 self-stretch relative flex flex-wrap items-center justify-between gap-2 px-2">
        {children}
      </div>
    </div>
  );
}


export function LivePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { canMutate } = usePermissions();
  const renameMutation = useRenameSite();

  const initialSite = useMemo(() => {
    const raw = searchParams.get("site");
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [searchParams]);

  const initialTab =
    searchParams.get("tab") === "alertas" ? "alertas" : "radares";

  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(
    initialSite,
  );
  const [tab, setTab] = useState<"radares" | "alertas">(initialTab);
  const [siteFilter, setSiteFilter] = useState<SiteFilterKey>("activos");
  const [queryText, setQueryText] = useState("");
  const [alertFilter, setAlertFilter] = useState<"nueva" | "todas">("nueva");
  const [layers, setLayers] = useState<LiveLayerVisibility>(readStoredLayers);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [popupEvent, setPopupEvent] = useState<AlertEvent | null>(null);
  const clockChannel = useMemo(() => createPlaybackClockChannel(), []);
  const [view, setView] = useState<{ zoom: number; bbox: LiveTracksBBox | null }>({
    zoom: 6,
    bbox: null,
  });

  const mapRef = useRef<MapRef | null>(null);
  const [mapRefState, setMapRefState] = useState<MapRef | null>(null);
  const fittedBoundsRef = useRef(false);
  const detailSectionRef = useRef<HTMLElement | null>(null);
  const seenAlertIdsRef = useRef<Set<string> | null>(null);
  const soundEnabledRef = useRef(layers.sound);

  useEffect(() => {
    soundEnabledRef.current = layers.sound;
  }, [layers.sound]);

  const now = useNowEpoch(15_000);
  const overviewQuery = useLiveOverview();
  const zonesQuery = useLiveZones();
  const alertsQuery = useAlertEvents({ hoursBack: 6, limit: 400 });

  const tracksEnabled =
    layers.tracks && view.zoom >= TRACKS_MIN_ZOOM && view.bbox !== null;
  const liveTracksQuery = useLiveTracks(view.bbox, tracksEnabled, 5);

  // Sync ?tab=alertas and ?site=... when route query parameters change
  const searchString = searchParams.toString();
  const [lastSyncedSearch, setLastSyncedSearch] = useState(searchString);
  if (searchString !== lastSyncedSearch) {
    const prev = new URLSearchParams(lastSyncedSearch);
    setLastSyncedSearch(searchString);
    const nextTab = searchParams.get("tab");
    const nextSite = searchParams.get("site");
    if (nextTab !== prev.get("tab")) {
      setTab(nextTab === "alertas" ? "alertas" : "radares");
    }
    if (nextSite !== prev.get("site")) {
      const parsed = nextSite ? Number(nextSite) : NaN;
      setSelectedSiteId(
        Number.isFinite(parsed) && parsed > 0 ? parsed : null,
      );
    }
  }

  useEffect(() => {
    const events = alertsQuery.data?.events;
    if (!events) {
      return;
    }
    const nextIds = new Set(events.map((ev) => ev.id));
    if (seenAlertIdsRef.current !== null) {
      const fresh = events.filter(
        (ev) => !seenAlertIdsRef.current!.has(ev.id) && ev.status === "nueva",
      );
      for (const ev of fresh.slice(0, 3)) {
        const msg = `${ev.rule_name} · ${ev.site_name}${ev.clase ? ` · ${ev.clase}` : ""}`;
        if (ev.severity === "alta" || ev.severity === "critica") {
          toast.error(msg);
        } else {
          toast.info(msg);
        }
      }
      const loud =
        fresh.find((ev) => ev.severity === "alta" || ev.severity === "critica") ??
        fresh[0];
      if (loud && soundEnabledRef.current) {
        beepAlert(loud.severity);
      }
    }
    seenAlertIdsRef.current = nextIds;
  }, [alertsQuery.data?.events, toast]);

  const updateLayer = useCallback(
    <K extends keyof LiveLayerVisibility>(
      key: K,
      value: LiveLayerVisibility[K],
    ) => {
      setLayers((prev) => {
        const next = { ...prev, [key]: value };
        writeStoredLayers(next);
        return next;
      });
    },
    [],
  );

  const syncViewportFromMap = useCallback(() => {
    const map = resolveMapInstance(mapRef.current);
    if (!map) {
      return;
    }
    const b = map.getBounds();
    const zoom = map.getZoom();
    if (!b) {
      setView({ zoom, bbox: null });
      return;
    }
    const south = b.getSouth();
    const west = b.getWest();
    const north = b.getNorth();
    const east = b.getEast();
    const latPad = (north - south) * 0.25;
    const lonPad = (east - west) * 0.25;

    setView({
      zoom,
      bbox: {
        south: Number((south - latPad).toFixed(4)),
        west: Number((west - lonPad).toFixed(4)),
        north: Number((north + latPad).toFixed(4)),
        east: Number((east + lonPad).toFixed(4)),
      },
    });
  }, []);

  const handleMapRef = useCallback(
    (ref: MapRef | null) => {
      mapRef.current = ref;
      setMapRefState(ref);
      if (ref) {
        syncViewportFromMap();
      }
    },
    [syncViewportFromMap],
  );

  // Watch Mapbox moveend/zoomend events cleanly after async BaseMap.onMapRef
  useEffect(() => {
    const map = resolveMapInstance(mapRefState);
    if (!map) {
      return;
    }
    const handleMove = () => syncViewportFromMap();
    map.on("moveend", handleMove);
    map.on("zoomend", handleMove);
    return () => {
      map.off("moveend", handleMove);
      map.off("zoomend", handleMove);
    };
  }, [mapRefState, syncViewportFromMap]);

  const overview = overviewQuery.data;
  const sites = useMemo(() => overview?.sites ?? [], [overview?.sites]);

  // Initial fitBounds once both map instance and active sites load
  useEffect(() => {
    if (fittedBoundsRef.current || sites.length === 0) {
      return;
    }
    const mappedWithData = sites.filter(
      (s) => s.lat != null && s.lon != null && s.status !== "sin_datos",
    );
    const map = resolveMapInstance(mapRefState);
    if (!map || mappedWithData.length === 0) {
      return;
    }
    fittedBoundsRef.current = true;
    const lons = mappedWithData.map((s) => s.lon!);
    const lats = mappedWithData.map((s) => s.lat!);
    map.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: 48, maxZoom: 11, duration: 700 },
    );
  }, [mapRefState, sites]);

  const shownSites = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    return sites
      .filter((s) =>
        siteFilter === "todos"
          ? true
          : siteFilter === "activos"
            ? s.status !== "sin_datos"
            : s.status === siteFilter,
      )
      .filter((s) => {
        if (!needle) return true;
        return `${s.id} ${s.name} ${s.empresa ?? ""} ${s.models.join(" ")} ${s.artefactos.join(" ")}`
          .toLowerCase()
          .includes(needle);
      })
      .sort(
        (a, b) =>
          b.tracks_10m - a.tracks_10m || (b.last ?? 0) - (a.last ?? 0),
      );
  }, [queryText, siteFilter, sites]);

  const mappedSites = useMemo(
    () => shownSites.filter((s) => s.lat != null && s.lon != null),
    [shownSites],
  );
  const maxSiteTracks10m = useMemo(
    () => Math.max(1, ...sites.map((s) => s.tracks_10m || 0)),
    [sites],
  );

  const extrusionZones = useMemo<GeoJsonZoneInput[]>(
    () =>
      (zonesQuery.data?.zones ?? []).map((z) => ({
        id: z.id,
        name: z.name,
        color: z.category === "MODULO" ? "#ef4444" : "#22d3ee",
        height: z.category === "MODULO" ? 90 : 45,
        geometry: z.geometry,
      })),
    [zonesQuery.data?.zones],
  );

  const events = useMemo(
    () => alertsQuery.data?.events ?? [],
    [alertsQuery.data?.events],
  );
  const newEvents = useMemo(
    () => events.filter((ev) => ev.status === "nueva"),
    [events],
  );
  const alertsBySite = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const ev of newEvents) {
      counts[ev.site_id] = (counts[ev.site_id] ?? 0) + 1;
    }
    return counts;
  }, [newEvents]);

  const recentHourMapAlerts = useMemo(
    () =>
      newEvents.filter(
        (ev) => ev.lat != null && ev.lon != null && now - ev.t < 3600,
      ),
    [newEvents, now],
  );
  const hotTrackKeys = useMemo(
    () => new Set(newEvents.map((ev) => ev.track_key)),
    [newEvents],
  );
  const feedEvents = alertFilter === "nueva" ? newEvents : events;

  const selectSite = useCallback(
    (site: LiveOverviewSite | null) => {
      setSelectedSiteId(site?.id ?? null);
      const next = new URLSearchParams(searchParams);
      if (site) {
        next.set("site", String(site.id));
      } else {
        next.delete("site");
      }
      setSearchParams(next, { replace: true });

      if (site && site.lat != null && site.lon != null) {
        const map = resolveMapInstance(mapRef.current);
        map?.flyTo({
          center: [site.lon, site.lat],
          zoom: Math.max(map.getZoom(), 13),
          duration: 800,
        });
      }
      if (site) {
        window.setTimeout(() => {
          detailSectionRef.current?.scrollIntoView?.({
            behavior: "smooth",
            block: "start",
          });
        }, 200);
      }
    },
    [searchParams, setSearchParams],
  );

  const locateAlertOnMap = useCallback(
    (event: AlertEvent) => {
      if (event.lat == null || event.lon == null) {
        return;
      }
      const map = resolveMapInstance(mapRef.current);
      map?.flyTo({
        center: [event.lon, event.lat],
        zoom: Math.max(map.getZoom(), 16),
        duration: 800,
      });
      setPopupEvent(event);
      if (!layers.tracks) {
        updateLayer("tracks", true);
      }
    },
    [layers.tracks, updateLayer],
  );

  const handleRenameSite = useCallback(
    async (siteId: number, name: string) => {
      if (!canMutate) {
        return null;
      }
      try {
        const res = await renameMutation.mutateAsync({ siteId, name });
        toast.success(
          name
            ? `Centro renombrado a «${res.name}»`
            : "Se restauró el nombre de origen",
        );
        await queryClient.invalidateQueries({ queryKey: LIVE_OVERVIEW_KEY });
        return res;
      } catch (err) {
        toast.error(getErrorMessage(err, "No se pudo renombrar el sitio"));
        throw err;
      }
    },
    [canMutate, queryClient, renameMutation, toast],
  );

  const handleSelectLiveTrack = useCallback(
    (tr: LiveTrailItem) => {
      navigate(`/revision?track=${encodeURIComponent(tr.track_key)}`);
    },
    [navigate],
  );

  if (overviewQuery.isError && !overview) {
    return (
      <div className="p-4">
        <AnalyzerSessionBridge />
        <Alert variant="error">
          {getErrorMessage(
            overviewQuery.error,
            "No se pudo enlazar el centro de monitoreo en vivo.",
          )}
        </Alert>
      </div>
    );
  }

  const byStatus = overview?.by_status ?? {};
  const totals = overview?.totals ?? {
    tracks_10m: 0,
    tracks_60m: 0,
    positions_10m: 0,
    relevant_10m: 0,
  };
  const sync = overview?.sync;
  const syncOk =
    Boolean(sync?.enabled) &&
    !sync?.last_error &&
    Boolean(sync?.last_ok) &&
    now - Number(sync?.last_ok ?? 0) < 300;
  const engine = alertsQuery.data?.engine;
  const summary = alertsQuery.data?.summary;
  const withDataCount = sites.filter((s) => s.status !== "sin_datos").length;
  const selectedSite = sites.find((s) => s.id === selectedSiteId) ?? null;
  const fetchedAt = overviewQuery.dataUpdatedAt
    ? overviewQuery.dataUpdatedAt / 1000
    : (overview?.now ?? now);
  const zonesVisible =
    layers.zones && view.zoom >= ZONES_MIN_ZOOM && extrusionZones.length > 0;
  const topClass = overview?.classes?.[0];
  const maxGlobalClass = Math.max(1, topClass?.n ?? 1);

  return (
    <div className="relative flex w-full flex-col gap-3 p-3">
      <AnalyzerSessionBridge />
      <TopBar>

        <div className="flex flex-wrap justify-end w-full items-center gap-3 px-3 py-1 text-[11px] text-secondary">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-semibold",
              syncOk
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : sync?.enabled
                  ? "border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
            )}
          >
            {syncOk
              ? "REPLICACIÓN OK"
              : sync?.enabled
                ? "REPLICACIÓN CON PROBLEMAS"
                : "REPLICACIÓN INACTIVA"}
          </span>

          <span>
            retraso {fmtNum(sync?.lag_s, 1)} s · último ciclo hace{" "}
            <LiveRelativeAgo epoch={sync?.last_ok} />
          </span>
          <span>
            motor {engine?.running ? "activo" : "detenido"} ·{" "}
            {fmtNum(engine?.rules_active ?? 0)} reglas
          </span>
          <span className="font-mono text-primary">
            <LivePollCountdown
              fetchedAt={fetchedAt}
              intervalS={POLL_INTERVAL_S}
              suffix={` · ${fmtNum(overview?.ms ?? 0, 0)} ms`}
            />
          </span>
        </div>
      </TopBar>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:col-span-7">
          {[
            {
              label: "Radares en vivo",
              value: `${fmtNum(byStatus.en_vivo ?? 0)} / ${fmtNum(withDataCount)}`,
              sub: `${fmtNum(sites.length)} centros registrados`,
              accent: "#10b981",
              spotlight: false,
            },
            {
              label: "Tracks · 10 min",
              value: fmtNum(totals.tracks_10m),
              sub: `${fmtNum(totals.relevant_10m)} embarcaciones / personas`,
              spotlight: false,
            },
            {
              label: "Posiciones · 10 min",
              value: fmtNum(totals.positions_10m),
              sub: `${fmtNum(totals.positions_10m / 10, 0)} por minuto`,
              spotlight: false,
            },
            {
              label: "Alertas · 24 h",
              value: fmtNum(summary?.last_24h ?? 0),
              sub: `${fmtNum(summary?.new ?? 0)} sin revisar`,
              accent: (summary?.new ?? 0) > 0 ? "#ef4444" : undefined,
              spotlight: (summary?.new ?? 0) > 0,
            },
            {
              label: "Clase dominante · 1 h",
              value: topClass?.label ?? "—",
              sub: topClass ? `${fmtNum(topClass.n)} tracks` : "Sin actividad",
              spotlight: false,
            },
          ].map((kpi) => (
            <BentoTile
              key={kpi.label}
              aria-label={kpi.label}
              density="compact"
              variant={kpi.spotlight ? "spotlight" : "default"}
            >
              <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">
                {kpi.label}
              </p>
              <p
                className="mt-1 truncate text-xl font-bold text-primary sm:text-2xl"
                style={kpi.accent ? { color: kpi.accent } : undefined}
              >
                {kpi.value}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-secondary">
                {kpi.sub}
              </p>
            </BentoTile>
          ))}
        </div>

        <BentoTile
          variant="subtle"
          density="compact"
          aria-label="Filtros por estado y alertas"
          className="justify-center xl:col-span-5"
        >
          <ul className="flex flex-wrap items-center justify-start gap-1.5 xl:justify-end">
            {(Object.entries(LIVE_STATUS_META) as Array<
              [LiveSiteStatus, (typeof LIVE_STATUS_META)[LiveSiteStatus]]
            >).map(([statusKey, meta]) => {
              const active = siteFilter === statusKey;
              return (
                <li key={statusKey}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setTab("radares");
                      setSiteFilter(active ? "activos" : statusKey);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition bg-linear-to-br",
                      meta.chipClass,
                      active
                        ? "ring-2 ring-brand-200/80"
                        : "opacity-85 hover:opacity-100",
                    )}
                  >
                    <span>{meta.shortLabel}</span>
                    <span className="font-bold text-primary">
                      {fmtNum(byStatus[statusKey] ?? 0)}
                    </span>
                  </button>
                </li>
              );
            })}

            <li>
              <button
                type="button"
                aria-pressed={tab === "alertas"}
                onClick={() => setTab("alertas")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition bg-linear-to-br from-purple-500/15 border-purple-500/40 text-purple-700 dark:text-purple-200",
                  tab === "alertas" ? "ring-2 ring-purple-400/80" : "",
                )}
              >
                <span>Alertas nuevas</span>
                <span className="font-bold text-primary">
                  {fmtNum(summary?.new ?? 0)}
                </span>
              </button>
            </li>
          </ul>
        </BentoTile>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <article
          aria-label="Mapa 3D en vivo"
          className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-foreground shadow-sm lg:col-span-8"
        >
          <div className="relative h-152 w-full">
            <BaseMap
              enable3DTerrain
              onMapRef={handleMapRef}
              initialCenter={{ longitude: -73.5, latitude: -44.0 }}
              initialZoom={6}
            >
              {zonesVisible && (
                <GeoJsonExtrusionLayer
                  zones={extrusionZones}
                  sourceId="live-global-zones"
                  layerId="live-global-zones-fill"
                  extrude
                  opacity={0.22}
                />
              )}

              {tracksEnabled && liveTracksQuery.data && (
                <LiveTracksLayer3D
                  trails={liveTracksQuery.data.trails}
                  latest={liveTracksQuery.data.latest}
                  minDelay={
                    (liveTracksQuery.data.sync?.interval_s ||
                      sync?.interval_s ||
                      30) + 2
                  }
                  hotTrackKeys={hotTrackKeys}
                  sourcePrefix="live-overview-playback"
                  onSelectTrack={handleSelectLiveTrack}
                  onClock={clockChannel.set}
                />
              )}

              {mappedSites.map((site) => {
                const st = LIVE_STATUS_META[site.status];
                const size = Math.round(
                  18 +
                  16 *
                  Math.sqrt(
                    (site.tracks_10m || 0) / Math.max(1, maxSiteTracks10m),
                  ),
                );
                const alertCount = alertsBySite[site.id] ?? 0;
                const showLabel =
                  layers.labels &&
                  (view.zoom >= 8 || site.id === selectedSiteId);
                return (
                  <Marker
                    key={site.id}
                    longitude={site.lon!}
                    latitude={site.lat!}
                    anchor="center"
                  >
                    <div className="relative flex items-center">
                      <button
                        type="button"
                        aria-label={`Seleccionar radar ${site.name}`}
                        onClick={() => selectSite(site)}
                        style={{
                          width: `${size}px`,
                          height: `${size}px`,
                          borderColor: st.color,
                          backgroundColor: "rgba(15, 23, 42, 0.88)",
                        }}
                        className={cn(
                          "relative flex items-center justify-center rounded-full border-2 text-[10px] font-bold text-white shadow-md transition-transform hover:scale-110",
                          site.id === selectedSiteId && "ring-2 ring-white",
                        )}
                      >
                        {site.tracks_10m || ""}
                        {alertCount > 0 && (
                          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] text-white">
                            {alertCount}
                          </span>
                        )}
                      </button>

                      {showLabel && (
                        <span className="ml-1.5 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-primary shadow-xs pointer-events-none whitespace-nowrap">
                          {site.name}
                        </span>
                      )}
                    </div>
                  </Marker>
                );
              })}

              {layers.alerts &&
                recentHourMapAlerts.map((ev) => (
                  <Marker
                    key={ev.id}
                    longitude={ev.lon!}
                    latitude={ev.lat!}
                    anchor="center"
                  >
                    <button
                      type="button"
                      aria-label={`Alerta ${ev.rule_name}`}
                      onClick={() => setPopupEvent(ev)}
                      className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-lg"
                      style={{
                        backgroundColor:
                          ALERT_SEVERITY_META[ev.severity]?.color ?? "#ef4444",
                      }}
                    >
                      !
                    </button>
                  </Marker>
                ))}

              {popupEvent &&
                popupEvent.lat != null &&
                popupEvent.lon != null && (
                  <Popup
                    longitude={popupEvent.lon}
                    latitude={popupEvent.lat}
                    closeOnClick={false}
                    onClose={() => setPopupEvent(null)}
                    maxWidth="340px"
                  >
                    <div className="min-w-[260px]">
                      <AlertCard
                        event={popupEvent}
                        canMutate={canMutate}
                        onLocate={locateAlertOnMap}
                      />
                    </div>
                  </Popup>
                )}
            </BaseMap>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border  px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-secondary select-none">
                <input
                  type="checkbox"
                  checked={layers.zones}
                  onChange={(e) => updateLayer("zones", e.target.checked)}
                  className="rounded border-border accent-brand-200"
                />
                Zonas 3D{view.zoom < ZONES_MIN_ZOOM ? " (al acercar)" : ""}
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-secondary select-none">
                <input
                  type="checkbox"
                  checked={layers.tracks}
                  onChange={(e) => updateLayer("tracks", e.target.checked)}
                  className="rounded border-border accent-brand-200"
                />
                Tracks en tiempo real
                {view.zoom < TRACKS_MIN_ZOOM ? " (al acercar)" : ""}
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-secondary select-none">
                <input
                  type="checkbox"
                  checked={layers.alerts}
                  onChange={(e) => updateLayer("alerts", e.target.checked)}
                  className="rounded border-border accent-brand-200"
                />
                Alertas
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-secondary select-none">
                <input
                  type="checkbox"
                  checked={layers.labels}
                  onChange={(e) => updateLayer("labels", e.target.checked)}
                  className="rounded border-border accent-brand-200"
                />
                Nombres
              </label>
            </div>

            <div className="text-[11px] text-secondary">
              {tracksEnabled ? (
                liveTracksQuery.data ? (
                  <LiveOverviewPlaybackReadout
                    channel={clockChannel}
                    trailsCount={liveTracksQuery.data.trails.length}
                  />
                ) : (
                  <span>Cargando tracks del recuadro visible…</span>
                )
              ) : view.zoom >= TRACKS_MIN_ZOOM ? (
                <span>Tracks en tiempo real desactivados</span>
              ) : (
                <span>
                  {fmtNum(mappedSites.length)} radares · acerque el mapa o clic
                  en un radar para ver zonas 3D y tracks en movimiento
                </span>
              )}
            </div>
          </div>
        </article>

        <article
          aria-label="Radares y alertas en vivo"
          className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-foreground p-3.5 shadow-sm lg:col-span-4"
        >
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <div
              role="group"
              aria-label="Pestañas del panel en vivo"
              className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs"
            >
              <button
                type="button"
                aria-pressed={tab === "radares"}
                onClick={() => setTab("radares")}
                className={cn(
                  "rounded-md px-3 py-1 font-medium transition",
                  tab === "radares"
                    ? "bg-contrast text-contrast-100"
                    : "text-secondary hover:text-primary",
                )}
              >
                Radares ({fmtNum(shownSites.length)})
              </button>
              <button
                type="button"
                aria-pressed={tab === "alertas"}
                onClick={() => setTab("alertas")}
                className={cn(
                  "rounded-md px-3 py-1 font-medium transition",
                  tab === "alertas"
                    ? "bg-contrast text-contrast-100"
                    : "text-secondary hover:text-primary",
                )}
              >
                Alertas
                {newEvents.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {fmtNum(newEvents.length)}
                  </span>
                )}
              </button>
            </div>

            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => setRulesOpen(true)}
              title="Configurar reglas de alerta"
            >
              <IconAdjustments size={14} />
              Reglas
            </Button>
          </div>

          {tab === "radares" ? (
            <div className="flex flex-1 flex-col gap-2.5 min-h-0">
              <div className="flex items-center gap-2">
                <Input
                  value={queryText}
                  onChange={(event) => setQueryText(event.target.value)}
                  placeholder="Buscar centro, empresa, radar…"
                  className="py-1.5 text-xs"
                />
                <select
                  aria-label="Filtrar radares por estado"
                  value={siteFilter}
                  onChange={(event) =>
                    setSiteFilter(event.target.value as SiteFilterKey)
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-primary"
                >
                  {SITE_FILTERS.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex max-h-130 flex-col gap-2 overflow-y-auto pr-1">
                {shownSites.map((site) => {
                  const st = LIVE_STATUS_META[site.status];
                  const siteAlertCount = alertsBySite[site.id] ?? 0;
                  const isSelected = site.id === selectedSiteId;
                  return (
                    <div
                      key={site.id}
                      className={cn(
                        "relative flex flex-col gap-2 border bg-background/50 p-3 transition-colors",
                        isSelected
                          ? "border-brand-200 bg-background"
                          : "border-border hover:border-primary/40",
                      )}

                    >
                      <div className="absolute -left-14 top-0  h-30 w-100 rounded-full blur-3xl opacity-10" style={{
                        backgroundColor: st.color
                      }}></div>
                      <div
                        className="pointer-events-none absolute left-0 top-0 h-full w-0.5"
                        style={{
                          backgroundImage: `linear-gradient(to bottom, transparent, ${st.color}, transparent)`,
                        }}
                      />
                      <div className="relative flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: st.color }}
                          />
                          <SiteInlineName
                            siteId={site.id}
                            name={site.name}
                            disabled={!canMutate}
                            isSaving={renameMutation.isPending}
                            onRename={handleRenameSite}
                          />
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {siteAlertCount > 0 && (
                            <span
                              className="rounded-full bg-red-600/20 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300"
                              title="Alertas nuevas"
                            >
                              {siteAlertCount} alertas
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-secondary">
                            #{site.id}
                          </span>
                        </div>
                      </div>

                      <div className="relative flex flex-wrap items-center gap-1.5 text-[11px] text-secondary">
                        {site.models.map((m) => (
                          <span
                            key={m}
                            className="rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-primary"
                          >
                            {m}
                          </span>
                        ))}
                        <span className="truncate">
                          {[site.empresa, site.artefactos.join(", ")]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>

                      <div className="relative flex flex-wrap items-center justify-between gap-2 text-xs text-secondary">
                        <span>
                          <strong className="text-primary">
                            {fmtNum(site.tracks_10m)}
                          </strong>{" "}
                          tracks/10m
                        </span>
                        <span>
                          <strong className="text-primary">
                            {fmtNum(site.relevant_10m)}
                          </strong>{" "}
                          rel.
                        </span>
                        <span>
                          <strong className="text-primary">
                            {fmtNum(site.tracks_24h)}
                          </strong>{" "}
                          24h
                        </span>
                        <span
                          className="font-mono text-[11px]"
                          style={{ color: st.color }}
                        >
                          {site.last ? (
                            <LiveRelativeAgo epoch={site.last} prefix="hace " intervalMs={5_000} />
                          ) : (
                            st.label
                          )}
                        </span>
                      </div>

                      <div className="relative flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant={isSelected ? "solid" : "outline"}
                          aria-label={`Inspeccionar ${site.name}`}
                          onClick={() => selectSite(site)}
                        >
                          Ver en vivo
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            navigate(`/360?site=${site.id}&mode=vivo`)
                          }
                        >
                          360 en vivo
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(`/360?site=${site.id}`)}
                        >
                          Análisis
                        </Button>
                        <SiteProvenanceModal
                          siteId={site.id}
                          siteName={site.name}
                        />
                      </div>
                    </div>
                  );
                })}

                {shownSites.length === 0 && (
                  <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-secondary">
                    Sin radares para este filtro.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <AlertsTab
              events={feedEvents}
              newCount={newEvents.length}
              engine={engine}
              filter={alertFilter}
              onFilterChange={setAlertFilter}
              soundEnabled={layers.sound}
              onToggleSound={(enabled) => updateLayer("sound", enabled)}
              onLocate={locateAlertOnMap}
              canMutate={canMutate}
            />
          )}
        </article>
      </div>

      {/* Fila 3 Bento: Actividad global + Clases última hora (7 + 5 cols) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <BentoTile
          aria-label="Actividad global por minuto"
          title="Actividad global por minuto · última hora"
          subtitle="Tendencia en vivo de posiciones y tracks"
          className="lg:col-span-7"
        >
          <LiveActivityChart
            series={overview?.series}
            positionsLabel="Posiciones/min (todos los radares)"
            height={210}
          />
        </BentoTile>

        <BentoTile
          aria-label="Clases detectadas en la última hora"
          title="Clases detectadas · última hora (todos los radares)"
          subtitle="Distribución clasificada en la última hora"
          className="lg:col-span-5"
        >
          <div className="flex flex-col gap-2.5">
            {(overview?.classes ?? []).map((cls) => (
              <div
                key={cls.clase}
                className="flex items-center gap-3 text-xs"
              >
                <span className="flex w-32 shrink-0 items-center gap-2 text-primary">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: cls.color }}
                  />
                  <span className="truncate">{cls.label}</span>
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(cls.n / maxGlobalClass) * 100}%`,
                      backgroundColor: cls.color,
                    }}
                  />
                </div>
                <span className="w-12 text-right font-mono font-semibold text-primary">
                  {fmtNum(cls.n)}
                </span>
              </div>
            ))}
            {(overview?.classes ?? []).length === 0 && (
              <p className="py-6 text-center text-xs text-secondary">
                Sin clases registradas en la última hora.
              </p>
            )}
          </div>
        </BentoTile>
      </div>

      {/* Selected Site Detail Bento Spotlight */}
      <BentoTile
        ref={detailSectionRef}
        variant="spotlight"
        aria-label="Detalle de actividad en vivo por radar"
      >
        {selectedSite ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="text-base font-semibold text-primary">
                  {selectedSite.name} · actividad en vivo
                </h3>
                <span className="text-xs text-secondary">
                  {selectedSite.models.join(" · ")} · centro #{selectedSite.id}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    navigate(`/360?site=${selectedSite.id}&mode=vivo`)
                  }
                >
                  Abrir en Centro 360
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Cerrar detalle de radar"
                  onClick={() => selectSite(null)}
                >
                  <IconX size={14} />
                </Button>
              </div>
            </div>

            <LiveSitePanel
              key={selectedSite.id}
              siteId={selectedSite.id}
              compact
              canMutate={canMutate}
            />
          </div>
        ) : (
          <div className="py-4 text-center text-xs text-secondary">
            Seleccione un radar en el mapa o en la lista para ver sus recorridos
            activos y su mapa de calor 3D en vivo.
          </div>
        )}
      </BentoTile>

      <AlertRuleModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        sites={sites.map((s) => ({ id: s.id, name: s.name }))}
      />
    </div>
  );
}

export default LivePage;
