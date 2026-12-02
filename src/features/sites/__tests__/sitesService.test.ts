import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  useEstimateRadar,
  useNvrsList,
  useRenameSite,
  useSiteDetail,
  useSiteProvenance,
  useSitesList,
  useUpdateSite,
} from "../hooks/useSites";
import {
  NVRS_QUERY_KEY,
  SITES_QUERY_KEY,
  siteDetailKey,
  siteProvenanceKey,
  sitesService,
} from "../services/sites.service";
import type {
  NvrOption,
  SiteDetail,
  SitePin,
  SiteProvenance,
  SiteSummary,
} from "../types/site.types";

const sampleSites: SiteSummary[] = [
  {
    id: 10,
    name: "Centro Sur",
    empresa: "Acuícola Sur",
    tracks_24h: 120,
    last_seen: 1700000000,
    zones_by_category: { MODULO: 1, ZONA: 2 },
  },
  {
    id: 20,
    name: "Centro Norte",
    empresa: "Acuícola Norte",
    tracks_24h: 450,
    last_seen: 1700001000,
    nvr_id: "nvr-1",
    nvr_name: "NVR Principal",
    zones_by_category: { MODULO: 2 },
  },
  {
    id: 30,
    name: "Centro Sin Tracks",
    empresa: null,
    last_seen: null,
  },
];

const sampleDetail: SiteDetail = {
  id: 20,
  name: "Centro Norte",
  empresa: "Acuícola Norte",
  layers: {
    categories: { MODULO: true, ZONA: true },
    excluded_zone_ids: [],
  },
  zones: [
    {
      id: "z-mod-1",
      name: "Módulo 100",
      color: "#ef4444",
      kind: "polygon",
      category: "MODULO",
      active: true,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-73.0, -41.5],
            [-72.99, -41.5],
            [-72.99, -41.49],
            [-73.0, -41.49],
            [-73.0, -41.5],
          ],
        ],
      },
      properties: { centro_id: 20, categoria: "MODULO" },
    },
  ],
  pins: [{ type: "radar", name: "Radar 1", lat: -41.495, lon: -72.995 }],
  channels: [
    {
      channel: 1,
      name: "Cámara Muelle",
      zone_ids: ["z-mod-1"],
      default: true,
    },
  ],
  pre_s: 10,
  post_s: 20,
  notes: "Nota inicial",
  nvr_id: "nvr-1",
};

const sampleProvenance: SiteProvenance = {
  display_name: "Centro Norte",
  source_name: "CENTER_20",
  renamed: true,
  empresa: "Acuícola Norte",
  source: {
    engine: "mongodb",
    connection: "atlas-prod",
    host: "mongo.internal",
    port: 27017,
    database: "radars",
    mode: "polling",
    interval_s: 30,
    filter: "centro_id=20",
    collections: { tracks: "rt_detalle" },
  },
  replica: {
    rt_detalle: { rows: 1540, from: 1700000000, to: 1700003600 },
  },
  source_names: [{ name: "CENTER_20", tracks: 450, first: 1700000000, last: 1700003600 }],
  zones: { origin: "zonas.sql", total: 1, by_category: { MODULO: 1 } },
  sensors: [{ model: "Navtech", serial: "NV-100", artefacto: "radar-1", tracks: 450, last: 1700003600 }],
  sync: { enabled: true, lag_s: 2.5, last_ok: 1700003600, last_error: null },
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

describe("sitesService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes canonical TanStack Query keys", () => {
    expect(SITES_QUERY_KEY).toEqual(["sites"]);
    expect(siteDetailKey(20)).toEqual(["sites", "detail", 20]);
    expect(siteProvenanceKey(20)).toEqual(["sites", "provenance", 20]);
    expect(NVRS_QUERY_KEY).toEqual(["nvrs"]);
  });

  it("list() requests GET /sites with optional signal and sorts descending by tracks_24h ?? 0", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(sampleSites);
    const controller = new AbortController();

    const sites = await sitesService.list(controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/sites", { signal: controller.signal });
    expect(sites.map((s) => s.id)).toEqual([20, 10, 30]);
  });

  it("getById() requests GET /sites/:id with optional signal", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(sampleDetail);
    const controller = new AbortController();

    const detail = await sitesService.getById(20, controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/sites/20", {
      signal: controller.signal,
    });
    expect(detail).toEqual(sampleDetail);
  });

  it("update() sends PUT /sites/:id with SiteUpdateInput", async () => {
    const updated = { ...sampleDetail, notes: "Actualizada" };
    const putSpy = vi
      .spyOn(analyzerHttp, "put")
      .mockResolvedValueOnce(updated);

    const res = await sitesService.update(20, { notes: "Actualizada" });

    expect(putSpy).toHaveBeenCalledWith("/sites/20", { notes: "Actualizada" });
    expect(res).toEqual(updated);
  });

  it("rename() sends PUT /sites/:id with { name }", async () => {
    const renamed = { ...sampleDetail, name: "Nuevo Nombre" };
    const putSpy = vi
      .spyOn(analyzerHttp, "put")
      .mockResolvedValueOnce(renamed);

    const res = await sitesService.rename(20, "Nuevo Nombre");

    expect(putSpy).toHaveBeenCalledWith("/sites/20", { name: "Nuevo Nombre" });
    expect(res).toEqual(renamed);
  });

  it("estimateRadar() posts to /sites/:id/estimate-radar", async () => {
    const estimatedPins: SitePin[] = [
      {
        type: "radar",
        name: "Radar estimado",
        lat: -41.5,
        lon: -73.0,
        estimated: true,
        median_error_m: 14,
        points: 88,
      },
    ];
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(estimatedPins);

    const res = await sitesService.estimateRadar(20);

    expect(postSpy).toHaveBeenCalledWith("/sites/20/estimate-radar");
    expect(res).toEqual(estimatedPins);
  });

  it("getProvenance() requests GET /sites/:id/provenance with optional signal", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(sampleProvenance);
    const controller = new AbortController();

    const res = await sitesService.getProvenance(20, controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/sites/20/provenance", {
      signal: controller.signal,
    });
    expect(res).toEqual(sampleProvenance);
  });

  it("listNvrs() requests GET /nvrs and returns [] when endpoint fails", async () => {
    const nvrs: NvrOption[] = [{ id: "nvr-1", name: "NVR 1", host: "10.0.0.5" }];
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(nvrs)
      .mockRejectedValueOnce(new Error("404 Not Found"));
    const controller = new AbortController();

    const okResult = await sitesService.listNvrs(controller.signal);
    expect(getSpy).toHaveBeenCalledWith("/nvrs", { signal: controller.signal });
    expect(okResult).toEqual(nvrs);

    const fallbackResult = await sitesService.listNvrs();
    expect(fallbackResult).toEqual([]);
  });
});

