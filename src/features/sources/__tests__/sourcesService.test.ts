import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { sourcesService } from "../services/sources.service";

describe("sourcesService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls engines, connections CRUD, test, duplicate, and explorer endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);

    await sourcesService.getEngines();
    await sourcesService.listConnections();
    await sourcesService.createConnection({ name: "Radar", engine: "mongodb" });
    await sourcesService.updateConnection("c1", { name: "Radar 2", engine: "mongodb" });
    await sourcesService.testUnsavedConnection({ name: "Probe", engine: "mysql" });
    await sourcesService.testConnection("c1");
    await sourcesService.duplicateConnection("c1", "Copia");
    await sourcesService.deleteConnection("c1");
    await sourcesService.getNamespaces("c1");
    await sourcesService.listObjects("c1", "seguridad");
    await sourcesService.describeObject("c1", "tracks", "seguridad", true);
    await sourcesService.previewObject("c1", "tracks", "seguridad", 50);
    await sourcesService.runConnectionQuery("c1", "SELECT 1", 100);
    await sourcesService.getSchemaMap("c1", "seguridad");

    expect(getSpy).toHaveBeenCalledWith("/engines", undefined);
    expect(getSpy).toHaveBeenCalledWith("/connections", undefined);
    expect(postSpy).toHaveBeenCalledWith("/connections", { name: "Radar", engine: "mongodb" });
    expect(putSpy).toHaveBeenCalledWith("/connections/c1", { name: "Radar 2", engine: "mongodb" });
    expect(postSpy).toHaveBeenCalledWith("/connections/test", { name: "Probe", engine: "mysql" });
    expect(postSpy).toHaveBeenCalledWith("/connections/c1/test");
    expect(postSpy).toHaveBeenCalledWith("/connections/c1/duplicate", { name: "Copia" });
    expect(delSpy).toHaveBeenCalledWith("/connections/c1");
    expect(getSpy).toHaveBeenCalledWith("/connections/c1/namespaces", undefined);
    expect(getSpy).toHaveBeenCalledWith("/connections/c1/objects?namespace=seguridad", undefined);
    expect(getSpy).toHaveBeenCalledWith(
      "/connections/c1/objects/tracks?namespace=seguridad&exact_count=true",
      undefined,
    );
    expect(getSpy).toHaveBeenCalledWith(
      "/connections/c1/objects/tracks/preview?namespace=seguridad&limit=50",
      undefined,
    );
    expect(postSpy).toHaveBeenCalledWith("/connections/c1/query", { sql: "SELECT 1", limit: 100 });
    expect(getSpy).toHaveBeenCalledWith("/connections/c1/schema-map?namespace=seguridad", undefined);
  });

  it("calls jobs, repo sync/import/pins/reset, and zonesync endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const pollSpy = vi.spyOn(analyzerHttp, "poll").mockResolvedValue({} as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);

    await sourcesService.listJobs();
    await sourcesService.getJob("j1");
    await sourcesService.createJob({ kind: "import", spec: {} });
    await sourcesService.runJob("j1");
    await sourcesService.cancelJob("j1");
    await sourcesService.resetJobState("j1");
    await sourcesService.deleteJob("j1");

    await sourcesService.getRepoStatus();
    await sourcesService.pollRepoStatus();
    await sourcesService.saveRepoConfig({ enabled: true, interval_s: 60 });
    await sourcesService.runRepoCycle();
    await sourcesService.importRepoRange({ since: 100, until: 200, keep: true, points: true });
    await sourcesService.unpinRepoRange("pin-1");
    await sourcesService.resetRepo(true);

    await sourcesService.getZoneSyncStatus();
    await sourcesService.runZoneSync(false);

    expect(getSpy).toHaveBeenCalledWith("/jobs", undefined);
    expect(getSpy).toHaveBeenCalledWith("/jobs/j1", undefined);
    expect(postSpy).toHaveBeenCalledWith("/jobs", { kind: "import", spec: {} });
    expect(postSpy).toHaveBeenCalledWith("/jobs/j1/run");
    expect(postSpy).toHaveBeenCalledWith("/jobs/j1/cancel");
    expect(postSpy).toHaveBeenCalledWith("/jobs/j1/reset-state");
    expect(delSpy).toHaveBeenCalledWith("/jobs/j1");

    expect(getSpy).toHaveBeenCalledWith("/repo", undefined);
    expect(pollSpy).toHaveBeenCalledWith("/repo", undefined);
    expect(putSpy).toHaveBeenCalledWith("/repo", { enabled: true, interval_s: 60 });
    expect(postSpy).toHaveBeenCalledWith("/repo/run");
    expect(postSpy).toHaveBeenCalledWith("/repo/import", {
      since: 100,
      until: 200,
      keep: true,
      points: true,
    });
    expect(delSpy).toHaveBeenCalledWith("/repo/pins/pin-1");
    expect(postSpy).toHaveBeenCalledWith("/repo/reset", { drop: true });

    expect(getSpy).toHaveBeenCalledWith("/zonesync", undefined);
    expect(postSpy).toHaveBeenCalledWith("/zonesync/run", { dry_run: false });
  });
});
