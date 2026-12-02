import { useEffect, useMemo, useState } from "react";
import { Layer, Source, useMap } from "react-map-gl";
import { Icon3dCubeSphere, IconMap } from "@tabler/icons-react";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  TrackPath3DLayer,
  resolveMapInstance,
  type GeoJsonZoneInput,
  type TrackPathItem,
} from "@/components/baseMap";
import { useZonesList, zoneToExtrusionInput } from "@/features/zones";
import type {
  TrackCoordTuple,
  TrackGeometryResponse,
  TrackOverlayItem,
  TrackSummaryRow,
} from "../types/tracks.type";

const OVERLAY_SOURCE_ID = "tracks-overlays-source";
const OVERLAY_HEAD_SOURCE_ID = "tracks-overlays-heads-source";
const OVERLAY_LINE_LAYER_ID = "tracks-overlays-layer";
const OVERLAY_HEAD_LAYER_ID = "tracks-overlays-heads-layer";

const ACTIVE_SOURCE_ID = "track-active-source";
const ACTIVE_HEAD_SOURCE_ID = "track-active-heads-source";
const ACTIVE_LINE_LAYER_ID = "track-active-layer";
const ACTIVE_HEAD_LAYER_ID = "track-active-heads-layer";

const EMPTY_FEATURE_COLLECTION: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** Props for `TracksMap3D`. */
export interface TracksMap3DProps {
  tracks: TrackSummaryRow[];
  geom: TrackGeometryResponse | null;
  overlays: Record<string, TrackOverlayItem>;
  is3D?: boolean;
  onToggle3D?: () => void;
  onSelectTrack?: (trackId: string) => void;
}

function toGeoPoints(coords: TrackCoordTuple[]) {
  return coords.map(([lat, lon, timestamp]) => ({
    lat,
    lon,
    timestamp,
  }));
}

function buildEndpointFeatureCollection(
  coord: TrackCoordTuple | undefined,
  role: "start" | "end",
): GeoJSON.FeatureCollection {
  if (!coord || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) {
    return EMPTY_FEATURE_COLLECTION;
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [coord[1], coord[0]],
        },
        properties: {
          role,
          timestamp: coord[2],
        },
      },
    ],
  };
}

/** Compute Mapbox `fitBounds` bounds `[[minLon, minLat], [maxLon, maxLat]]` from active track, overlays, or track summaries. */
function computeTracksBounds(
  geom: TrackGeometryResponse | null,
  overlays: Record<string, TrackOverlayItem>,
  tracks: TrackSummaryRow[],
): [[number, number], [number, number]] | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  let hasPoint = false;

  const extendCoord = (lat: number, lon: number) => {
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      minLon = Math.min(minLon, lon);
      minLat = Math.min(minLat, lat);
      maxLon = Math.max(maxLon, lon);
      maxLat = Math.max(maxLat, lat);
      hasPoint = true;
    }
  };

  if (geom?.coords.length) {
    for (const [lat, lon] of geom.coords) {
      extendCoord(lat, lon);
    }
  }

  for (const overlay of Object.values(overlays)) {
    for (const [lat, lon] of overlay.coords) {
      extendCoord(lat, lon);
    }
  }

  if (!hasPoint) {
    for (const track of tracks) {
      const [bMinLon, bMinLat, bMaxLon, bMaxLat] = track.bbox ?? [];
      if (
        Number.isFinite(bMinLon) &&
        Number.isFinite(bMinLat) &&
        Number.isFinite(bMaxLon) &&
        Number.isFinite(bMaxLat)
      ) {
        extendCoord(bMinLat, bMinLon);
        extendCoord(bMaxLat, bMaxLon);
      }
    }
  }

  return hasPoint
    ? [
        [minLon, minLat],
        [maxLon, maxLat],
      ]
    : null;
}

interface TracksMapBridgeProps {
  bounds: [[number, number], [number, number]] | null;
}

function TracksMapBridge({ bounds }: TracksMapBridgeProps) {
  const maps = useMap();
  const map = resolveMapInstance(maps.current);

  useEffect(() => {
    if (!map || !bounds || typeof map.fitBounds !== "function") {
      return;
    }
    try {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 });
    } catch {
      // Ignore transient map state transitions during unmount or style reload.
    }
  }, [map, bounds]);

  return null;
}

/**
 * Interactive 2D/3D Mapbox map displaying geographic zones, overlay trajectories
 * (similar tracks or route clusters), the active track in white with start/end
 * markers, and automatic `fitBounds`.
 */
