import { useEffect, useMemo, useState } from "react";
import { Layer, Source, type MapRef } from "react-map-gl";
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
import { LiveSitePanel } from "@/features/live";
import { fmtNum } from "@/utils/format";
import type { Site360MapPayload } from "../types/siteIntel.types";

interface Site360Map3DProps {
  siteId: number;
  mode: "historico" | "vivo";
  onModeChange: (mode: "historico" | "vivo") => void;
  mapData?: Site360MapPayload;
  canMutate: boolean;
}

/**
 * Spatial intelligence canvas for Centro 360: toggles between historical 3D Mapbox layers
 * (zones, tracks, GPU density heatmap, DBSCAN hotspots) and live monitoring (`LiveSitePanel`).
 */
export function Site360Map3D({
  siteId,
  mode,
  onModeChange,
  mapData,
  canMutate,
}: Site360Map3DProps) {
  const navigate = useNavigate();
  const [mapRef, setMapRef] = useState<MapRef | null>(null);
  const [showZones, setShowZones] = useState(true);
  const [showTracks, setShowTracks] = useState(true);
  const [showHeat, setShowHeat] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [extrude3d, setExtrude3d] = useState(true);

  const zones = useMemo<GeoJsonZoneInput[]>(
    () =>
      (mapData?.zones ?? []).map((z) => ({
        id: z.id,
        name: z.name,
        geometry: z.geometry,
      })),
    [mapData?.zones],
  );

  const tracks = useMemo<TrackPathItem[]>(
    () =>
      (mapData?.tracks ?? []).map((t) => ({
        key: t.track_key,
        label: t.track_key,
        color: t.color,
        points: t.pts.map(([lat, lon]) => ({ lat, lon })),
      })),
    [mapData?.tracks],
  );

  const heatPoints = useMemo<HeatmapPointInput[]>(
    () =>
      (mapData?.density ?? []).map(([lat, lon, weight]) => ({
        lat,
        lon,
        weight,
      })),
    [mapData?.density],
  );

  const hotspotGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: "FeatureCollection",
      features: (mapData?.hotspots ?? []).map((h) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [h.lon, h.lat],
        },
        properties: {
          id: h.id,
          tracks: h.tracks,
          dominant: h.dominant,
          zone: h.zone ?? "Sin zona",
        },
      })),
    }),
    [mapData?.hotspots],
  );

  const initialCenter = useMemo(() => {
    const firstPt = mapData?.tracks?.[0]?.pts?.[0] ?? mapData?.density?.[0];
    if (firstPt) {
      return { latitude: firstPt[0], longitude: firstPt[1] };
    }
    const hs = mapData?.hotspots?.[0];
    if (hs) {
      return { latitude: hs.lat, longitude: hs.lon };
    }
    return { latitude: -42.5, longitude: -73.7 };
  }, [mapData]);

  const handleSwitchMode = (nextMode: "historico" | "vivo") => {
    if (nextMode === "vivo") {
      setMapRef(null);
    }
    onModeChange(nextMode);
  };

  useEffect(() => {
    if (mode !== "historico" || !mapRef || !mapData) return;
    const raw = resolveMapInstance(mapRef);
    if (!raw) return;

    const coords: Array<[number, number]> = [];
    for (const tr of mapData.tracks) {
      for (const [lat, lon] of tr.pts) coords.push([lon, lat]);
    }
    for (const [lat, lon] of mapData.density) {
      coords.push([lon, lat]);
    }
    if (!coords.length) return;

    let minLon = coords[0][0];
    let maxLon = coords[0][0];
    let minLat = coords[0][1];
    let maxLat = coords[0][1];
    for (const [lon, lat] of coords) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const applyBounds = () => {
      if (maxLon - minLon > 0.0005 || maxLat - minLat > 0.0005) {
        mapRef.fitBounds(
          [
            [minLon, minLat],
            [maxLon, maxLat],
          ],
          { padding: 48, duration: 500, maxZoom: 16 },
        );
      }
    };

    if (raw.isStyleLoaded()) {
      applyBounds();
      return;
    }

    raw.once("style.load", applyBounds);
    return () => {
      raw.off("style.load", applyBounds);
    };
  }, [mapRef, mapData, mode]);

  return (
    <section
      aria-label="Mapa 3D y operación en vivo"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Visor espacial del centro
          </h2>
          <p className="text-xs text-secondary">
            {mode === "vivo"
              ? "Vista en vivo con estado de radar, detecciones actuales y cámaras."
              : `Recorridos, densidad y puntos calientes (ventana mapa ${mapData?.window_days ?? 2} d).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => handleSwitchMode("historico")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                mode === "historico"
                  ? "bg-contrast text-contrast-100"
                  : "text-secondary hover:text-primary"
              }`}
            >
              Histórico 3D
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode("vivo")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                mode === "vivo"
                  ? "bg-contrast text-contrast-100"
                  : "text-secondary hover:text-primary"
              }`}
            >
              En vivo (cámaras y vivo)
            </button>
          </div>
        </div>
      </div>

      {mode === "vivo" ? (
        <LiveSitePanel siteId={siteId} compact canMutate={canMutate} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { label: "Zonas", active: showZones, toggle: () => setShowZones((v) => !v) },
              { label: "Tracks", active: showTracks, toggle: () => setShowTracks((v) => !v) },
              { label: "Densidad", active: showHeat, toggle: () => setShowHeat((v) => !v) },
              { label: "Hotspots", active: showHotspots, toggle: () => setShowHotspots((v) => !v) },
              { label: "Extrusión 3D", active: extrude3d, toggle: () => setExtrude3d((v) => !v) },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.toggle}
                className={`rounded-full border px-2.5 py-0.5 font-medium transition ${
                  item.active
                    ? "border-sky-500/60 bg-sky-500/15 text-primary"
                    : "border-border bg-background text-secondary"
                }`}
              >
                {item.label}
              </button>
            ))}
            <span className="ml-auto font-mono text-[11px] text-secondary">
              {fmtNum(tracks.length)} trayectorias · {fmtNum(zones.length)} zonas ·{" "}
              {fmtNum(mapData?.hotspots?.length ?? 0)} hotspots
            </span>
          </div>

          <div className="h-[420px] w-full overflow-hidden rounded-xl border border-border">
            <BaseMap
              enable3DTerrain
              initialCenter={initialCenter}
              initialZoom={14}
              onMapRef={setMapRef}
            >
              {showZones && zones.length > 0 && (
                <GeoJsonExtrusionLayer zones={zones} extrude={extrude3d} />
              )}
              {showHeat && heatPoints.length > 0 && <HeatmapLayer points={heatPoints} />}
              {showTracks && tracks.length > 0 && (
                <TrackPath3DLayer
                  tracks={tracks}
                  onSelectTrack={(trackKey) =>
                    navigate(`/revision?track=${encodeURIComponent(String(trackKey))}`)
                  }
                />
              )}
              {showHotspots && (mapData?.hotspots?.length ?? 0) > 0 && (
                <Source id="s360-hotspots" type="geojson" data={hotspotGeoJson}>
                  <Layer
                    id="s360-hotspots-circle"
                    type="circle"
                    paint={{
                      "circle-radius": [
                        "interpolate",
                        ["linear"],
                        ["get", "tracks"],
                        10,
                        8,
                        200,
                        20,
                      ],
                      "circle-color": "rgba(245, 158, 11, 0.35)",
                      "circle-stroke-color": "#f59e0b",
                      "circle-stroke-width": 2,
                    }}
                  />
                </Source>
              )}
            </BaseMap>
          </div>
        </>
      )}
    </section>
  );
}
