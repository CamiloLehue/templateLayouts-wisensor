import { memo, useMemo } from "react";
import { Layer, Source } from "react-map-gl";
import { buildHeatmapFeatureCollection } from "../libs/geoJsonBuilders";
import type { HeatmapLayerProps } from "../types";

/**
 * Renders a Mapbox GPU `heatmap` layer from weighted geographic points
 * using an oceanic-to-thermal density color ramp.
 */
const HeatmapLayer: React.FC<HeatmapLayerProps> = ({
  points,
  sourceId = "heatmap-source",
  layerId = "heatmap-layer",
  intensity = 1,
  radius = 24,
  opacity = 0.85,
  maxZoom = 18,
  beforeId,
}) => {
  const data = useMemo(() => buildHeatmapFeatureCollection(points), [points]);

  return (
    <Source id={sourceId} type="geojson" data={data}>
      <Layer
        id={layerId}
        type="heatmap"
        maxzoom={maxZoom}
        beforeId={beforeId}
        paint={{
          "heatmap-weight": ["coalesce", ["get", "weight"], 1],
          "heatmap-intensity": intensity,
          "heatmap-radius": radius,
          "heatmap-opacity": opacity,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0,
            "rgba(0, 0, 0, 0)",
            0.2,
            "rgba(6, 182, 212, 0.55)",
            0.4,
            "rgba(16, 185, 129, 0.75)",
            0.65,
            "rgba(245, 158, 11, 0.85)",
            0.85,
            "rgba(239, 68, 68, 0.95)",
            1,
            "rgba(225, 29, 72, 1)",
          ],
        }}
      />
    </Source>
  );
};

export default memo(HeatmapLayer);