describe("useSites hooks", () => {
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
    vi.restoreAllMocks();
  });

  it("useSitesList, useSiteDetail, useSiteProvenance, and useNvrsList respect keys and enabled flags", async () => {
    vi.spyOn(sitesService, "list").mockResolvedValueOnce([sampleSites[1]]);
    const detailSpy = vi
      .spyOn(sitesService, "getById")
      .mockResolvedValueOnce(sampleDetail);
    const provSpy = vi
      .spyOn(sitesService, "getProvenance")
      .mockResolvedValueOnce(sampleProvenance);
    vi.spyOn(sitesService, "listNvrs").mockResolvedValueOnce([]);

    const wrapper = createWrapper(queryClient);

    const { result: listHook } = renderHook(() => useSitesList(), { wrapper });
    const { result: disabledDetailHook } = renderHook(
      () => useSiteDetail(null),
      { wrapper },
    );
    const { result: detailHook } = renderHook(() => useSiteDetail(20), {
      wrapper,
    });
    const { result: disabledProvHook } = renderHook(
      () => useSiteProvenance(20, false),
      { wrapper },
    );
    const { result: provHook } = renderHook(
      () => useSiteProvenance(20, true),
      { wrapper },
    );
    const { result: nvrsHook } = renderHook(() => useNvrsList(), { wrapper });

    await waitFor(() => {
      expect(listHook.current.isSuccess).toBe(true);
      expect(detailHook.current.isSuccess).toBe(true);
      expect(provHook.current.isSuccess).toBe(true);
      expect(nvrsHook.current.isSuccess).toBe(true);
    });

    expect(disabledDetailHook.current.fetchStatus).toBe("idle");
    expect(disabledProvHook.current.fetchStatus).toBe("idle");
    expect(detailSpy).toHaveBeenCalledTimes(1);
    expect(provSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(SITES_QUERY_KEY)).toEqual([sampleSites[1]]);
    expect(queryClient.getQueryData(siteDetailKey(20))).toEqual(sampleDetail);
    expect(queryClient.getQueryData(siteProvenanceKey(20))).toEqual(
      sampleProvenance,
    );
    expect(queryClient.getQueryData(NVRS_QUERY_KEY)).toEqual([]);
  });

  it("mutations invalidate SITES_QUERY_KEY, siteDetailKey(siteId), and siteProvenanceKey(siteId) and await invalidation", async () => {
    let resolveSecond!: () => void;
    const pendingInvalidate = new Promise<void>((resolve) => {
      resolveSecond = resolve;
    });
    const invalidateSpy = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(pendingInvalidate)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);

    vi.spyOn(sitesService, "update").mockResolvedValueOnce(sampleDetail);
    vi.spyOn(sitesService, "rename").mockResolvedValueOnce(sampleDetail);
    vi.spyOn(sitesService, "estimateRadar").mockResolvedValueOnce([]);

    const wrapper = createWrapper(queryClient);
    const { result: updateHook } = renderHook(() => useUpdateSite(), { wrapper });
    const { result: renameHook } = renderHook(() => useRenameSite(), { wrapper });
    const { result: estimateHook } = renderHook(() => useEstimateRadar(), {
      wrapper,
    });

    await act(async () => {
      await updateHook.current.mutateAsync({
        siteId: 20,
        payload: { notes: "x" },
      });
      await renameHook.current.mutateAsync({
        siteId: 20,
        name: "Centro Renovado",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: SITES_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: siteDetailKey(20),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: siteProvenanceKey(20),
    });

    let settled = false;
    let estimatePromise!: Promise<SitePin[]>;
    act(() => {
      estimatePromise = estimateHook.current.mutateAsync(20).then((res) => {
        settled = true;
        return res;
      });
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledTimes(9);
    });
    expect(settled).toBe(false);

    await act(async () => {
      resolveSecond();
      await estimatePromise;
    });
    expect(settled).toBe(true);
  });
});
