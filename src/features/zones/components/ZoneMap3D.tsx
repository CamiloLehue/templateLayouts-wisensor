import { useEffect, useMemo, useRef } from "react";
import { Layer, Source, useMap, type MapboxMap, type MapMouseEvent } from "react-map-gl";
import { Icon3dCubeSphere, IconMap } from "@tabler/icons-react";
import { BaseMap, GeoJsonExtrusionLayer, type GeoJsonZoneInput } from "@/components/baseMap";
import {
  circleToPolygon,
  computeZonesBounds,
  corridorToPolygon,
  visibleZoneColor,
  zoneToExtrusionInput,
} from "../libs/zoneGeometry";
import type { Zone, ZoneKind } from "../types/zone.types";

const EXTRUSION_SOURCE_ID = "zones-extrusion-source";
const EXTRUSION_LAYER_ID = "zones-extrusion-layer";
const EXTRUSION_OUTLINE_LAYER_ID = "zones-extrusion-layer-outline";
const INTERACTIVE_ZONE_LAYERS = [EXTRUSION_LAYER_ID, EXTRUSION_OUTLINE_LAYER_ID];

const EMPTY_FEATURE_COLLECTION: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** Geographic coordinate captured during interactive map drawing. */
export interface DraftPoint {
  lat: number;
  lon: number;
}

/** Props for `ZoneMap3D`. */
export interface ZoneMap3DProps {
  zones: Zone[];
  selectedId: string | null;
  onSelectZone: (id: string) => void;
  drawMode: ZoneKind | null;
  draftPoints: DraftPoint[];
  draftColor: string;
  draftRadiusM: number;
  draftBufferM: number;
  onAddDraftPoint: (pt: DraftPoint) => void;
  fitKey: number;
  is3D: boolean;
  onToggle3D: () => void;
}

interface ZoneMapBridgeProps {
  zones: Zone[];
  selectedId: string | null;
  fitKey: number;
  drawMode: ZoneKind | null;
  onSelectZone: (id: string) => void;
  onAddDraftPoint: (pt: DraftPoint) => void;
}

function ZoneMapBridge({
  zones,
  selectedId,
  fitKey,
  drawMode,
  onSelectZone,
  onAddDraftPoint,
}: ZoneMapBridgeProps) {
  const maps = useMap();
  const mapRef = maps.current;
  const map: MapboxMap | null = mapRef
    ? typeof mapRef.getMap === "function"
      ? mapRef.getMap()
      : (mapRef as unknown as MapboxMap)
    : null;

  const hasInitialFitRef = useRef(false);
  const prevFitTriggerRef = useRef<{
    fitKey: number;
    selectedId: string | null;
  } | null>(null);

  useEffect(() => {
    if (!map || typeof map.fitBounds !== "function") {
      return;
    }

    const prevTrigger = prevFitTriggerRef.current;
    const triggerChanged =
      prevTrigger === null ||
      prevTrigger.fitKey !== fitKey ||
      prevTrigger.selectedId !== selectedId;
    prevFitTriggerRef.current = { fitKey, selectedId };

    const needsInitialFit = !hasInitialFitRef.current && zones.length > 0;
    if (!triggerChanged && !needsInitialFit) {
      return;
    }

    const focused = selectedId
      ? zones.find((zone) => zone.id === selectedId)
      : undefined;
    const bounds = computeZonesBounds(focused ? [focused] : zones);
    if (!bounds) {
      return;
    }

    hasInitialFitRef.current = true;
    try {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 });
    } catch {
      // Ignore transient map state transitions during unmount or style reload.
    }
  }, [map, zones, fitKey, selectedId]);

  useEffect(() => {
    if (!map) {
      return;
    }

    const canvas = map.getCanvas?.();

    if (drawMode !== null) {
      if (canvas) {
        canvas.style.cursor = "crosshair";
      }

      const handleDrawClick = (event: MapMouseEvent) => {
        const lat = event?.lngLat?.lat;
        const lon = event?.lngLat?.lng;
        if (
          typeof lat === "number" &&
          typeof lon === "number" &&
          Number.isFinite(lat) &&
          Number.isFinite(lon)
        ) {
          onAddDraftPoint({ lat, lon });
        }
      };

      map.on("click", handleDrawClick);
      return () => {
        map.off("click", handleDrawClick);
        if (canvas) {
          canvas.style.cursor = "";
        }
      };
    }

    const handleSelectClick = (event: MapMouseEvent) => {
      if (typeof map.queryRenderedFeatures !== "function") {
        return;
      }
      try {
        const features = map.queryRenderedFeatures(event.point, {
          layers: INTERACTIVE_ZONE_LAYERS,
        });
        if (!features.length) {
          return;
        }
        const rawId = features[0]?.properties?.id ?? features[0]?.id;
        if (rawId !== undefined && rawId !== null) {
          onSelectZone(String(rawId));
        }
      } catch {
        // Ignore query failures if style/layers are not ready yet.
      }
    };

    const handleMouseEnter = () => {
      if (canvas) {
        canvas.style.cursor = "pointer";
      }
    };

    const handleMouseLeave = () => {
      if (canvas) {
        canvas.style.cursor = "";
      }
    };

    map.on("click", handleSelectClick);
    for (const layerId of INTERACTIVE_ZONE_LAYERS) {
      map.on("mouseenter", layerId, handleMouseEnter);
      map.on("mouseleave", layerId, handleMouseLeave);
    }

    return () => {
      map.off("click", handleSelectClick);
      for (const layerId of INTERACTIVE_ZONE_LAYERS) {
        map.off("mouseenter", layerId, handleMouseEnter);
        map.off("mouseleave", layerId, handleMouseLeave);
      }
      if (canvas) {
        canvas.style.cursor = "";
      }
    };
  }, [map, drawMode, onAddDraftPoint, onSelectZone]);

  return null;
}

