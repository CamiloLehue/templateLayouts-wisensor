import { memo, useEffect } from "react";
import { useMap } from "react-map-gl";
import { resolveMapInstance } from "../libs/mapInstance";
import type { Terrain3DLayerProps } from "../types";

const DEM_SOURCE_URL = "mapbox://mapbox.mapbox-terrain-dem-v1";
const SKY_LAYER_ID = "sky-atmosphere";

/**
 * Activates Mapbox DEM 3D terrain relief and an atmospheric sky layer on the host map.
 * Re-applies terrain automatically whenever the map style reloads, and disables it when `enabled` is false.
 */
const Terrain3DLayer: React.FC<Terrain3DLayerProps> = ({
  enabled = true,
  sourceId = "mapbox-dem",
  exaggeration = 1.5,
  enableSky = true,
}) => {
  const maps = useMap();
  const map = resolveMapInstance(maps.current);

  useEffect(() => {
    if (!map) {
      return;
    }

    const clearTerrain = () => {
      try {
        const styleLoaded =
          typeof map.isStyleLoaded !== "function" || map.isStyleLoaded();
        if (!styleLoaded) {
          return;
        }
        if (typeof map.getTerrain !== "function" || map.getTerrain()) {
          map.setTerrain(null);
        }
        if (map.getLayer(SKY_LAYER_ID)) {
          map.removeLayer(SKY_LAYER_ID);
        }
      } catch {
        // Ignore transient style-transition errors when map/style is tearing down.
      }
    };

    const applyTerrain = () => {
      try {
        if (enabled) {
          if (!map.getSource(sourceId)) {
            map.addSource(sourceId, {
              type: "raster-dem",
              url: DEM_SOURCE_URL,
              tileSize: 512,
              maxzoom: 14,
            });
          }

          map.setTerrain({ source: sourceId, exaggeration });

          if (enableSky && !map.getLayer(SKY_LAYER_ID)) {
            map.addLayer({
              id: SKY_LAYER_ID,
              type: "sky",
              paint: {
                "sky-type": "atmosphere",
                "sky-atmosphere-sun": [0.0, 0.0],
                "sky-atmosphere-sun-intensity": 15,
              },
            });
          } else if (!enableSky && map.getLayer(SKY_LAYER_ID)) {
            map.removeLayer(SKY_LAYER_ID);
          }
        } else {
          clearTerrain();
        }
      } catch {
        // Ignore transient style-transition errors when map/style is tearing down.
      }
    };

    const styleReady =
      typeof map.isStyleLoaded !== "function" || map.isStyleLoaded();
    if (styleReady) {
      applyTerrain();
    }

    map.on("style.load", applyTerrain);

    return () => {
      map.off("style.load", applyTerrain);
      if (enabled) {
        clearTerrain();
      }
    };
  }, [map, enabled, sourceId, exaggeration, enableSky]);

  return null;
};

export default memo(Terrain3DLayer);
