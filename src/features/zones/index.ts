export type {
  Zone,
  ZoneCreateInput,
  ZoneGeometry,
  ZoneKind,
  ZoneProperties,
  ZonesBulkDeleteResult,
  ZonesImportResult,
  ZoneUpdateInput,
} from "./types/zone.types";

export {
  circleToPolygon,
  computeZonesBounds,
  corridorToPolygon,
  formatZoneKindLabel,
  visibleZoneColor,
  zoneMatches,
  zoneToExtrusionInput,
  type ZoneExtrusionOptions,
} from "./libs/zoneGeometry";

export { ZONES_QUERY_KEY, zonesService } from "./services/zones.service";

export {
  useBulkDeleteZones,
  useCreateZone,
  useDeleteZone,
  useExportZones,
  useImportZonesFile,
  useImportZonesJson,
  useUpdateZone,
  useZonesList,
  type ImportZonesFileVariables,
  type ImportZonesJsonVariables,
  type UpdateZoneVariables,
} from "./hooks/useZones";