/**
 * Interactive 2D/3D Mapbox map for rendering extruded geographic zones,
 * selecting zones on click, and drawing draft polygons, circles, and corridors.
 */
export function ZoneMap3D({
  zones,
  selectedId,
  onSelectZone,
  drawMode,
  draftPoints,
  draftColor,
  draftRadiusM,
  draftBufferM,
  onAddDraftPoint,
  fitKey,
  is3D,
  onToggle3D,
}: ZoneMap3DProps) {
  const extrusionZones = useMemo(
    () =>
      zones
        .map((zone) =>
          zoneToExtrusionInput(zone, {
            height: zone.id === selectedId ? 180 : 110,
          }),
        )
        .filter((item): item is GeoJsonZoneInput => item !== null),
    [zones, selectedId],
  );

  const safeDraftColor = visibleZoneColor(draftColor);

  const draftPointsData = useMemo<GeoJSON.FeatureCollection>(() => {
    if (drawMode === null || draftPoints.length === 0) {
      return EMPTY_FEATURE_COLLECTION;
    }
    return {
      type: "FeatureCollection",
      features: draftPoints.map((pt, index) => ({
        type: "Feature",
        id: index,
        geometry: {
          type: "Point",
          coordinates: [pt.lon, pt.lat],
        },
        properties: { index },
      })),
    };
  }, [drawMode, draftPoints]);

  const draftLineData = useMemo<GeoJSON.FeatureCollection>(() => {
    if (drawMode === null || draftPoints.length < 2) {
      return EMPTY_FEATURE_COLLECTION;
    }
    const coords = draftPoints.map((pt) => [pt.lon, pt.lat]);
    if (drawMode === "polygon") {
      const ring = coords.length >= 3 ? [...coords, coords[0]] : coords;
      return {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "LineString", coordinates: ring },
            properties: {},
          },
        ],
      };
    }
    if (drawMode === "corridor") {
      return {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "LineString", coordinates: coords },
            properties: {},
          },
        ],
      };
    }
    return EMPTY_FEATURE_COLLECTION;
  }, [drawMode, draftPoints]);

  const draftAreaData = useMemo<GeoJSON.FeatureCollection>(() => {
    if (drawMode === null || draftPoints.length === 0) {
      return EMPTY_FEATURE_COLLECTION;
    }
    let polygon: GeoJSON.Polygon | null = null;
    if (drawMode === "polygon" && draftPoints.length >= 3) {
      const coords = draftPoints.map((pt) => [pt.lon, pt.lat]);
      polygon = {
        type: "Polygon",
        coordinates: [[...coords, coords[0]]],
      };
    } else if (drawMode === "circle" && draftPoints.length >= 1) {
      polygon = circleToPolygon(
        draftPoints[0].lon,
        draftPoints[0].lat,
        draftRadiusM,
      );
    } else if (drawMode === "corridor" && draftPoints.length >= 2) {
      const coords = draftPoints.map((pt) => [pt.lon, pt.lat]);
      polygon = corridorToPolygon(coords, draftBufferM);
    }

    if (!polygon) {
      return EMPTY_FEATURE_COLLECTION;
    }
    return {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: polygon,
          properties: {},
        },
      ],
    };
  }, [drawMode, draftPoints, draftRadiusM, draftBufferM]);

  return (
    <div className="relative h-full min-h-[540px] w-full overflow-hidden rounded-xl border border-border bg-foreground">
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex items-center gap-2 rounded-lg border border-border bg-background/90 px-2.5 py-1.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={onToggle3D}
          aria-pressed={is3D}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-contrast px-2.5 py-1 text-xs font-medium text-contrast-100 transition hover:opacity-85"
        >
          {is3D ? <Icon3dCubeSphere size={15} /> : <IconMap size={15} />}
          <span>{is3D ? "Modo 3D" : "Modo 2D"}</span>
        </button>
        <span className="text-xs font-medium text-secondary">
          {extrusionZones.length}{" "}
          {extrusionZones.length === 1 ? "zona" : "zonas"}
        </span>
      </div>

      <BaseMap enable3DTerrain={is3D}>
        <ZoneMapBridge
          zones={zones}
          selectedId={selectedId}
          fitKey={fitKey}
          drawMode={drawMode}
          onSelectZone={onSelectZone}
          onAddDraftPoint={onAddDraftPoint}
        />

        <GeoJsonExtrusionLayer
          sourceId={EXTRUSION_SOURCE_ID}
          layerId={EXTRUSION_LAYER_ID}
          zones={extrusionZones}
          extrude={is3D}
          opacity={0.42}
        />

        <Source id="zone-draft-area-source" type="geojson" data={draftAreaData}>
          <Layer
            id="zone-draft-area-fill-layer"
            type="fill"
            paint={{
              "fill-color": safeDraftColor,
              "fill-opacity": 0.24,
            }}
          />
          <Layer
            id="zone-draft-area-outline-layer"
            type="line"
            paint={{
              "line-color": safeDraftColor,
              "line-width": 2,
              "line-dasharray": [3, 2],
            }}
          />
        </Source>

        <Source id="zone-draft-line-source" type="geojson" data={draftLineData}>
          <Layer
            id="zone-draft-line-layer"
            type="line"
            paint={{
              "line-color": safeDraftColor,
              "line-width": 2.5,
              "line-dasharray": [2, 2],
            }}
          />
        </Source>

        <Source
          id="zone-draft-points-source"
          type="geojson"
          data={draftPointsData}
        >
          <Layer
            id="zone-draft-points-layer"
            type="circle"
            paint={{
              "circle-radius": 5,
              "circle-color": safeDraftColor,
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>
      </BaseMap>
    </div>
  );
}
