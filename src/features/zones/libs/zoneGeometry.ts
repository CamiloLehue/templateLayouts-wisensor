import type { GeoJsonZoneInput } from "@/components/baseMap";
import type { Zone } from "../types/zone.types";

const EARTH_R = 6_371_008.8;
const METERS_PER_DEG_LAT = 111_320;
const DEFAULT_ZONE_COLOR = "#3b82f6";
const LIGHT_FALLBACK_COLOR = "#cbd5e1";
const DEFAULT_CIRCLE_RADIUS_M = 500;
const DEFAULT_CORRIDOR_BUFFER_M = 200;
const DEFAULT_EXTRUSION_HEIGHT = 120;
const DEFAULT_EXTRUSION_BASE_HEIGHT = 0;

const ZONE_KIND_LABELS: Record<string, string> = {
  polygon: "polígono",
  circle: "círculo",
  corridor: "corredor",
};

/** Optional styling and 3D extrusion overrides for `zoneToExtrusionInput`. */
export interface ZoneExtrusionOptions {
  colorOverride?: string;
  height?: number;
  baseHeight?: number;
}

function isFiniteCoord(lon: unknown, lat: unknown): lon is number {
  return (
    typeof lon === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lon) &&
    Number.isFinite(lat)
  );
}

/**
 * Filter a zone against a multi-term search query matching its name and property values.
 */
export function zoneMatches(zone: Zone, filter: string): boolean {
  if (!filter.trim()) {
    return true;
  }
  const hay = `${zone.name} ${Object.values(zone.properties ?? {}).join(" ")}`.toLowerCase();
  return filter
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

/**
 * Ensure a zone hex color has enough luminance (`>= 0.2`) to stay visible on dark maps.
 */
export function visibleZoneColor(color?: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color || "");
  if (!match) {
    return color || DEFAULT_ZONE_COLOR;
  }
  const n = parseInt(match[1], 16);
  const lum =
    (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.2 ? LIGHT_FALLBACK_COLOR : (color as string);
}

/**
 * Approximate a geodesic circle centered at `[lon, lat]` with radius in meters as a closed GeoJSON Polygon.
 */
export function circleToPolygon(
  lon: number,
  lat: number,
  radiusM: number,
  steps = 48,
): GeoJSON.Polygon {
  const safeSteps = Math.max(3, Math.floor(steps));
  const safeRadius = Number.isFinite(radiusM) ? Math.max(0, radiusM) : 0;
  const dLat = (safeRadius / EARTH_R) * (180 / Math.PI);
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const dLon = Math.abs(cosLat) > 1e-12 ? dLat / cosLat : 0;

  const ring: number[][] = [];
  for (let i = 0; i < safeSteps; i++) {
    const angle = (2 * Math.PI * i) / safeSteps;
    ring.push([lon + dLon * Math.cos(angle), lat + dLat * Math.sin(angle)]);
  }
  ring.push([ring[0][0], ring[0][1]]);

  return {
    type: "Polygon",
    coordinates: [ring],
  };
}

/**
 * Convert a polyline (`[lon, lat][]`) and half-width buffer in meters into a closed corridor Polygon.
 */
export function corridorToPolygon(
  coords: number[][],
  bufferM: number,
): GeoJSON.Polygon | null {
  if (!Array.isArray(coords)) {
    return null;
  }

  const pts: Array<[number, number]> = [];
  for (const coord of coords) {
    if (Array.isArray(coord) && isFiniteCoord(coord[0], coord[1])) {
      pts.push([coord[1], coord[0]]);
    }
  }
  if (pts.length < 2) {
    return null;
  }

  const safeBuffer = Number.isFinite(bufferM) ? Math.max(0, bufferM) : 0;
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];

  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(i - 1, 0)];
    const b = pts[Math.min(i + 1, pts.length - 1)];
    const cosLat = Math.cos((pts[i][0] * Math.PI) / 180);
    const safeCos = Math.abs(cosLat) > 1e-6 ? cosLat : 1e-6;
    const dy = (b[0] - a[0]) * METERS_PER_DEG_LAT;
    const dx = (b[1] - a[1]) * METERS_PER_DEG_LAT * safeCos;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (-dy / len) * safeBuffer;
    const oy = (dx / len) * safeBuffer;

    left.push([
      pts[i][0] + oy / METERS_PER_DEG_LAT,
      pts[i][1] + ox / (METERS_PER_DEG_LAT * safeCos),
    ]);
    right.push([
      pts[i][0] - oy / METERS_PER_DEG_LAT,
      pts[i][1] - ox / (METERS_PER_DEG_LAT * safeCos),
    ]);
  }

  const ring = [...left, ...right.reverse(), left[0]].map(([la, lo]) => [
    lo,
    la,
  ]);
  return {
    type: "Polygon",
    coordinates: [ring],
  };
}

