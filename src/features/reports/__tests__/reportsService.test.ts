import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { reportsService } from "../services/reports.service";

describe("reportsService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls history, options, prewarm, jobs, system, delete, and downloadBlob endpoints", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue({} as never);
    const pollSpy = vi.spyOn(analyzerHttp, "poll").mockResolvedValue([] as never);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({} as never);
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({} as never);
    const dlSpy = vi
      .spyOn(analyzerHttp, "downloadBlob")
      .mockResolvedValue({ blob: new Blob(["pdf"]), filename: "informe.pdf" });

    await reportsService.listHistory();
    await reportsService.getOptions("rt_tracks");
    await reportsService.prewarm({ dataset: "rt_tracks", sections: ["resumen"] });
    await reportsService.startJob("operativo", { site_id: 241, hours: 24 });
    await reportsService.getActiveJobs();
    await reportsService.getJob("rep-1");
    await reportsService.cancelJob("rep-1");
    await reportsService.downloadFile("rep-1", "pdf");
    await reportsService.deleteReport("rep-1");
    await reportsService.getSystemInfo();

    expect(getSpy).toHaveBeenCalledWith("/reports", undefined);
    expect(getSpy).toHaveBeenCalledWith("/reports/options/rt_tracks", undefined);
    expect(postSpy).toHaveBeenCalledWith("/reports/prewarm", {
      dataset: "rt_tracks",
      sections: ["resumen"],
    });
    expect(postSpy).toHaveBeenCalledWith("/reports/jobs", {
      kind: "operativo",
      spec: { site_id: 241, hours: 24 },
    });
    expect(pollSpy).toHaveBeenCalledWith("/reports/jobs/active", undefined);
    expect(pollSpy).toHaveBeenCalledWith("/reports/jobs/rep-1", undefined);
    expect(postSpy).toHaveBeenCalledWith("/reports/jobs/rep-1/cancel");
    expect(dlSpy).toHaveBeenCalledWith("/reports/rep-1/download/pdf");
    expect(delSpy).toHaveBeenCalledWith("/reports/rep-1");
    expect(getSpy).toHaveBeenCalledWith("/system", undefined);
  });
});
