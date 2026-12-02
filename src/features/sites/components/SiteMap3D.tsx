import { useEffect, useMemo, useRef } from "react";
import { Layer, Source, useMap, type MapboxMap, type MapMouseEvent } from "react-map-gl";
import { Icon3dCubeSphere, IconMap } from "@tabler/icons-react";
import {
  BaseMap,
  GeoJsonExtrusionLayer,
  resolveMapInstance,
  type GeoJsonZoneInput,
} from "@/components/baseMap";
import { computeZonesBounds, zoneToExtrusionInput } from "@/features/zones";
import type { SiteLayersConfig, SitePin, SiteZone } from "../types/site.types";

const ACTIVE_SOURCE_ID = "site-zones-active-source";
const ACTIVE_LAYER_ID = "site-zones-active-layer";
const ACTIVE_OUTLINE_LAYER_ID = "site-zones-active-layer-outline";

const INACTIVE_SOURCE_ID = "site-zones-inactive-source";
const INACTIVE_LAYER_ID = "site-zones-inactive-layer";
const INACTIVE_OUTLINE_LAYER_ID = "site-zones-inactive-layer-outline";

const PINS_SOURCE_ID = "site-pins-source";
const PINS_LAYER_ID = "site-pins-layer";

const INTERACTIVE_SITE_LAYERS = [
  ACTIVE_LAYER_ID,
  ACTIVE_OUTLINE_LAYER_ID,
  INACTIVE_LAYER_ID,
  INACTIVE_OUTLINE_LAYER_ID,
];

/** Props for `SiteMap3D`. */
export interface SiteMap3DProps {
  siteId: number;
  zones: SiteZone[];
  layers: SiteLayersConfig;
  pins?: SitePin[];
  is3D: boolean;
  onToggle3D: () => void;
  onToggleZone: (zoneId: string) => void;
  disabled?: boolean;
}

interface SiteMapBridgeProps {
  siteId: number;
  zones: SiteZone[];
  onToggleZone: (zoneId: string) => void;
  disabled: boolean;
}

/** Check whether a site zone is currently active given category toggles and exclusions. */
function isSiteZoneActive(
  zone: SiteZone,
  layers: SiteLayersConfig,
): boolean {
  const categoryEnabled = layers.categories?.[zone.category] ?? true;
  const excluded = layers.excluded_zone_ids?.includes(zone.id) ?? false;
  return categoryEnabled && !excluded;
}

function SiteMapBridge({
  siteId,
  zones,
  onToggleZone,
  disabled,
}: SiteMapBridgeProps) {
  const maps = useMap();
  const map: MapboxMap | null = resolveMapInstance(maps.current);

  const fittedSiteIdRef = useRef<number | null>(null);
  const fittedWithZonesRef = useRef(false);

  useEffect(() => {
    if (fittedSiteIdRef.current !== siteId) {
      fittedSiteIdRef.current = siteId;
      fittedWithZonesRef.current = false;
    }

    if (!map || typeof map.fitBounds !== "function") {
      return;
    }

    if (fittedWithZonesRef.current || zones.length === 0) {
      return;
    }

    const bounds = computeZonesBounds(zones);
    if (!bounds) {
      return;
    }

    fittedWithZonesRef.current = true;
    try {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 });
    } catch {
      // Ignore transient map state transitions during unmount or style reload.
    }
  }, [map, siteId, zones]);

  useEffect(() => {
    if (!map) {
      return;
    }

    const canvas = map.getCanvas?.();

    const handleClick = (event: MapMouseEvent) => {
      if (disabled || typeof map.queryRenderedFeatures !== "function") {
        return;
      }
      try {
        const features = map.queryRenderedFeatures(event.point, {
          layers: INTERACTIVE_SITE_LAYERS,
        });
        if (!features.length) {
          return;
        }
        const rawId = features[0]?.properties?.id ?? features[0]?.id;
        if (rawId !== undefined && rawId !== null) {
          onToggleZone(String(rawId));
        }
      } catch {
        // Ignore query failures while layers are initializing.
      }
    };

    const handleMouseEnter = () => {
      if (canvas && !disabled) {
        canvas.style.cursor = "pointer";
      }
    };

    const handleMouseLeave = () => {
      if (canvas) {
        canvas.style.cursor = "";
      }
    };

    map.on("click", handleClick);
    for (const layerId of INTERACTIVE_SITE_LAYERS) {
      map.on("mouseenter", layerId, handleMouseEnter);
      map.on("mouseleave", layerId, handleMouseLeave);
    }

    return () => {
      map.off("click", handleClick);
      for (const layerId of INTERACTIVE_SITE_LAYERS) {
        map.off("mouseenter", layerId, handleMouseEnter);
        map.off("mouseleave", layerId, handleMouseLeave);
      }
      if (canvas) {
        canvas.style.cursor = "";
      }
    };
  }, [map, disabled, onToggleZone]);

  return null;
}

