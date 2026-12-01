import type { MapboxMap, MapRef } from "react-map-gl";

/**
 * Safely unwrap the underlying Mapbox GL `Map` instance from a `react-map-gl` `MapRef`.
 */
export function resolveMapInstance(
  mapRef: MapRef | undefined | null,
): MapboxMap | null {
  if (!mapRef) {
    return null;
  }
  if (typeof mapRef.getMap === "function") {
    return mapRef.getMap();
  }
  return mapRef as unknown as MapboxMap;
}
