import type { ReactNode, RefObject } from "react";
import type { MapRef } from "react-map-gl";

/** All map style keys supported by `BaseMap` and `LayerSelector`. */
export type MapLayer =
  | "street"
  | "dark"
  | "satellite"
  | "smooth"
  | "light"
  | "outdoors"
  | "navigation_day"
  | "navigation_night"
  | "terrain"
  | "blueprint"
  | "standard"
  | "traffic_day"
  | "traffic_night"
  | "blank"
  | "streets_v11"
  | "light_v10"
  | "dark_v10"
  | "emerald"
  | "pencil"
  | "terminal"
  | "decimal"
  | "mineral"
  | "north_star"
  | "ice_cream"
  | "moonlight"
  | "odyssey"
  | "bubble"
  | "navigation_guidance_day"
  | "navigation_guidance_night";

export interface MapLayerConfig {
  name: string;
  icon: ReactNode;
  style: string;
}

export interface MapCenter {
  longitude: number;
  latitude: number;
}

/** Optional 3D terrain configuration for Mapbox GL maps. */
export interface BaseMap3DOptions {
  enable3DTerrain?: boolean;
  exaggeration?: number;
  enableSky?: boolean;
}

export interface BaseMapProps {
  children?: ReactNode;
  initialCenter?: MapCenter;
  initialZoom?: number;
  onMapRef?: (ref: MapRef | null) => void;
  /** Enables Mapbox DEM 3D terrain and atmospheric sky layer (default `false`). */
  enable3DTerrain?: boolean;
}

export interface CustomZoomControlProps {
  mapRef: RefObject<MapRef | null>;
}

export interface ViewControlsProps {
  mapRef: RefObject<MapRef | null>;
  initialCenter: MapCenter;
  initialZoom: number;
}

export interface LayerSelectorProps {
  selectedLayer: MapLayer;
  onLayerChange: (layer: MapLayer) => void;
  mapLayers: Record<MapLayer, MapLayerConfig>;
}

/** Input polygon or multipolygon zone for 2D/3D GeoJSON extrusion layers. */
export interface GeoJsonZoneInput {
  id: string | number;
  name?: string;
  color?: string;
  height?: number;
  baseHeight?: number;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  properties?: Record<string, unknown>;
}

export type GeoJsonPolygonZone = GeoJsonZoneInput;

export interface ZoneFeatureProperties {
  id: string | number;
  name: string;
  color: string;
  height: number;
  baseHeight: number;
  [key: string]: unknown;
}

/** Single geographic sample along a track trajectory. */
export interface TrackGeoPoint {
  lat: number;
  lon: number;
  speed?: number;
  bearing?: number;
  timestamp?: number | string;
}

/** Track trajectory input item keyed for deterministic coloring. */
export interface TrackPathItem {
  key: string | number;
  label?: string;
  color?: string;
  points: TrackGeoPoint[];
}

export interface TrackPathFeatureProperties {
  key: string | number;
  label: string;
  color: string;
  pointCount: number;
}

export interface TrackHeadFeatureProperties {
  key: string | number;
  label: string;
  color: string;
  speed?: number;
  bearing?: number;
}

export type TrackPathFeature = GeoJSON.Feature<
  GeoJSON.LineString,
  TrackPathFeatureProperties
>;

/** Weighted geographic sample for GPU heatmap rendering. */
export interface HeatmapPointInput {
  lat: number;
  lon: number;
  weight?: number;
}

export type HeatmapPoint = HeatmapPointInput;

export interface HeatmapFeatureProperties {
  weight: number;
}

export interface Terrain3DLayerProps {
  enabled?: boolean;
  sourceId?: string;
  exaggeration?: number;
  enableSky?: boolean;
}

export interface GeoJsonExtrusionLayerProps {
  zones: GeoJsonZoneInput[];
  sourceId?: string;
  layerId?: string;
  extrude?: boolean;
  opacity?: number;
  defaultColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  beforeId?: string;
}

export interface TrackPath3DLayerProps {
  tracks: TrackPathItem[];
  sourceId?: string;
  headSourceId?: string;
  lineLayerId?: string;
  headLayerId?: string;
  lineWidth?: number;
  lineOpacity?: number;
  headRadius?: number;
  showHeads?: boolean;
  onTrackClick?: (trackKey: string | number) => void;
  onSelectTrack?: (trackKey: string | number) => void;
  beforeId?: string;
}

export interface HeatmapLayerProps {
  points: HeatmapPointInput[];
  sourceId?: string;
  layerId?: string;
  intensity?: number;
  radius?: number;
  opacity?: number;
  maxZoom?: number;
  beforeId?: string;
}