/**
 * Interactive 2D/3D Mapbox view for a site's zones and radar pins.
 * Active `MODULO` zones render in `#ef4444` (others `#3b82f6`) at 120 m,
 * inactive zones render in `#64748b` at 40 m with reduced opacity, and radar pins render in `#fbbf24`.
 */
export function SiteMap3D({
  siteId,
  zones,
  layers,
  pins = [],
  is3D,
  onToggle3D,
  onToggleZone,
  disabled = false,
}: SiteMap3DProps) {
  const { activeExtrusions, inactiveExtrusions } = useMemo(() => {
    const active: GeoJsonZoneInput[] = [];
    const inactive: GeoJsonZoneInput[] = [];

    for (const zone of zones) {
      const isActive = isSiteZoneActive(zone, layers);
      const projected = zoneToExtrusionInput(zone, {
        colorOverride: isActive
          ? zone.category === "MODULO"
            ? "#ef4444"
            : "#3b82f6"
          : "#64748b",
        height: isActive ? 120 : 40,
      });
      if (!projected) {
        continue;
      }
      if (isActive) {
        active.push(projected);
      } else {
        inactive.push(projected);
      }
    }

    return { activeExtrusions: active, inactiveExtrusions: inactive };
  }, [zones, layers]);

  const pinsData = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
    pins.forEach((pin, index) => {
      if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lon)) {
        return;
      }
      features.push({
        type: "Feature",
        id: index,
        geometry: {
          type: "Point",
          coordinates: [pin.lon, pin.lat],
        },
        properties: {
          name: pin.name ?? pin.type ?? "pin",
          type: pin.type ?? "",
          estimated: Boolean(pin.estimated),
          median_error_m: pin.median_error_m ?? null,
          points: pin.points ?? null,
        },
      });
    });

    return {
      type: "FeatureCollection",
      features,
    };
  }, [pins]);

  return (
    <div className="relative h-[400px] w-full overflow-hidden rounded-xl border border-border bg-foreground">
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
          {activeExtrusions.length}/{zones.length} activas
        </span>
      </div>

      <BaseMap enable3DTerrain={is3D}>
        <SiteMapBridge
          siteId={siteId}
          zones={zones}
          onToggleZone={onToggleZone}
          disabled={disabled}
        />

        <GeoJsonExtrusionLayer
          sourceId={INACTIVE_SOURCE_ID}
          layerId={INACTIVE_LAYER_ID}
          zones={inactiveExtrusions}
          extrude={is3D}
          opacity={0.14}
          defaultColor="#64748b"
        />

        <GeoJsonExtrusionLayer
          sourceId={ACTIVE_SOURCE_ID}
          layerId={ACTIVE_LAYER_ID}
          zones={activeExtrusions}
          extrude={is3D}
          opacity={0.45}
          defaultColor="#3b82f6"
        />

        <Source id={PINS_SOURCE_ID} type="geojson" data={pinsData}>
          <Layer
            id={PINS_LAYER_ID}
            type="circle"
            paint={{
              "circle-radius": 7,
              "circle-color": "#fbbf24",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#ffffff",
            }}
          />
        </Source>
      </BaseMap>
    </div>
  );
}
