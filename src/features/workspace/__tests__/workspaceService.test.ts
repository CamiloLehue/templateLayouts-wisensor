import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { workspaceService } from "../services/workspace.service";

describe("workspaceService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls workspace datasets, sql, upload, and downloadBlob export endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);
    const uploadSpy = vi.spyOn(analyzerHttp, "upload").mockResolvedValue({} as never);
    const dlSpy = vi
      .spyOn(analyzerHttp, "downloadBlob")
      .mockResolvedValue({ blob: new Blob(["ok"]), filename: "rt_tracks.csv" });

    await workspaceService.listDatasets();
    await workspaceService.getDataset("rt_tracks");
    await workspaceService.reprofileDataset("rt_tracks");
    await workspaceService.getDatasetRows("rt_tracks", {
      limit: 200,
      offset: 0,
      where: "speed > 10",
    });
    await workspaceService.dropDataset("rt_tracks");
    await workspaceService.runSql("SELECT 1", 500);
    await workspaceService.saveSql("derived_1", "SELECT 1");

    const file = new File(["a,b\n1,2\n"], "test.csv", { type: "text/csv" });
    await workspaceService.uploadFile(file, "custom_name");
    await workspaceService.downloadExport("rt_tracks", "csv", "speed > 10");

    expect(getSpy).toHaveBeenCalledWith("/workspace/datasets", undefined);
    expect(getSpy).toHaveBeenCalledWith("/workspace/datasets/rt_tracks", undefined);
    expect(postSpy).toHaveBeenCalledWith("/workspace/datasets/rt_tracks/profile");
    expect(getSpy).toHaveBeenCalledWith(
      "/workspace/datasets/rt_tracks/rows?limit=200&offset=0&where=speed+%3E+10",
      undefined,
    );
    expect(delSpy).toHaveBeenCalledWith("/workspace/datasets/rt_tracks");
    expect(postSpy).toHaveBeenCalledWith("/workspace/sql", { sql: "SELECT 1", limit: 500 });
    expect(postSpy).toHaveBeenCalledWith("/workspace/sql/save", {
      name: "derived_1",
      sql: "SELECT 1",
    });
    expect(uploadSpy).toHaveBeenCalledWith(
      "/workspace/upload",
      expect.any(FormData),
    );
    expect(dlSpy).toHaveBeenCalledWith(
      "/workspace/datasets/rt_tracks/export?fmt=csv&where=speed+%3E+10",
    );
  });

  it("calls geo, relations, and zones-from-dataset endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);

    await workspaceService.geoDensity({ dataset: "rt_tracks", where: "x=1" });
    await workspaceService.geoSample({ dataset: "rt_tracks", n: 4000 });
    await workspaceService.geoZonesAnalysis({
      dataset: "rt_tracks",
      zone_ids: ["z1"],
      max_gap_s: 600,
      save: true,
    });
    await workspaceService.discoverRelations({
      datasets: ["a", "b"],
      min_score: 0.5,
      include_derived: false,
    });
    await workspaceService.createJoin({
      left_dataset: "a",
      left_column: "id",
      right_dataset: "b",
      right_column: "a_id",
      how: "left",
    });
    await workspaceService.correlate({
      dataset_a: "a",
      dataset_b: "b",
      distance_m: 200,
      time_s: 30,
      save: false,
    });
    await workspaceService.harmonize({
      datasets: ["a", "b"],
      name: "unified",
    });
    await workspaceService.detectZoneColumns("zonas_mysql");
    await workspaceService.zonesFromDataset({
      dataset: "zonas_mysql",
      geometry_column: "vertices",
      dry_run: true,
    });

    expect(postSpy).toHaveBeenCalledWith("/geo/density", {
      dataset: "rt_tracks",
      where: "x=1",
    });
    expect(postSpy).toHaveBeenCalledWith("/geo/sample", {
      dataset: "rt_tracks",
      n: 4000,
    });
    expect(postSpy).toHaveBeenCalledWith("/geo/zones-analysis", {
      dataset: "rt_tracks",
      zone_ids: ["z1"],
      max_gap_s: 600,
      save: true,
    });
    expect(postSpy).toHaveBeenCalledWith("/relations/discover", {
      datasets: ["a", "b"],
      min_score: 0.5,
      include_derived: false,
    });
    expect(postSpy).toHaveBeenCalledWith("/relations/join", expect.any(Object));
    expect(postSpy).toHaveBeenCalledWith("/relations/correlate", expect.any(Object));
    expect(postSpy).toHaveBeenCalledWith("/relations/harmonize", {
      datasets: ["a", "b"],
      name: "unified",
    });
    expect(getSpy).toHaveBeenCalledWith("/zones/detect/zonas_mysql", undefined);
    expect(postSpy).toHaveBeenCalledWith("/zones/from-dataset", {
      dataset: "zonas_mysql",
      geometry_column: "vertices",
      dry_run: true,
    });
  });
});
