import { colorFor } from "@/utils/format";
import type {
  GeoJsonZoneInput,
  HeatmapFeatureProperties,
  HeatmapPointInput,
  TrackGeoPoint,
  TrackHeadFeatureProperties,
  TrackPathFeatureProperties,
  TrackPathItem,
  ZoneFeatureProperties,
} from "../types";

const DEFAULT_ZONE_HEIGHT = 120;
const DEFAULT_ZONE_BASE_HEIGHT = 0;

function isValidLatLon(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon);
}

function getValidTrackPoints(points: TrackGeoPoint[]): TrackGeoPoint[] {
  return points.filter((p) => p != null && isValidLatLon(p.lat, p.lon));
}

/**
 * Convert polygon/multipolygon zone definitions into a typed GeoJSON FeatureCollection
 * suitable for 2D fill or 3D fill-extrusion Mapbox layers.
 */
export function buildZonesFeatureCollection(
  zones: GeoJsonZoneInput[],
): GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  ZoneFeatureProperties
> {
  const features: Array<
    GeoJSON.Feature<
      GeoJSON.Polygon | GeoJSON.MultiPolygon,
      ZoneFeatureProperties
    >
  > = [];

  for (const zone of zones) {
    if (
      !zone?.geometry ||
      (zone.geometry.type !== "Polygon" &&
        zone.geometry.type !== "MultiPolygon") ||
      !Array.isArray(zone.geometry.coordinates) ||
      zone.geometry.coordinates.length === 0
    ) {
      continue;
    }

    features.push({
      type: "Feature",
      id: zone.id,
      geometry: zone.geometry,
      properties: {
        ...(zone.properties ?? {}),
        id: zone.id,
        name: zone.name ?? String(zone.id),
        color: zone.color ?? colorFor(zone.id),
        height: zone.height ?? DEFAULT_ZONE_HEIGHT,
        baseHeight: zone.baseHeight ?? DEFAULT_ZONE_BASE_HEIGHT,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

/**
 * Convert track items into a GeoJSON LineString FeatureCollection in [lon, lat] order,
 * discarding tracks with fewer than 2 valid coordinate points.
 */
export function buildTracksFeatureCollection(
  tracks: TrackPathItem[],
): GeoJSON.FeatureCollection<GeoJSON.LineString, TrackPathFeatureProperties> {
  const features: Array<
    GeoJSON.Feature<GeoJSON.LineString, TrackPathFeatureProperties>
  > = [];

  for (const track of tracks) {
    const validPoints = getValidTrackPoints(track.points ?? []);
    if (validPoints.length < 2) {
      continue;
    }

    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: validPoints.map((p) => [p.lon, p.lat]),
      },
      properties: {
        key: track.key,
        label: track.label ?? String(track.key),
        color: track.color ?? colorFor(track.key),
        pointCount: validPoints.length,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

/**
 * Extract the latest valid point of each track as a GeoJSON Point FeatureCollection
 * carrying bearing, speed, label, and color metadata.
 */
export function buildTrackHeadsFeatureCollection(
  tracks: TrackPathItem[],
): GeoJSON.FeatureCollection<GeoJSON.Point, TrackHeadFeatureProperties> {
  const features: Array<
    GeoJSON.Feature<GeoJSON.Point, TrackHeadFeatureProperties>
  > = [];

  for (const track of tracks) {
    const validPoints = getValidTrackPoints(track.points ?? []);
    if (validPoints.length === 0) {
      continue;
    }

    const head = validPoints[validPoints.length - 1];
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [head.lon, head.lat],
      },
      properties: {
        key: track.key,
        label: track.label ?? String(track.key),
        color: track.color ?? colorFor(track.key),
        speed: head.speed,
        bearing: head.bearing,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

/**
 * Convert weighted lat/lon samples into a GeoJSON Point FeatureCollection
 * for Mapbox GPU heatmap layers, defaulting `weight` to 1.
 */
export function buildHeatmapFeatureCollection(
  points: HeatmapPointInput[],
): GeoJSON.FeatureCollection<GeoJSON.Point, HeatmapFeatureProperties> {
  const features: Array<
    GeoJSON.Feature<GeoJSON.Point, HeatmapFeatureProperties>
  > = [];

  for (const point of points) {
    if (!point || !isValidLatLon(point.lat, point.lon)) {
      continue;
    }

    const weight =
      point.weight !== undefined && Number.isFinite(point.weight)
        ? point.weight
        : 1;

    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [point.lon, point.lat],
      },
      properties: {
        weight,
      },
    });
  }

  return {
    type: "FeatureCollection",
    features,
  };
}
