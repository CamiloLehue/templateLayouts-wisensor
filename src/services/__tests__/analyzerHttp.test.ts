import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AnalyzerHttpError,
  analyzerHttp,
  buildQuery,
  getHttpActivityCount,
  onUnauthorized,
  subscribeHttpActivity,
} from "../analyzerHttp";

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("analyzerHttp", () => {
  const cleanups: Array<() => void> = [];

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe("buildQuery", () => {
    it("omits null, undefined, and empty string and encodes values", () => {
      expect(buildQuery()).toBe("");
      expect(
        buildQuery({
          a: null,
          b: undefined,
          c: "",
        }),
      ).toBe("");

      const qs = buildQuery({
        q: "cam 01",
        page: 2,
        zero: 0,
        active: false,
        empty: "",
        missing: undefined,
        nil: null,
      });
      expect(qs).toBe("?q=cam+01&page=2&zero=0&active=false");
    });
  });

  describe("get", () => {
    it("passes params, AbortSignal, credentials, and auth token and returns parsed JSON", async () => {
      localStorage.setItem("auth_token", "tok-123");
      const controller = new AbortController();
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse({ items: [{ id: 1 }] }));

      const result = await analyzerHttp.get<{ items: Array<{ id: number }> }>("/sites", {
        params: { page: 1, filter: undefined, tag: "north" },
        signal: controller.signal,
      });

      expect(result).toEqual({ items: [{ id: 1 }] });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/sites?page=1&tag=north");
      expect(init?.method).toBe("GET");
      expect(init?.credentials).toBe("include");
      expect(init?.signal).toBe(controller.signal);
      expect((init?.headers as Record<string, string>)["Authorization"]).toBe(
        "Bearer tok-123",
      );
    });

    it("appends params with & when path already contains a query string", async () => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      await analyzerHttp.get("/site360/1?lite=1", { params: { days: 7 } });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url] = fetchSpy.mock.calls[0];
      expect(url).toBe("/api/site360/1?lite=1&days=7");
    });
  });

  describe("poll and HTTP activity tracking", () => {
    it("uses silent: true in poll so getHttpActivityCount stays 0", async () => {
      const activityEvents: number[] = [];
      cleanups.push(subscribeHttpActivity((count) => activityEvents.push(count)));

      let countDuringFetch = -1;
      vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
        countDuringFetch = getHttpActivityCount();
        return jsonResponse({ ok: true });
      });

      const res = await analyzerHttp.poll<{ ok: boolean }>("/jobs/1");
      expect(res).toEqual({ ok: true });
      expect(countDuringFetch).toBe(0);
      expect(getHttpActivityCount()).toBe(0);
      expect(activityEvents).toEqual([]);
    });

    it("increments and decrements activity count on non-silent requests", async () => {
      const activityEvents: number[] = [];
      cleanups.push(subscribeHttpActivity((count) => activityEvents.push(count)));

      let countDuringFetch = -1;
      vi.spyOn(globalThis, "fetch").mockImplementationOnce(async () => {
        countDuringFetch = getHttpActivityCount();
        return jsonResponse({ ok: true });
      });

      await analyzerHttp.get("/sites");
      expect(countDuringFetch).toBe(1);
      expect(getHttpActivityCount()).toBe(0);
      expect(activityEvents).toEqual([1, 0]);
    });
  });

  describe("upload", () => {
    it("sends FormData without forcing Content-Type: application/json", async () => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse({ uploaded: true }));

      const fd = new FormData();
      fd.append("file", new Blob(["hello"], { type: "text/plain" }), "hello.txt");

      const res = await analyzerHttp.upload<{ uploaded: boolean }>("/upload", fd);
      expect(res).toEqual({ uploaded: true });

      const [, init] = fetchSpy.mock.calls[0];
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe(fd);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const contentTypeKey = Object.keys(headers).find(
        (k) => k.toLowerCase() === "content-type",
      );
      expect(contentTypeKey).toBeUndefined();
    });
  });

  describe("downloadBlob", () => {
    it("returns blob and extracts filename from Content-Disposition", async () => {
      const blobContent = "id,name\n1,site";
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(blobContent, {
          status: 200,
          headers: {
            "Content-Type": "text/csv",
            "Content-Disposition": 'attachment; filename="reporte-sitios.csv"',
          },
        }),
      );

      const { blob, filename } = await analyzerHttp.downloadBlob("/reports/export");
      expect(blob).toBeInstanceOf(Blob);
      expect(await blob.text()).toBe(blobContent);
      expect(filename).toBe("reporte-sitios.csv");
    });

    it("returns blob without filename when Content-Disposition is absent", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response("raw", { status: 200 }),
      );

      const result = await analyzerHttp.downloadBlob("/reports/raw");
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.filename).toBeUndefined();
    });
  });

  describe("401 handling and AnalyzerHttpError", () => {
    it("triggers onUnauthorized on 401 for /sites but NOT for /auth/login", async () => {
      const listener = vi.fn();
      cleanups.push(onUnauthorized(listener));

      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse({ detail: "Unauthorized" }, 401))
        .mockResolvedValueOnce(jsonResponse({ detail: "Invalid credentials" }, 401));

      await expect(analyzerHttp.get("/sites")).rejects.toBeInstanceOf(AnalyzerHttpError);
      expect(listener).toHaveBeenCalledTimes(1);

      await expect(
        analyzerHttp.post("/auth/login", { user: "a", pass: "b" }),
      ).rejects.toBeInstanceOf(AnalyzerHttpError);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("throws AnalyzerHttpError preserving status, message, and metrics", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        jsonResponse({ detail: "Rechazado", metrics: { score: 0.2 } }, 422),
      );

      try {
        await analyzerHttp.post("/evaluate", { x: 1 });
        expect.fail("Expected AnalyzerHttpError to be thrown");
      } catch (err) {
        expect(err).toBeInstanceOf(AnalyzerHttpError);
        const httpErr = err as AnalyzerHttpError;
        expect(httpErr.status).toBe(422);
        expect(httpErr.message).toBe("Rechazado");
        expect(httpErr.metrics).toEqual({ score: 0.2 });
        expect(httpErr.data).toEqual({ detail: "Rechazado", metrics: { score: 0.2 } });
      }
      expect(getHttpActivityCount()).toBe(0);
    });
  });

  describe("JSON mutation and delete methods", () => {
    it("supports post, put, patch, and del including 204 responses", async () => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(jsonResponse({ created: true }, 201))
        .mockResolvedValueOnce(jsonResponse({ replaced: true }))
        .mockResolvedValueOnce(jsonResponse({ patched: true }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }));

      expect(await analyzerHttp.post("/items", { name: "A" })).toEqual({ created: true });
      expect(await analyzerHttp.put("/items/1", { name: "B" })).toEqual({ replaced: true });
      expect(await analyzerHttp.patch("/items/1", { name: "C" })).toEqual({ patched: true });
      expect(await analyzerHttp.del("/items/1")).toBeUndefined();

      expect(fetchSpy.mock.calls[0][1]?.method).toBe("POST");
      expect(fetchSpy.mock.calls[1][1]?.method).toBe("PUT");
      expect(fetchSpy.mock.calls[2][1]?.method).toBe("PATCH");
      expect(fetchSpy.mock.calls[3][1]?.method).toBe("DELETE");
    });
  });
});
