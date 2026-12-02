import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layer, Marker, Source, type MapRef } from "react-map-gl";
import { useNavigate } from "react-router";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  HeatmapLayer,
  TrackPath3DLayer,
  resolveMapInstance,
  type GeoJsonZoneInput,
  type HeatmapPointInput,
  type TrackPathItem,
} from "@/components/baseMap";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDist, fmtDur, fmtNum } from "@/utils/format";
import {
  useAlertEvents,
  useLiveSiteDetail,
  useNowEpoch,
} from "../hooks/useLive";
import {
  ALERT_SEVERITY_META,
  LIVE_STATUS_META,
  formatRelativeAgo,
  formatShortAgo,
} from "../libs/liveHelpers";
import type { LivePlaybackClock } from "../types/live.types";
import { AlertCard } from "./AlertCard";
import { LiveActivityChart } from "./LiveActivityChart";
import { LiveTracksLayer3D } from "./LiveTracksLayer3D";

const SITE_WINDOWS = [5, 10, 30, 60] as const;

/** Props for `LiveSitePanel`. */
export interface LiveSitePanelProps {
  siteId: number;
  compact?: boolean;
  canMutate?: boolean;
}

function computeSiteFitBounds(
  zones: GeoJsonZoneInput[],
  trails: Array<{ pts: Array<[number, number]>; active?: boolean }>,
  heat: Array<[number, number, number]>,
): [[number, number], [number, number]] | null {
  const coords: Array<[number, number]> = [];

  for (const z of zones) {
    const rings =
      z.geometry.type === "Polygon"
        ? z.geometry.coordinates
        : z.geometry.coordinates.flat();
    for (const ring of rings) {
      for (const coord of ring) {
        if (Number.isFinite(coord[0]) && Number.isFinite(coord[1])) {
          coords.push([coord[0], coord[1]]);
        }
      }
    }
  }

  for (const tr of trails) {
    if (!tr.active && trails.some((t) => t.active)) continue;
    for (const pt of tr.pts) {
      if (Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
        coords.push([pt[1], pt[0]]);
      }
    }
  }

  if (coords.length < 2 && heat.length > 0) {
    const maxW = Math.max(1, ...heat.map((h) => h[2]));
    for (const [lat, lon, weight] of heat) {
      if (weight >= maxW * 0.03 && Number.isFinite(lat) && Number.isFinite(lon)) {
        coords.push([lon, lat]);
      }
    }
  }

  if (coords.length === 0) {
    return null;
  }

  const lons = coords.map((c) => c[0]).sort((a, b) => a - b);
  const lats = coords.map((c) => c[1]).sort((a, b) => a - b);
  const pickQ = (arr: number[], frac: number) =>
    arr[Math.min(arr.length - 1, Math.floor(arr.length * frac))];

  return [
    [pickQ(lons, 0.02), pickQ(lats, 0.02)],
    [pickQ(lons, 0.98), pickQ(lats, 0.98)],
  ];
}

/**
 * Per-site live inspection panel using Mapbox 3D (`BaseMap` + `GeoJsonExtrusionLayer` +
 * `HeatmapLayer` + `LiveTracksLayer3D`), Recharts activity series, site 24h alerts,
 * and closed-track feed linking directly into `/revision?track=...`.
 */