export function TracksMap3D({
  tracks,
  geom,
  overlays,
  is3D,
  onToggle3D,
  onSelectTrack,
}: TracksMap3DProps) {
  const [internal3D, setInternal3D] = useState(true);
  const effective3D = is3D ?? internal3D;
  const handleToggle3D =
    onToggle3D ?? (() => setInternal3D((prev) => !prev));

  const zonesQuery = useZonesList();

  const extrusionZones = useMemo(
    () =>
      (zonesQuery.data ?? [])
        .map((zone) => zoneToExtrusionInput(zone, { height: 110 }))
        .filter((item): item is GeoJsonZoneInput => item !== null),
    [zonesQuery.data],
  );

  const overlayTrackItems = useMemo<TrackPathItem[]>(
    () =>
      Object.values(overlays).map((item) => ({
        key: item.track_id,
        label: item.label ?? item.track_id,
        color: item.color,
        points: toGeoPoints(item.coords),
      })),
    [overlays],
  );

  const activeTrackItems = useMemo<TrackPathItem[]>(() => {
    if (!geom || geom.coords.length === 0) {
      return [];
    }
    return [
      {
        key: geom.track.track_id,
        label: geom.track.track_id,
        color: "#ffffff",
        points: toGeoPoints(geom.coords),
      },
    ];
  }, [geom]);

  const startData = useMemo(
    () => buildEndpointFeatureCollection(geom?.coords[0], "start"),
    [geom],
  );

  const endData = useMemo(
    () =>
      buildEndpointFeatureCollection(
        geom?.coords.length ? geom.coords[geom.coords.length - 1] : undefined,
        "end",
      ),
    [geom],
  );

  const bounds = useMemo(
    () => computeTracksBounds(geom, overlays, tracks),
    [geom, overlays, tracks],
  );

  return (
    <div className="relative h-full min-h-[500px] w-full overflow-hidden rounded-xl border border-border bg-foreground">
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex items-center gap-2 rounded-lg border border-border bg-background/90 px-2.5 py-1.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={handleToggle3D}
          aria-pressed={effective3D}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-contrast px-2.5 py-1 text-xs font-medium text-contrast-100 transition hover:opacity-85"
        >
          {effective3D ? <Icon3dCubeSphere size={15} /> : <IconMap size={15} />}
          <span>{effective3D ? "Modo 3D" : "Modo 2D"}</span>
        </button>
        {overlayTrackItems.length > 0 && (
          <span className="text-xs font-medium text-secondary">
            {overlayTrackItems.length}{" "}
            {overlayTrackItems.length === 1 ? "overlay" : "overlays"}
          </span>
        )}
      </div>

      <BaseMap enable3DTerrain={effective3D}>
        <TracksMapBridge bounds={bounds} />

        <GeoJsonExtrusionLayer
          zones={extrusionZones}
          extrude={effective3D}
          opacity={0.38}
        />

        <TrackPath3DLayer
          sourceId={OVERLAY_SOURCE_ID}
          headSourceId={OVERLAY_HEAD_SOURCE_ID}
          lineLayerId={OVERLAY_LINE_LAYER_ID}
          headLayerId={OVERLAY_HEAD_LAYER_ID}
          tracks={overlayTrackItems}
          lineWidth={3}
          lineOpacity={0.75}
          showHeads={false}
          onSelectTrack={
            onSelectTrack ? (key) => onSelectTrack(String(key)) : undefined
          }
        />

        <TrackPath3DLayer
          sourceId={ACTIVE_SOURCE_ID}
          headSourceId={ACTIVE_HEAD_SOURCE_ID}
          lineLayerId={ACTIVE_LINE_LAYER_ID}
          headLayerId={ACTIVE_HEAD_LAYER_ID}
          tracks={activeTrackItems}
          lineWidth={4}
          lineOpacity={1}
          showHeads={false}
        />

        <Source
          id="track-endpoint-start-source"
          type="geojson"
          data={startData}
        >
          <Layer
            id="track-endpoint-start-layer"
            type="circle"
            paint={{
              "circle-radius": 7,
              "circle-color": "#10b981",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>

        <Source id="track-endpoint-end-source" type="geojson" data={endData}>
          <Layer
            id="track-endpoint-end-layer"
            type="circle"
            paint={{
              "circle-radius": 7,
              "circle-color": "#ef4444",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>
      </BaseMap>
    </div>
  );
}
