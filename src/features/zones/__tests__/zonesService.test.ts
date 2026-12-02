import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  useBulkDeleteZones,
  useCreateZone,
  useDeleteZone,
  useExportZones,
  useImportZonesFile,
  useImportZonesJson,
  useUpdateZone,
  useZonesList,
} from "../hooks/useZones";
import { ZONES_QUERY_KEY, zonesService } from "../services/zones.service";
import type { Zone, ZoneCreateInput } from "../types/zone.types";

const sampleZone: Zone = {
  id: "zone-1",
  name: "Zona Norte",
  color: "#3b82f6",
  kind: "polygon",
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [-73.0, -41.5],
        [-72.9, -41.5],
        [-72.9, -41.4],
        [-73.0, -41.4],
        [-73.0, -41.5],
      ],
    ],
  },
  properties: { centro_id: 1 },
};

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      QueryClientProvider,
      { client: queryClient },
      children,
    );
  };
}

describe("zonesService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes the canonical TanStack Query key", () => {
    expect(ZONES_QUERY_KEY).toEqual(["zones"]);
  });

  it("list() requests GET /zones with optional AbortSignal", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce([sampleZone]);
    const controller = new AbortController();

    const zones = await zonesService.list(controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/zones", { signal: controller.signal });
    expect(zones).toEqual([sampleZone]);
  });

  it("create() posts ZoneCreateInput to /zones", async () => {
    const payload: ZoneCreateInput = {
      name: sampleZone.name,
      color: sampleZone.color,
      geometry: sampleZone.geometry,
      properties: sampleZone.properties,
    };
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(sampleZone);

    const created = await zonesService.create(payload);

    expect(postSpy).toHaveBeenCalledWith("/zones", payload);
    expect(created).toEqual(sampleZone);
  });

  it("update() puts partial payload to /zones/:id with URL encoding", async () => {
    const putSpy = vi
      .spyOn(analyzerHttp, "put")
      .mockResolvedValueOnce({ ...sampleZone, name: "Renombrada" });

    const updated = await zonesService.update("zone 1/a", {
      name: "Renombrada",
    });

    expect(putSpy).toHaveBeenCalledWith("/zones/zone%201%2Fa", {
      name: "Renombrada",
    });
    expect(updated.name).toBe("Renombrada");
  });

  it("remove() calls DELETE /zones/:id with URL encoding", async () => {
    const delSpy = vi
      .spyOn(analyzerHttp, "del")
      .mockResolvedValueOnce({ ok: true });

    const res = await zonesService.remove("zone/1");

    expect(delSpy).toHaveBeenCalledWith("/zones/zone%2F1");
    expect(res).toEqual({ ok: true });
  });

  it("bulkDelete() posts ids to /zones/bulk-delete", async () => {
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce({ deleted: 2 });

    const res = await zonesService.bulkDelete(["z1", "z2"]);

    expect(postSpy).toHaveBeenCalledWith("/zones/bulk-delete", {
      ids: ["z1", "z2"],
    });
    expect(res).toEqual({ deleted: 2 });
  });

  it("importFile() uploads FormData with file and optional replace param", async () => {
    const uploadSpy = vi
      .spyOn(analyzerHttp, "upload")
      .mockResolvedValue({ imported: 3 });
    const file = new File(['{"type":"FeatureCollection"}'], "zonas.geojson", {
      type: "application/geo+json",
    });

    await zonesService.importFile(file);
    expect(uploadSpy).toHaveBeenCalledTimes(1);
    const [path1, fd1, opts1] = uploadSpy.mock.calls[0];
    expect(path1).toBe("/zones/import");
    expect(fd1).toBeInstanceOf(FormData);
    expect(fd1.get("file")).toBe(file);
    expect(opts1).toEqual({ params: undefined });

    await zonesService.importFile(file, true);
    const [path2, fd2, opts2] = uploadSpy.mock.calls[1];
    expect(path2).toBe("/zones/import");
    expect(fd2.get("file")).toBe(file);
    expect(opts2).toEqual({ params: { replace: true } });
  });

  it("importJson() posts geojson and replace flag to /zones/import-json", async () => {
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce({ imported: 1, total: 1 });
    const fc = { type: "FeatureCollection", features: [] };

    const res = await zonesService.importJson(fc, true);

    expect(postSpy).toHaveBeenCalledWith("/zones/import-json", {
      geojson: fc,
      replace: true,
    });
    expect(res).toEqual({ imported: 1, total: 1 });
  });

  it("exportGeoJson() requests GET /zones/export", async () => {
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [],
    };
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValueOnce(fc);

    const res = await zonesService.exportGeoJson();

    expect(getSpy).toHaveBeenCalledWith("/zones/export");
    expect(res).toEqual(fc);
  });
});