export function LiveSitePanel({
  siteId,
  compact = false,
  canMutate = true,
}: LiveSitePanelProps) {
  const navigate = useNavigate();
  const [windowMin, setWindowMin] = useState<number>(10);
  const [paused, setPaused] = useState(false);
  const [layers, setLayers] = useState({
    live: true,
    heat: true,
    trails: true,
    zones: true,
  });
  const [clock, setClock] = useState<LivePlaybackClock | null>(null);
  const [mapRefState, setMapRefState] = useState<MapRef | null>(null);
  const fittedSiteRef = useRef<number | null>(null);

  const now = useNowEpoch(1000);
  const siteQuery = useLiveSiteDetail(siteId, windowMin, paused);
  const siteAlertsQuery = useAlertEvents({
    hoursBack: 24,
    siteId,
    limit: 60,
    refetchMs: paused ? false : 15_000,
  });

  const detail = siteQuery.data;
  const siteAlerts = useMemo(
    () => siteAlertsQuery.data?.events ?? [],
    [siteAlertsQuery.data],
  );
  const hotTracks = useMemo(
    () =>
      new Set(
        siteAlerts
          .filter((ev) => ev.status === "nueva")
          .map((ev) => ev.track_key),
      ),
    [siteAlerts],
  );

  const extrusionZones = useMemo<GeoJsonZoneInput[]>(
    () =>
      (detail?.zones ?? []).map((z) => ({
        id: z.id,
        name: z.name,
        color: z.category === "MODULO" ? "#ef4444" : "#22d3ee",
        height: z.category === "MODULO" ? 90 : 45,
        geometry: z.geometry,
      })),
    [detail?.zones],
  );

  const heatPoints = useMemo<HeatmapPointInput[]>(
    () =>
      (detail?.heat ?? []).map(([lat, lon, weight]) => ({
        lat,
        lon,
        weight,
      })),
    [detail?.heat],
  );

  const staticTrails = useMemo<TrackPathItem[]>(
    () =>
      (detail?.trails ?? []).map((tr) => ({
        key: tr.track_key,
        label: tr.raw || tr.clase,
        color: tr.color,
        points: tr.pts.map(([lat, lon]) => ({ lat, lon })),
      })),
    [detail?.trails],
  );

  const staticHeads = useMemo<TrackPathItem[]>(
    () =>
      (detail?.trails ?? [])
        .filter((tr) => tr.active && tr.pts.length > 0)
        .map((tr) => {
          const last = tr.pts[tr.pts.length - 1];
          return {
            key: tr.track_key,
            label: tr.raw || tr.clase,
            color: tr.color,
            points: [{ lat: last[0], lon: last[1], bearing: tr.heading ?? 0 }],
          };
        }),
    [detail?.trails],
  );

  const bounds = useMemo(
    () =>
      computeSiteFitBounds(
        extrusionZones,
        detail?.trails ?? [],
        detail?.heat ?? [],
      ),
    [extrusionZones, detail?.trails, detail?.heat],
  );

  const handleMapRef = useCallback((ref: MapRef | null) => {
    setMapRefState(ref);
  }, []);

  useEffect(() => {
    const map = resolveMapInstance(mapRefState);
    if (!map || !bounds || fittedSiteRef.current === siteId) {
      return;
    }
    fittedSiteRef.current = siteId;
    map.fitBounds(bounds, { padding: 36, maxZoom: 16.5, duration: 700 });
  }, [bounds, mapRefState, siteId]);

  if (siteQuery.isError && !detail) {
    return (
      <Alert variant="error">
        {getErrorMessage(siteQuery.error, "Error cargando detalle del radar")}
      </Alert>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-6 text-center text-sm text-secondary">
        Conectando al radar #{siteId} en vivo…
      </div>
    );
  }

  const kpis = detail.kpis;
  const st = LIVE_STATUS_META[kpis?.status ?? "sin_datos"];
  const fetchedAt = siteQuery.dataUpdatedAt
    ? siteQuery.dataUpdatedAt / 1000
    : detail.now;
  const nextIn = Math.max(0, Math.round(10 - (now - fetchedAt)));
  const maxClass = Math.max(1, ...(detail.classes ?? []).map((c) => c.n));
  const activeCount = (detail.trails ?? []).filter((t) => t.active).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-foreground px-3 py-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border bg-linear-to-br px-2.5 py-0.5 font-semibold ${st.chipClass}`}
        >
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: st.color }}
          />
          {st.label}
        </span>
        <span className="text-secondary">
          último punto hace{" "}
          <strong className="font-mono text-primary">
            {formatRelativeAgo(kpis?.last_point, now)}
          </strong>
        </span>
        <span className="text-secondary">
          réplica: retraso {fmtNum(detail.sync?.lag_s, 1)} s · ciclo cada{" "}
          {detail.sync?.interval_s || "—"} s
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Ventana de radar en vivo"
            className="inline-flex rounded-lg border border-border bg-background p-0.5"
          >
            {SITE_WINDOWS.map((win) => (
              <button
                key={win}
                type="button"
                aria-pressed={windowMin === win}
                onClick={() => setWindowMin(win)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                  windowMin === win
                    ? "bg-contrast text-contrast-100"
                    : "text-secondary hover:text-primary"
                }`}
              >
                {win} min
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Reanudar" : "Pausar"}
          </Button>
          <span className="font-mono text-[11px] text-secondary">
            {paused ? "pausado" : `↻ ${nextIn} s`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          {
            label: "Activos ahora",
            value: fmtNum(kpis?.active_now ?? 0),
            sub: "con posición en los últimos 2 min",
            accent: "#10b981",
          },
          {
            label: `Tracks · ${windowMin} min`,
            value: fmtNum(kpis?.tracks_window ?? 0),
            sub: `${fmtNum(kpis?.relevant_window ?? 0)} embarcaciones / personas`,
          },
          {
            label: "Posiciones · último min",
            value: fmtNum(kpis?.positions_last_min ?? 0),
            sub: `${fmtNum(kpis?.positions_window ?? 0)} en la ventana`,
          },
          {
            label: "Tracks · 60 min",
            value: fmtNum(kpis?.tracks_60m ?? 0),
            sub: "base del mapa de calor",
          },
          {
            label: "Consulta",
            value: `${fmtNum(detail.ms ?? 0, 0)} ms`,
            sub: "réplica local DuckDB",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-foreground p-3 shadow-xs"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">
              {card.label}
            </p>
            <p
              className="mt-1 text-2xl font-bold text-primary"
              style={card.accent ? { color: card.accent } : undefined}
            >
              {card.value}
            </p>
            <p className="mt-0.5 text-[11px] text-secondary">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="relative flex flex-col overflow-hidden rounded-xl border border-border bg-foreground xl:col-span-8">
          <div
            className={`relative w-full ${compact ? "h-[430px]" : "h-[520px]"}`}
          >
            <BaseMap
              enable3DTerrain
              onMapRef={handleMapRef}
              initialZoom={14}
              initialCenter={
                bounds
                  ? {
                      longitude: (bounds[0][0] + bounds[1][0]) / 2,
                      latitude: (bounds[0][1] + bounds[1][1]) / 2,
                    }
                  : { longitude: -73.6, latitude: -42.5 }
              }
            >
              {layers.zones && extrusionZones.length > 0 && (
                <GeoJsonExtrusionLayer
                  zones={extrusionZones}
                  sourceId={`live-site-zones-${siteId}`}
                  layerId={`live-site-zones-fill-${siteId}`}
                  extrude
                  opacity={0.28}
                />
              )}

              {layers.heat && heatPoints.length > 0 && (
                <HeatmapLayer
                  points={heatPoints}
                  sourceId={`live-site-heat-${siteId}`}
                  layerId={`live-site-heat-layer-${siteId}`}
                />
              )}

              {layers.trails && staticTrails.length > 0 && (
                <TrackPath3DLayer
                  tracks={staticTrails}
                  sourceId={`live-site-trails-${siteId}`}
                  headSourceId={`live-site-trails-heads-${siteId}`}
                  lineLayerId={`live-site-trails-line-${siteId}`}
                  headLayerId={`live-site-trails-head-${siteId}`}
                  lineWidth={layers.live ? 1.5 : 2.5}
                  lineOpacity={layers.live ? 0.25 : 0.78}
                  showHeads={!layers.live}
                  onSelectTrack={(trackKey) =>
                    navigate(`/revision?track=${encodeURIComponent(String(trackKey))}`)
                  }
                />
              )}

              {layers.live && (
                <LiveTracksLayer3D
                  trails={detail.trails}
                  latest={kpis?.last_point ?? null}
                  minDelay={(detail.sync?.interval_s || 30) + 2}
                  hotTrackKeys={hotTracks}
                  tailS={90}
                  sourcePrefix={`live-site-playback-${siteId}`}
                  onSelectTrack={(tr) =>
                    navigate(`/revision?track=${encodeURIComponent(tr.track_key)}`)
                  }
                  onClock={setClock}
                />
              )}

              {!layers.live && layers.trails && staticHeads.length > 0 && (
                <Source
                  id={`live-site-static-heads-${siteId}`}
                  type="geojson"
                  data={{
                    type: "FeatureCollection",
                    features: staticHeads.map((item) => ({
                      type: "Feature" as const,
                      geometry: {
                        type: "Point" as const,
                        coordinates: [item.points[0].lon, item.points[0].lat],
                      },
                      properties: { key: String(item.key) },
                    })),
                  }}
                >
                  <Layer
                    id={`live-site-static-heads-layer-${siteId}`}
                    type="circle"
                    paint={{ "circle-radius": 5, "circle-color": "#22d3ee" }}
                  />
                </Source>
              )}

              {siteAlerts
                .filter((ev) => ev.status === "nueva" && ev.lat != null && ev.lon != null)
                .map((ev) => (
                  <Marker
                    key={ev.id}
                    longitude={ev.lon!}
                    latitude={ev.lat!}
                    anchor="center"
                  >
                    <button
                      type="button"
                      title={`${ev.rule_name} · ${ev.clase ?? "—"}`}
                      onClick={() =>
                        navigate(
                          `/revision?track=${encodeURIComponent(ev.track_key)}`,
                        )
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-md"
                      style={{
                        backgroundColor:
                          ALERT_SEVERITY_META[ev.severity]?.color ?? "#ef4444",
                      }}
                    >
                      !
                    </button>
                  </Marker>
                ))}
            </BaseMap>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/60 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {(
                [
                  ["live", "Movimiento en vivo"],
                  ["heat", "Calor 60 min"],
                  ["trails", `Recorridos ${windowMin} min`],
                  ["zones", "Zonas 3D"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-secondary select-none"
                >
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={(event) =>
                      setLayers((prev) => ({
                        ...prev,
                        [key]: event.target.checked,
                      }))
                    }
                    className="rounded border-border accent-brand-200"
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-secondary">
              {layers.live && clock ? (
                <>
                  <strong className="text-primary">Reproducción en vivo</strong>
                  <span className="font-mono">
                    {new Date(clock.clock * 1000).toLocaleTimeString("es-CL", {
                      hour12: false,
                    })}
                  </span>
                  <span>retraso {fmtNum(clock.delay, 0)} s</span>
                  <span>
                    <strong className="text-primary">
                      {fmtNum(clock.active)}
                    </strong>{" "}
                    moviéndose
                  </span>
                </>
              ) : (
                <span>{fmtNum(activeCount)} objetivos activos</span>
              )}
              <span>
                · {fmtNum(detail.trails.length)} recorridos ·{" "}
                {fmtNum(detail.heat.length)} celdas
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 xl:col-span-4">
          <div className="rounded-xl border border-border bg-foreground p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
              Actividad por minuto · última hora
            </h4>
            <LiveActivityChart
              series={detail.series}
              height={compact ? 150 : 180}
            />
          </div>

          <div className="rounded-xl border border-border bg-foreground p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
              Clases · última hora
            </h4>
            <div className="flex flex-col gap-1.5">
              {(detail.classes ?? []).map((item) => (
                <div
                  key={item.clase}
                  className="flex items-center gap-2 text-xs"
                >
                  <span className="flex w-28 shrink-0 items-center gap-1.5 truncate text-primary">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(item.n / maxClass) * 100}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono text-secondary">
                    {fmtNum(item.n)}
                  </span>
                </div>
              ))}
              {(detail.classes ?? []).length === 0 && (
                <p className="text-xs text-secondary">Sin tracks recientes.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-foreground p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
              Alertas del centro · 24 h
            </h4>
            <div className="flex max-h-48 flex-col gap-2 overflow-y-auto pr-1">
              {siteAlerts.slice(0, 10).map((ev) => (
                <AlertCard
                  key={ev.id}
                  event={ev}
                  compact
                  canMutate={canMutate}
                />
              ))}
              {siteAlerts.length === 0 && (
                <p className="text-xs text-secondary">
                  Sin alertas en las últimas 24 h para este centro.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-foreground p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
              Últimos tracks cerrados
            </h4>
            <div className="flex max-h-44 flex-col gap-1 overflow-y-auto pr-1">
              {(detail.recent ?? []).map((item) => {
                const badgeColor =
                  detail.classes.find((c) => c.clase === item.clase)?.color ??
                  "#64748b";
                return (
                  <button
                    key={item.track_key}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/revision?track=${encodeURIComponent(item.track_key)}`,
                      )
                    }
                    title="Abrir en Revisión y evidencia"
                    className="flex items-center justify-between gap-2 rounded-lg border border-transparent bg-background/60 px-2.5 py-1.5 text-left text-xs transition hover:border-border hover:bg-background"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: badgeColor }}
                      />
                      <span className="truncate font-medium text-primary">
                        {item.raw || item.clase}
                      </span>
                      <span className="truncate text-[11px] text-secondary">
                        #{item.track_id}
                        {item.model ? ` · ${item.model}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-secondary">
                      {fmtDur(item.duracion)} · {fmtDist(item.distancia)} ·{" "}
                      {formatShortAgo(item.t, now)}
                    </span>
                  </button>
                );
              })}
              {(detail.recent ?? []).length === 0 && (
                <p className="text-xs text-secondary">
                  Sin tracks cerrados en las últimas 6 h.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
