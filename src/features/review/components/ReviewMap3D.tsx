import { useEffect, useMemo, useRef, useState } from "react";
import { Layer, Source, useMap } from "react-map-gl";
import { Icon3dCubeSphere, IconMap } from "@tabler/icons-react";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  Terrain3DLayer,
  TrackPath3DLayer,
  resolveMapInstance,
  type GeoJsonZoneInput,
  type TrackGeoPoint,
  type TrackPathItem,
} from "@/components/baseMap";
import {
  computeZonesBounds,
  zoneToExtrusionInput,
  type Zone,
} from "@/features/zones";
import type { ReviewSiteZone, ReviewTrackPoint } from "../types/review.types";

const ZONES_SOURCE_ID = "review-zones-source";
const ZONES_LAYER_ID = "review-zones-layer";
const TRACK_SOURCE_ID = "review-track-source";
const TRACK_HEAD_SOURCE_ID = "review-track-heads-source";
const TRACK_LINE_LAYER_ID = "review-track-layer";
const TRACK_HEAD_LAYER_ID = "review-track-heads-layer";

const EMPTY_FEATURE_COLLECTION: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

const SPEED_BINS: ReadonlyArray<readonly [number, string, string]> = [
  [0.5, "#94a3b8", "< 0,5"],
  [1.5, "#22d3ee", "0,5–1,5"],
  [3, "#a3e635", "1,5–3"],
  [6, "#facc15", "3–6"],
  [Infinity, "#ef4444", "> 6 m/s"],
];

function speedColor(speed?: number | null): string {
  if (speed === null || speed === undefined || !Number.isFinite(speed)) {
    return "#22d3ee";
  }
  const match = SPEED_BINS.find(([limit]) => speed < limit);
  return match ? match[1] : "#ef4444";
}

function buildPointCollection(
  pt: ReviewTrackPoint | undefined,
  role: "start" | "end" | "cursor",
): GeoJSON.FeatureCollection {
  if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lon)) {
    return EMPTY_FEATURE_COLLECTION;
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [pt.lon, pt.lat],
        },
        properties: {
          role,
          t: pt.t,
          velocidad: pt.velocidad ?? null,
        },
      },
    ],
  };
}

function computeReviewBounds(
  points: ReviewTrackPoint[],
  zones: ReviewSiteZone[],
): [[number, number], [number, number]] | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  let hasPoint = false;

  for (const pt of points) {
    if (Number.isFinite(pt.lat) && Number.isFinite(pt.lon)) {
      minLon = Math.min(minLon, pt.lon);
      minLat = Math.min(minLat, pt.lat);
      maxLon = Math.max(maxLon, pt.lon);
      maxLat = Math.max(maxLat, pt.lat);
      hasPoint = true;
    }
  }

  if (points.length < 2 && zones.length > 0) {
    const zb = computeZonesBounds(zones as Zone[]);
    if (zb) {
      minLon = Math.min(minLon, zb[0][0]);
      minLat = Math.min(minLat, zb[0][1]);
      maxLon = Math.max(maxLon, zb[1][0]);
      maxLat = Math.max(maxLat, zb[1][1]);
      hasPoint = true;
    }
  }

  return hasPoint
    ? [
        [minLon, minLat],
        [maxLon, maxLat],
      ]
    : null;
}

interface ReviewMapBridgeProps {
  trackKey: string;
  bounds: [[number, number], [number, number]] | null;
}

function ReviewMapBridge({ trackKey, bounds }: ReviewMapBridgeProps) {
  const maps = useMap();
  const map = resolveMapInstance(maps.current);
  const lastFitRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map || !bounds || typeof map.fitBounds !== "function") {
      return;
    }
    const sig = `${trackKey}:${bounds.flat().join(",")}`;
    if (lastFitRef.current === sig) {
      return;
    }
    lastFitRef.current = sig;
    try {
      map.fitBounds(bounds, { padding: 48, maxZoom: 17, duration: 500 });
    } catch {
      // Ignore transient map state transitions during unmount or style reload.
    }
  }, [map, trackKey, bounds]);

  return null;
}

/** Props for `ReviewMap3D`. */
export interface ReviewMap3DProps {
  trackKey: string;
  points: ReviewTrackPoint[];
  zones?: ReviewSiteZone[];
  currentIndex?: number | null;
  trackColor?: string;
  is3D?: boolean;
  onToggle3D?: () => void;
}

/**
 * Interactive 2D/3D Mapbox view for the reviewed track trajectory,
 * speed-segmented coloring, site zones extrusion, DEM terrain, and playback cursor.
 */
