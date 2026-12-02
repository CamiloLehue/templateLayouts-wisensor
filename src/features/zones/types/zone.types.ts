/** Supported geometric zone classifications in the analyzer domain. */
export type ZoneKind = "polygon" | "circle" | "corridor";

/** Supported GeoJSON geometries for persisted and draft zones. */
export type ZoneGeometry =
  | GeoJSON.Polygon
  | GeoJSON.MultiPolygon
  | GeoJSON.Point
  | GeoJSON.LineString
  | GeoJSON.MultiLineString;

/** Arbitrary metadata and geometric parameters attached to a zone. */
export interface ZoneProperties {
  radius_m?: number;
  buffer_m?: number;
  centro_id?: number | string;
  categoria?: string;
  [key: string]: unknown;
}

/** Geographic zone returned by the analyzer backend (`/zones`). */
export interface Zone {
  id: string;
  name: string;
  color: string;
  kind: ZoneKind | string;
  geometry: ZoneGeometry;
  properties?: ZoneProperties;
}

/** Payload required to create a zone via `POST /zones`. */
export interface ZoneCreateInput {
  name: string;
  color: string;
  geometry: ZoneGeometry;
  properties?: ZoneProperties;
}

/** Partial payload accepted by `PUT /zones/:id`. */
export type ZoneUpdateInput = Partial<ZoneCreateInput>;

/** Summary returned by `POST /zones/bulk-delete`. */
export interface ZonesBulkDeleteResult {
  deleted: number;
}

/** Summary returned by `/zones/import` and `/zones/import-json`. */
export interface ZonesImportResult {
  imported?: number;
  updated?: number;
  total?: number;
  [key: string]: unknown;
}
