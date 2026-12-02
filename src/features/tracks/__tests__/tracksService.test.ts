import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp, getErrorMessage } from "@/services/analyzerHttp";
import { TRACKS_DATASETS_KEY, tracksService } from "../services/tracks.service";
import type {
  TrackClustersResponse,
  TrackDatasetOption,
  TrackGeometryResponse,
  TrackSimilarResponse,
  TracksListResponse,
} from "../types/tracks.type";

describe("getErrorMessage", () => {
  it("returns error.message for Error instances with non-empty message", () => {
    expect(getErrorMessage(new Error("Fallo de red"))).toBe("Fallo de red");
  });

  it("returns fallback when Error message is blank", () => {
    expect(getErrorMessage(new Error("   "), "Fallo controlado")).toBe(
      "Fallo controlado",
    );
  });

  it("returns string errors directly when non-empty and falls back otherwise", () => {
    expect(getErrorMessage("Timeout del servidor")).toBe("Timeout del servidor");
    expect(getErrorMessage("   ")).toBe("Error inesperado");
    expect(getErrorMessage(null, "Sin respuesta")).toBe("Sin respuesta");
    expect(getErrorMessage({ detail: "ignored" })).toBe("Error inesperado");
  });
});

describe("tracksService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes the canonical datasets query key", () => {
    expect(TRACKS_DATASETS_KEY).toEqual(["tracks", "datasets"]);
  });

  it("listDatasets() fetches GET /workspace/datasets and falls back to [] on error", async () => {
    const datasets: TrackDatasetOption[] = [
      {
        name: "ais_2026",
        rows: 1200,
        columns: ["lat", "lon", "ts", "mmsi"],
        suggested: { lat: "lat", lon: "lon", time: "ts", entity: "mmsi" },
      },
    ];
    const controller = new AbortController();
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce(datasets)
      .mockRejectedValueOnce(new Error("Not found"));

    const okResult = await tracksService.listDatasets(controller.signal);
    expect(getSpy).toHaveBeenNthCalledWith(1, "/workspace/datasets", {
      signal: controller.signal,
    });
    expect(okResult).toEqual(datasets);

    const fallbackResult = await tracksService.listDatasets();
    expect(fallbackResult).toEqual([]);
  });

  it("list() posts to /tracks with default limit 1000 and optional AbortSignal", async () => {
    const response: TracksListResponse = {
      columns: { lat: "lat", lon: "lon", time: "ts", entity: "mmsi" },
      total: 1,
      tracks: [],
      stats: { tracks: 0, entities: 0 },
    };
    const controller = new AbortController();
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(response);

    const res = await tracksService.list(
      {
        dataset: "ais_2026",
        lat: "lat",
        lon: "lon",
        time: "",
        entity: "mmsi",
        max_gap_s: 900,
        min_points: 5,
        where: "",
        search: "ship-1",
      },
      controller.signal,
    );

    expect(postSpy).toHaveBeenCalledWith(
      "/tracks",
      {
        dataset: "ais_2026",
        lat: "lat",
        lon: "lon",
        entity: "mmsi",
        max_gap_s: 900,
        min_points: 5,
        search: "ship-1",
        limit: 1000,
      },
      { signal: controller.signal },
    );
    expect(res).toEqual(response);
  });

  it("getGeometry() posts to /tracks/geometry with AbortSignal", async () => {
    const geomResponse: TrackGeometryResponse = {
      track: {
        track_id: "V1#0",
        entity: "V1",
        segment: 0,
        points: 2,
        start: 1700000000,
        end: 1700000060,
        duration_s: 60,
        length_m: 320,
        avg_speed_kmh: 19.2,
        p95_speed_kmh: 21.0,
        start_lat: -41.5,
        start_lon: -73.0,
        end_lat: -41.49,
        end_lon: -72.99,
        bbox: [-73.0, -41.5, -72.99, -41.49],
        straightness: 0.98,
      },
      coords: [
        [-41.5, -73.0, 1700000000],
        [-41.49, -72.99, 1700000060],
      ],
      zones: [{ zone: "Bahía Norte", points: 2, first: 1700000000, last: 1700000060 }],
    };
    const controller = new AbortController();
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(geomResponse);

    const res = await tracksService.getGeometry(
      { dataset: "ais_2026", track_id: "V1#0", max_gap_s: 900, min_points: 5 },
      controller.signal,
    );

    expect(postSpy).toHaveBeenCalledWith(
      "/tracks/geometry",
      { dataset: "ais_2026", track_id: "V1#0", max_gap_s: 900, min_points: 5 },
      { signal: controller.signal },
    );
    expect(res).toEqual(geomResponse);
  });

  it("findSimilar() posts to /tracks/similar with metric, top_k=15, radius_m, and direction_sensitive", async () => {
    const simResponse: TrackSimilarResponse = {
      reference: {
        track_id: "V1#0",
        entity: "V1",
        segment: 0,
        points: 10,
        start: 1700000000,
        end: 1700000300,
        duration_s: 300,
        length_m: 1200,
        avg_speed_kmh: 14.4,
        p95_speed_kmh: 16.0,
        start_lat: -41.5,
        start_lon: -73.0,
        end_lat: -41.48,
        end_lon: -72.98,
        bbox: [-73.0, -41.5, -72.98, -41.48],
        straightness: 0.95,
      },
      metric: "dtw",
      scale_m: 500,
      results: [],
    };
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(simResponse);

    const res = await tracksService.findSimilar({
      dataset: "ais_2026",
      track_id: "V1#0",
      metric: "dtw",
      radius_m: 500,
      direction_sensitive: true,
    });

    expect(postSpy).toHaveBeenCalledWith("/tracks/similar", {
      dataset: "ais_2026",
      track_id: "V1#0",
      metric: "dtw",
      top_k: 15,
      radius_m: 500,
      direction_sensitive: true,
    });
    expect(res).toEqual(simResponse);
  });

  it("cluster() posts to /tracks/clusters with threshold_m and direction_sensitive", async () => {
    const clusterResponse: TrackClustersResponse = {
      clusters: [
        {
          cluster: 1,
          size: 4,
          representative: "V1#0",
          entities: 3,
          mean_internal_m: 140,
          members: ["V1#0", "V2#0"],
        },
      ],
      unclustered: 1,
    };
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValueOnce(clusterResponse);

    const res = await tracksService.cluster({
      dataset: "ais_2026",
      threshold_m: 1000,
      direction_sensitive: false,
    });

    expect(postSpy).toHaveBeenCalledWith("/tracks/clusters", {
      dataset: "ais_2026",
      threshold_m: 1000,
      direction_sensitive: false,
    });
    expect(res).toEqual(clusterResponse);
  });
});
