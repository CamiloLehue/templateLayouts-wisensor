import { useEffect, useMemo } from "react";
import { Layer, Source, useMap } from "react-map-gl";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  HeatmapLayer,
  Terrain3DLayer,
} from "@/components/baseMap";
import { zoneToExtrusionInput, type Zone } from "@/features/zones";
import { colorFor } from "@/utils/format";
import type { GeoDensityResponse, GeoSampleResponse } from "../types/workspace.types";

function FitDensityBounds({
  density,
  sample,
}: {
  density: GeoDensityResponse | null;
  sample: GeoSampleResponse | null;
}) {
  const { current: map } = useMap();

  useEffect(() => {
    if (!map) return;
    const ext = density?.extent;
    if (
      ext &&
      Number.isFinite(ext.min_lat) &&
      Number.isFinite(ext.max_lat) &&
      Number.isFinite(ext.min_lon) &&
      Number.isFinite(ext.max_lon)
    ) {
      map.fitBounds(
        [
          [ext.min_lon, ext.min_lat],
          [ext.max_lon, ext.max_lat],
        ],
        { padding: 48, maxZoom: 14, duration: 500 },
      );
      return;
    }

    const first = sample?.points?.[0];
    if (first && Number.isFinite(first.lat) && Number.isFinite(first.lon)) {
      map.flyTo({ center: [first.lon, first.lat], zoom: 13, duration: 500 });
    }
  }, [map, density?.extent, sample]);

  return null;
}

export type GeoMapLayerMode = "heatmap" | "extrusion" | "points";

export interface DensityMap3DProps {
  density: GeoDensityResponse | null;
  sample: GeoSampleResponse | null;
  zones: Zone[];
  layerMode: GeoMapLayerMode;
}

function heatHex(value: number, max: number): string {
  const ratio = Math.pow(Math.max(0, value) / Math.max(1, max), 0.45);
  if (ratio >= 0.85) return "#e11d48";
  if (ratio >= 0.65) return "#ef4444";
  if (ratio >= 0.4) return "#f59e0b";
  if (ratio >= 0.2) return "#10b981";
  return "#06b6d4";
}

/**
 * 3D Mapbox density visualization supporting GPU `HeatmapLayer`, 3D extruded density grid cells,
 * sampled entity points, and 3D `fill-extrusion` zone overlays.
 */
export function DensityMap3D({
  density,
  sample,
  zones,
  layerMode,
}: DensityMap3DProps) {
  const maxN = useMemo(() => {
    if (!density?.cells?.length) return 1;
    return Math.max(1, ...density.cells.map((c) => c[2]));
  }, [density]);

  const heatmapPoints = useMemo(() => {
    if (!density?.cells?.length) return [];
    return density.cells.slice(0, 6000).map(([lat, lon, count]) => ({
      lat,
      lon,
      weight: Math.max(0.1, count / maxN),
    }));
  }, [density, maxN]);

  const extrusionCells = useMemo(() => {
    if (!density?.cells?.length || !density.cell_deg) return [];
    const half = density.cell_deg / 2;
    return density.cells.slice(0, 4000).map(([lat, lon, count], idx) => ({
      id: `cell-${idx}`,
      name: `${count} pts`,
      color: heatHex(count, maxN),
      height: Math.max(40, Math.round((count / maxN) * 900)),
      baseHeight: 0,
      geometry: {
        type: "Polygon" as const,
        coordinates: [
          [
            [lon - half, lat - half],
            [lon + half, lat - half],
            [lon + half, lat + half],
            [lon - half, lat + half],
            [lon - half, lat - half],
          ],
        ],
      },
    }));
  }, [density, maxN]);

  const sampleGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    const pts = sample?.points ?? [];
    return {
      type: "FeatureCollection",
      features: pts.map((p, idx) => ({
        type: "Feature",
        id: idx,
        geometry: {
          type: "Point",
          coordinates: [p.lon, p.lat],
        },
        properties: {
          entity: p.entity ?? "track",
          color: colorFor(p.entity ?? "x"),
        },
      })),
    };
  }, [sample]);

  const zoneInputs = useMemo(
    () =>
      zones
        .map((z) => zoneToExtrusionInput(z))
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [zones],
  );

  const initialCenter = useMemo(() => {
    const ext = density?.extent;
    if (ext) {
      return {
        latitude: (ext.min_lat + ext.max_lat) / 2,
        longitude: (ext.min_lon + ext.max_lon) / 2,
      };
    }
    const firstPt = sample?.points?.[0];
    if (firstPt) {
      return { latitude: firstPt.lat, longitude: firstPt.lon };
    }
    return undefined;
  }, [density, sample]);

  return (
    <div className="h-[440px] w-full overflow-hidden rounded-xl border border-border">
      <BaseMap initialCenter={initialCenter} initialZoom={12} enable3DTerrain>
        <Terrain3DLayer />
        <FitDensityBounds density={density} sample={sample} />

        {layerMode === "heatmap" && heatmapPoints.length > 0 && (
          <HeatmapLayer
            points={heatmapPoints}
            sourceId="geo-density-heat-src"
            layerId="geo-density-heat-layer"
            intensity={1.35}
            radius={28}
          />
        )}

        {layerMode === "extrusion" && extrusionCells.length > 0 && (
          <GeoJsonExtrusionLayer
            zones={extrusionCells}
            sourceId="geo-density-cells-src"
            layerId="geo-density-cells-layer"
            extrude
            opacity={0.78}
            outlineWidth={0.5}
          />
        )}

        {layerMode === "points" && sampleGeoJson.features.length > 0 && (
          <Source id="geo-sample-pts-src" type="geojson" data={sampleGeoJson}>
            <Layer
              id="geo-sample-pts-layer"
              type="circle"
              paint={{
                "circle-radius": 3.5,
                "circle-color": ["coalesce", ["get", "color"], "#38bdf8"],
                "circle-opacity": 0.85,
              }}
            />
          </Source>
        )}

        {zoneInputs.length > 0 && (
          <GeoJsonExtrusionLayer
            zones={zoneInputs}
            sourceId="geo-zones-src"
            layerId="geo-zones-layer"
            extrude
            opacity={0.38}
          />
        )}
      </BaseMap>
    </div>
  );
}
