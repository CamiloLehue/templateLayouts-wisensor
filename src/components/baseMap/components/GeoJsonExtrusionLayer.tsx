import { memo, useMemo } from "react";
import { Layer, Source } from "react-map-gl";
import { buildZonesFeatureCollection } from "../libs/geoJsonBuilders";
import type { GeoJsonExtrusionLayerProps } from "../types";

/**
 * Renders polygon/multipolygon zones as either 3D `fill-extrusion` volumes
 * or flat 2D `fill` regions with a crisp outline `line` layer.
 */
const GeoJsonExtrusionLayer: React.FC<GeoJsonExtrusionLayerProps> = ({
  zones,
  sourceId = "zones-extrusion-source",
  layerId = "zones-extrusion-layer",
  extrude = true,
  opacity = 0.55,
  defaultColor = "#3b82f6",
  outlineColor,
  outlineWidth = 1.5,
  beforeId,
}) => {
  const data = useMemo(() => buildZonesFeatureCollection(zones), [zones]);

  return (
    <Source id={sourceId} type="geojson" data={data}>
      {extrude ? (
        <Layer
          key="fill-extrusion"
          id={layerId}
          type="fill-extrusion"
          beforeId={beforeId}
          paint={{
            "fill-extrusion-color": ["coalesce", ["get", "color"], defaultColor],
            "fill-extrusion-height": ["coalesce", ["get", "height"], 120],
            "fill-extrusion-base": ["coalesce", ["get", "baseHeight"], 0],
            "fill-extrusion-opacity": opacity,
            "fill-extrusion-vertical-gradient": true,
          }}
        />
      ) : (
        <Layer
          key="fill"
          id={layerId}
          type="fill"
          beforeId={beforeId}
          paint={{
            "fill-color": ["coalesce", ["get", "color"], defaultColor],
            "fill-opacity": opacity,
          }}
        />
      )}

      <Layer
        id={`${layerId}-outline`}
        type="line"
        beforeId={beforeId}
        paint={{
          "line-color":
            outlineColor ?? ["coalesce", ["get", "color"], defaultColor],
          "line-width": outlineWidth,
        }}
      />
    </Source>
  );
};

export default memo(GeoJsonExtrusionLayer);