describe("useZones hooks", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("useZonesList queries zonesService.list under ZONES_QUERY_KEY", async () => {
    const listSpy = vi
      .spyOn(zonesService, "list")
      .mockResolvedValueOnce([sampleZone]);

    const { result } = renderHook(() => useZonesList(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(listSpy).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual([sampleZone]);
    expect(queryClient.getQueryData(ZONES_QUERY_KEY)).toEqual([sampleZone]);
  });

  it("mutations invalidate ZONES_QUERY_KEY on success", async () => {
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    vi.spyOn(zonesService, "create").mockResolvedValueOnce(sampleZone);
    vi.spyOn(zonesService, "update").mockResolvedValueOnce(sampleZone);
    vi.spyOn(zonesService, "remove").mockResolvedValueOnce({ ok: true });
    vi.spyOn(zonesService, "bulkDelete").mockResolvedValueOnce({ deleted: 1 });
    vi.spyOn(zonesService, "importFile").mockResolvedValueOnce({ imported: 1 });
    vi.spyOn(zonesService, "importJson").mockResolvedValueOnce({ imported: 1 });

    const wrapper = createWrapper(queryClient);

    const { result: createHook } = renderHook(() => useCreateZone(), { wrapper });
    const { result: updateHook } = renderHook(() => useUpdateZone(), { wrapper });
    const { result: deleteHook } = renderHook(() => useDeleteZone(), { wrapper });
    const { result: bulkHook } = renderHook(() => useBulkDeleteZones(), { wrapper });
    const { result: importFileHook } = renderHook(() => useImportZonesFile(), { wrapper });
    const { result: importJsonHook } = renderHook(() => useImportZonesJson(), { wrapper });

    await act(async () => {
      await createHook.current.mutateAsync({
        name: sampleZone.name,
        color: sampleZone.color,
        geometry: sampleZone.geometry,
      });
      await updateHook.current.mutateAsync({
        id: "zone-1",
        payload: { name: "Updated" },
      });
      await deleteHook.current.mutateAsync("zone-1");
      await bulkHook.current.mutateAsync(["zone-1"]);
      await importFileHook.current.mutateAsync({
        file: new File(["{}"], "z.geojson"),
        replace: true,
      });
      await importJsonHook.current.mutateAsync({
        geojson: { type: "FeatureCollection", features: [] },
        replace: false,
      });
    });

    expect(invalidateSpy).toHaveBeenCalledTimes(6);
    for (const call of invalidateSpy.mock.calls) {
      expect(call[0]).toEqual({ queryKey: ZONES_QUERY_KEY });
    }
  });

  it("useZoneMutation awaits invalidateQueries before mutateAsync resolves", async () => {
    let resolveInvalidate!: () => void;
    const invalidatePromise = new Promise<void>((resolve) => {
      resolveInvalidate = resolve;
    });
    vi.spyOn(queryClient, "invalidateQueries").mockReturnValueOnce(
      invalidatePromise,
    );
    vi.spyOn(zonesService, "create").mockResolvedValueOnce(sampleZone);

    const { result } = renderHook(() => useCreateZone(), {
      wrapper: createWrapper(queryClient),
    });

    let settled = false;
    let pending!: Promise<Zone>;
    act(() => {
      pending = result.current
        .mutateAsync({
          name: sampleZone.name,
          color: sampleZone.color,
          geometry: sampleZone.geometry,
        })
        .then((res) => {
          settled = true;
          return res;
        });
    });

    await waitFor(() => {
      expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ZONES_QUERY_KEY,
      });
    });
    expect(settled).toBe(false);

    await act(async () => {
      resolveInvalidate();
      await pending;
    });
    expect(settled).toBe(true);
  });

  it("useExportZones downloads zonas.geojson and returns the FeatureCollection", async () => {
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [],
    };
    vi.spyOn(zonesService, "exportGeoJson").mockResolvedValueOnce(fc);

    const createObjectUrlMock = vi.fn().mockReturnValue("blob:zones-url");
    const revokeObjectUrlMock = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });

    const clickSpy = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    const anchorEl = originalCreateElement("a");
    anchorEl.click = clickSpy;
    vi.spyOn(document, "createElement").mockImplementation((tagName: string) =>
      tagName === "a" ? anchorEl : originalCreateElement(tagName),
    );

    const { result } = renderHook(() => useExportZones(), {
      wrapper: createWrapper(queryClient),
    });

    let exported: GeoJSON.FeatureCollection | undefined;
    await act(async () => {
      exported = await result.current.mutateAsync();
    });

    expect(exported).toEqual(fc);
    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    expect(anchorEl.download).toBe("zonas.geojson");
    expect(anchorEl.href).toContain("blob:zones-url");
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith("blob:zones-url");
  });
});
