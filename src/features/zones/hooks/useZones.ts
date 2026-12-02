import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ZONES_QUERY_KEY, zonesService } from "../services/zones.service";
import type {
  Zone,
  ZoneCreateInput,
  ZonesBulkDeleteResult,
  ZonesImportResult,
  ZoneUpdateInput,
} from "../types/zone.types";

/** Variables for `useUpdateZone`. */
export interface UpdateZoneVariables {
  id: string;
  payload: ZoneUpdateInput;
}

/** Variables for `useImportZonesFile`. */
export interface ImportZonesFileVariables {
  file: File;
  replace?: boolean;
}

/** Variables for `useImportZonesJson`. */
export interface ImportZonesJsonVariables {
  geojson: unknown;
  replace?: boolean;
}

function triggerGeoJsonDownload(
  fc: GeoJSON.FeatureCollection,
  filename = "zonas.geojson",
): void {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return;
  }
  const blob = new Blob([JSON.stringify(fc, null, 2)], {
    type: "application/geo+json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  if (typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}

function useZoneMutation<TData, TVariables>(
  mutationFn: (variables: TVariables) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation<TData, Error, TVariables>({
    mutationFn,
    onSuccess: () => {
      return queryClient.invalidateQueries({ queryKey: ZONES_QUERY_KEY });
    },
  });
}

/** Query hook that fetches and caches the geographic zones list. */
export function useZonesList() {
  return useQuery<Zone[]>({
    queryKey: ZONES_QUERY_KEY,
    queryFn: ({ signal }) => zonesService.list(signal),
  });
}

/** Mutation hook to create a geographic zone and invalidate the zones cache. */
export function useCreateZone() {
  return useZoneMutation<Zone, ZoneCreateInput>((payload) =>
    zonesService.create(payload),
  );
}

/** Mutation hook to update a geographic zone and invalidate the zones cache. */
export function useUpdateZone() {
  return useZoneMutation<Zone, UpdateZoneVariables>(({ id, payload }) =>
    zonesService.update(id, payload),
  );
}

/** Mutation hook to delete a geographic zone and invalidate the zones cache. */
export function useDeleteZone() {
  return useZoneMutation<{ ok: boolean }, string>((id) =>
    zonesService.remove(id),
  );
}

/** Mutation hook to bulk-delete geographic zones and invalidate the zones cache. */
export function useBulkDeleteZones() {
  return useZoneMutation<ZonesBulkDeleteResult, string[]>((ids) =>
    zonesService.bulkDelete(ids),
  );
}

/** Mutation hook to import zones from a GeoJSON/JSON file and invalidate the zones cache. */
export function useImportZonesFile() {
  return useZoneMutation<ZonesImportResult, ImportZonesFileVariables>(
    ({ file, replace }) => zonesService.importFile(file, replace),
  );
}

/** Mutation hook to import zones from an inline GeoJSON object and invalidate the zones cache. */
export function useImportZonesJson() {
  return useZoneMutation<ZonesImportResult, ImportZonesJsonVariables>(
    ({ geojson, replace }) => zonesService.importJson(geojson, replace),
  );
}

/** Mutation hook to export all zones, trigger a `zonas.geojson` download, and return the FeatureCollection. */
export function useExportZones() {
  return useMutation<GeoJSON.FeatureCollection, Error, void>({
    mutationFn: async () => {
      const fc = await zonesService.exportGeoJson();
      triggerGeoJsonDownload(fc);
      return fc;
    },
  });
}
