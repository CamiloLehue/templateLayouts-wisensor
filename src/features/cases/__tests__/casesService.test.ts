import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  CASES_LIST_QUERY_KEY,
  caseDetailKey,
  casesService,
} from "../services/cases.service";
import { useCaseDetailActions, useCasesList } from "../hooks/useCases";
import type { CaseListResponse } from "../types/cases.types";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

const sampleList: CaseListResponse = {
  cases: [
    {
      id: "c1",
      code: "CASO-001",
      title: "Intrusión nocturna Muelle",
      status: "abierto",
      priority: "alta",
      items: 3,
      updated_at: 1700600000,
    },
  ],
  statuses: ["abierto", "en_analisis", "cerrado", "archivado"],
  priorities: ["baja", "media", "alta", "critica"],
};

function makeWrapper(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("casesService & useCases hooks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("calls /cases* and /search endpoints with expected params", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue(sampleList);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({ ok: true });
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({ ok: true });
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({ ok: true });
    const upSpy = vi.spyOn(analyzerHttp, "upload").mockResolvedValue({ id: "i1" });

    await casesService.list({ status: "abierto" });
    expect(getSpy).toHaveBeenCalledWith("/cases", {
      params: { status: "abierto" },
      signal: undefined,
    });

    getSpy.mockResolvedValueOnce([]);
    await casesService.search("muelle");
    expect(getSpy).toHaveBeenLastCalledWith("/search", {
      params: { q: "muelle" },
      signal: undefined,
    });

    await casesService.addTracks("c1", ["10-555"]);
    expect(postSpy).toHaveBeenCalledWith("/cases/c1/tracks", {
      track_keys: ["10-555"],
    });

    await casesService.addNote("c1", { text: "Hallazgo", event_ts: 1700600000 });
    expect(postSpy).toHaveBeenCalledWith("/cases/c1/notes", {
      text: "Hallazgo",
      event_ts: 1700600000,
    });

    await casesService.updateItem("c1", "i1", { notes: "Verificado" });
    expect(putSpy).toHaveBeenCalledWith("/cases/c1/items/i1", {
      notes: "Verificado",
    });

    await casesService.removeItem("c1", "i1", "Duplicado");
    expect(delSpy).toHaveBeenCalledWith("/cases/c1/items/i1", {
      params: { reason: "Duplicado" },
    });

    const file = new File(["hello"], "nota.txt", { type: "text/plain" });
    await casesService.uploadFile("c1", { file, rel_path: "docs/nota.txt" });
    expect(upSpy).toHaveBeenCalledWith("/cases/c1/files", expect.any(FormData));

    const postBlobSpy = vi
      .spyOn(analyzerHttp, "postBlob")
      .mockResolvedValue({ blob: new Blob(["pdf"]), filename: "CASO-001.pdf" });
    await casesService.downloadCasePdf("c1", "CASO-001");
    expect(postBlobSpy).toHaveBeenCalledWith("/cases/c1/report");
  });

  it("loads cases list and awaits detail & list invalidations on mutations", async () => {
    vi.spyOn(analyzerHttp, "get").mockResolvedValue(sampleList);
    vi.spyOn(analyzerHttp, "post").mockResolvedValue({ chain_ok: true, files_ok: 2, files: 2, files_bad: [] });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries").mockResolvedValue();

    const { result: listHook } = renderHook(() => useCasesList(), {
      wrapper: makeWrapper(qc),
    });
    await waitFor(() => expect(listHook.current.data?.cases.length).toBe(1));

    const { result: actHook } = renderHook(() => useCaseDetailActions("c1"), {
      wrapper: makeWrapper(qc),
    });

    await act(async () => {
      await actHook.current.addTracks.mutateAsync(["10-900"]);
      await actHook.current.verify.mutateAsync();
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: CASES_LIST_QUERY_KEY });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: caseDetailKey("c1") });
  });
});