function resolveZoneExtrusionGeometry(
  zone: Zone,
): GeoJSON.Polygon | GeoJSON.MultiPolygon | null {
  const geometry = zone?.geometry;
  if (!geometry) {
    return null;
  }

  if (geometry.type === "Polygon" || geometry.type === "MultiPolygon") {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
      return null;
    }
    return geometry;
  }

  if (geometry.type === "Point") {
    const [lon, lat] = geometry.coordinates ?? [];
    if (!isFiniteCoord(lon, lat)) {
      return null;
    }
    const radiusM = zone.properties?.radius_m ?? DEFAULT_CIRCLE_RADIUS_M;
    return circleToPolygon(lon, lat, radiusM);
  }

  const bufferM = zone.properties?.buffer_m ?? DEFAULT_CORRIDOR_BUFFER_M;

  if (geometry.type === "LineString") {
    return corridorToPolygon(geometry.coordinates, bufferM);
  }

  if (geometry.type === "MultiLineString") {
    const polygons = (geometry.coordinates ?? [])
      .map((line) => corridorToPolygon(line, bufferM))
      .filter((poly): poly is GeoJSON.Polygon => poly !== null);

    if (polygons.length === 0) {
      return null;
    }
    return {
      type: "MultiPolygon",
      coordinates: polygons.map((poly) => poly.coordinates),
    };
  }

  return null;
}

/**
 * Project any domain `Zone` (polygon, circle, or corridor) into a `GeoJsonZoneInput` for 2D/3D extrusion layers.
 */
export function zoneToExtrusionInput(
  zone: Zone,
  options?: ZoneExtrusionOptions,
): GeoJsonZoneInput | null {
  const geometry = resolveZoneExtrusionGeometry(zone);
  if (!geometry) {
    return null;
  }

  return {
    id: zone.id,
    name: zone.name,
    color: options?.colorOverride ?? visibleZoneColor(zone.color),
    height: options?.height ?? DEFAULT_EXTRUSION_HEIGHT,
    baseHeight: options?.baseHeight ?? DEFAULT_EXTRUSION_BASE_HEIGHT,
    geometry,
    properties: zone.properties,
  };
}

/**
 * Compute combined Mapbox `fitBounds` bounds `[[minLon, minLat], [maxLon, maxLat]]` for a list of zones.
 */
export function computeZonesBounds(
  zones: Zone[],
): [[number, number], [number, number]] | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  const extendCoord = (coord: number[]) => {
    if (Array.isArray(coord) && isFiniteCoord(coord[0], coord[1])) {
      minLon = Math.min(minLon, coord[0]);
      minLat = Math.min(minLat, coord[1]);
      maxLon = Math.max(maxLon, coord[0]);
      maxLat = Math.max(maxLat, coord[1]);
    }
  };

  const extendRings = (rings: number[][][]) => {
    for (const ring of rings) {
      if (Array.isArray(ring)) {
        for (const coord of ring) {
          extendCoord(coord);
        }
      }
    }
  };

  for (const zone of zones ?? []) {
    const extruded = resolveZoneExtrusionGeometry(zone);
    if (extruded) {
      if (extruded.type === "Polygon") {
        extendRings(extruded.coordinates);
      } else {
        for (const polyCoords of extruded.coordinates) {
          extendRings(polyCoords);
        }
      }
      continue;
    }

    const geom = zone?.geometry;
    if (!geom) {
      continue;
    }
    if (geom.type === "LineString") {
      for (const coord of geom.coordinates ?? []) {
        extendCoord(coord);
      }
    } else if (geom.type === "MultiLineString") {
      for (const line of geom.coordinates ?? []) {
        for (const coord of line ?? []) {
          extendCoord(coord);
        }
      }
    }
  }

  if (!Number.isFinite(minLon)) {
    return null;
  }

  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

/**
 * Format a zone kind identifier into its Spanish UI label.
 */
export function formatZoneKindLabel(kind: string): string {
  return Object.hasOwn(ZONE_KIND_LABELS, kind)
    ? ZONE_KIND_LABELS[kind]
    : kind;
}