export function ReviewMap3D({
  trackKey,
  points,
  zones = [],
  currentIndex = null,
  trackColor = "#22d3ee",
  is3D,
  onToggle3D,
}: ReviewMap3DProps) {
  const [internal3D, setInternal3D] = useState(true);
  const [colorMode, setColorMode] = useState<"velocidad" | "simple">(
    "velocidad",
  );
  const effective3D = is3D ?? internal3D;
  const handleToggle3D =
    onToggle3D ?? (() => setInternal3D((prev) => !prev));

  const extrusionZones = useMemo<GeoJsonZoneInput[]>(
    () =>
      zones
        .map((zone) =>
          zoneToExtrusionInput(zone as Zone, {
            colorOverride: zone.category === "MODULO" ? "#ef4444" : "#38bdf8",
            height: 110,
          }),
        )
        .filter((item): item is GeoJsonZoneInput => item !== null),
    [zones],
  );

  const trackItems = useMemo<TrackPathItem[]>(() => {
    if (points.length === 0) {
      return [];
    }
    if (colorMode === "simple") {
      return [
        {
          key: trackKey,
          label: trackKey,
          color: trackColor,
          points: points.map((p) => ({
            lat: p.lat,
            lon: p.lon,
            speed: p.velocidad ?? undefined,
            timestamp: p.t,
          })),
        },
      ];
    }

    const segments: Array<{ color: string; points: TrackGeoPoint[] }> = [];
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const c = speedColor(p.velocidad);
      const last = segments[segments.length - 1];
      if (!last || last.color !== c) {
        const seed: TrackGeoPoint[] =
          i > 0
            ? [
                {
                  lat: points[i - 1].lat,
                  lon: points[i - 1].lon,
                  speed: points[i - 1].velocidad ?? undefined,
                  timestamp: points[i - 1].t,
                },
              ]
            : [];
        segments.push({ color: c, points: seed });
      }
      segments[segments.length - 1].points.push({
        lat: p.lat,
        lon: p.lon,
        speed: p.velocidad ?? undefined,
        timestamp: p.t,
      });
    }

    return segments.map((seg, idx) => ({
      key: `${trackKey}-seg-${idx}`,
      label: trackKey,
      color: seg.color,
      points: seg.points,
    }));
  }, [trackKey, points, colorMode, trackColor]);

  const startData = useMemo(
    () => buildPointCollection(points[0], "start"),
    [points],
  );
  const endData = useMemo(
    () =>
      buildPointCollection(
        points.length > 1 ? points[points.length - 1] : undefined,
        "end",
      ),
    [points],
  );
  const cursorPoint =
    currentIndex !== null &&
    currentIndex >= 0 &&
    currentIndex < points.length
      ? points[currentIndex]
      : undefined;
  const cursorData = useMemo(
    () => buildPointCollection(cursorPoint, "cursor"),
    [cursorPoint],
  );

  const bounds = useMemo(
    () => computeReviewBounds(points, zones),
    [points, zones],
  );

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-xl border border-border bg-foreground">
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/90 px-2.5 py-1.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={handleToggle3D}
          aria-pressed={effective3D}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-contrast px-2.5 py-1 text-xs font-medium text-contrast-100 transition hover:opacity-85"
        >
          {effective3D ? <Icon3dCubeSphere size={15} /> : <IconMap size={15} />}
          <span>{effective3D ? "Modo 3D" : "Modo 2D"}</span>
        </button>

        <div className="inline-flex overflow-hidden rounded-md border border-border">
          <button
            type="button"
            onClick={() => setColorMode("velocidad")}
            aria-pressed={colorMode === "velocidad"}
            className={`px-2 py-1 text-xs font-medium transition ${
              colorMode === "velocidad"
                ? "bg-blue-600 text-white"
                : "bg-background text-secondary hover:text-primary"
            }`}
          >
            Velocidad
          </button>
          <button
            type="button"
            onClick={() => setColorMode("simple")}
            aria-pressed={colorMode === "simple"}
            className={`px-2 py-1 text-xs font-medium transition ${
              colorMode === "simple"
                ? "bg-blue-600 text-white"
                : "bg-background text-secondary hover:text-primary"
            }`}
          >
            Trazo
          </button>
        </div>
      </div>

      {colorMode === "velocidad" && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2.5 rounded-lg border border-border bg-background/85 px-2.5 py-1 text-[11px] text-primary backdrop-blur-xs">
          {SPEED_BINS.map(([, color, label]) => (
            <span key={label} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              {label}
            </span>
          ))}
        </div>
      )}

      <BaseMap>
        <Terrain3DLayer enabled={effective3D} />
        <ReviewMapBridge trackKey={trackKey} bounds={bounds} />

        <GeoJsonExtrusionLayer
          sourceId={ZONES_SOURCE_ID}
          layerId={ZONES_LAYER_ID}
          zones={extrusionZones}
          extrude={effective3D}
          opacity={0.28}
        />

        <TrackPath3DLayer
          sourceId={TRACK_SOURCE_ID}
          headSourceId={TRACK_HEAD_SOURCE_ID}
          lineLayerId={TRACK_LINE_LAYER_ID}
          headLayerId={TRACK_HEAD_LAYER_ID}
          tracks={trackItems}
          lineWidth={4}
          lineOpacity={0.95}
          showHeads={false}
        />

        <Source id="review-endpoint-start" type="geojson" data={startData}>
          <Layer
            id="review-endpoint-start-layer"
            type="circle"
            paint={{
              "circle-radius": 7,
              "circle-color": "#10b981",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>

        <Source id="review-endpoint-end" type="geojson" data={endData}>
          <Layer
            id="review-endpoint-end-layer"
            type="circle"
            paint={{
              "circle-radius": 7,
              "circle-color": "#ef4444",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>

        <Source id="review-cursor-point" type="geojson" data={cursorData}>
          <Layer
            id="review-cursor-point-layer"
            type="circle"
            paint={{
              "circle-radius": 9,
              "circle-color": "#0b1020",
              "circle-stroke-width": 3,
              "circle-stroke-color": "#fde047",
            }}
          />
        </Source>
      </BaseMap>
    </div>
  );
}
