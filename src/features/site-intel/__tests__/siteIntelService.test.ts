import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { siteIntelService } from "../services/siteIntel.service";
import { useSite360Overview, useSite360Sites } from "../hooks/useSite360";
import type { Site360Response, Site360SiteItem } from "../types/siteIntel.types";

const sampleSites: Site360SiteItem[] = [
  {
    id: 10,
    name: "Centro Quellón",
    source_name: "Quellón",
    empresa: "AST",
    models: ["MAGOS", "C40D"],
    artefactos: ["Pontón A"],
    last24: 120,
    total: 9800,
    last: 1700600000,
    live: true,
  },
];

const makeOverview = (partial: boolean): Site360Response => ({
  site: { id: 10, name: "Centro Quellón", empresa: "AST", artefactos: ["Pontón A"] },
  period: {
    period: "7d",
    since: 1700000000,
    until: 1700604800,
    label: "Últimos 7 días",
    hours: 168,
    bucket: "day",
  },
  data_from: 1695000000,
  data_to: 1700604800,
  data_total: 9800,
  sensors: [{ model: "MAGOS", serial: "M-100", tracks: 6000 }],
  pulse: {
    today: 42,
    last24: 120,
    mtd: 1400,
    mtd_embarcaciones: 800,
    mtd_personas: 300,
    month: "diciembre",
    day_of_month: 2,
    days_in_month: 31,
    month_elapsed_pct: 0.06,
    projection: 21000,
    mtd_covered_days: 2,
    projection_reliable: false,
    prev_month_same_date: 1200,
    prev_month_total: 18500,
    mtd_delta: 0.167,
    daily_avg_7d: 140,
    last24_vs_avg: -0.14,
    last_seen: 1700604700,
    live: true,
  },
  kpis: {
    tracks: 980,
    days: 7,
    per_hour: 5.83,
    per_day: 140,
    dur_mean: 48,
    dur_median: 32,
    dur_total_h: 13.1,
    dist_mean: 210,
    dist_median: 150,
    dist_total_km: 205.8,
    snr_mean: 18.2,
    night: 310,
    night_share: 0.316,
    jumps: 12,
    jump_share: 0.012,
    relevant: 650,
    relevant_share: 0.663,
    raw_labels: 4,
    coverage: 0.98,
  },
  classes: [
    {
      clase: "embarcacion",
      label: "Embarcación",
      n: 450,
      share: 0.459,
      color: "#06b6d4",
      dur_mean: 60,
      dist_mean: 290,
      raw: [{ raw: "Vessel", n: 450 }],
    },
  ],
  raw_labels: [{ raw: "Vessel", model: "MAGOS", clase: "embarcacion", n: 450, share: 0.459 }],
  series: { bucket: "day", x: ["2026-12-01"], series: { embarcacion: [450] } },
  profile: {
    embarcacion: Array.from({ length: 24 }, () => 18),
    persona: Array.from({ length: 24 }, () => 8),
    otras: Array.from({ length: 24 }, () => 3),
  },
  heat: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 4)),
  calendar: {
    year: 2026,
    month: 12,
    name: "diciembre 2026",
    first_weekday: 1,
    days: [{ day: 1, total: 140, embarcaciones: 80, personas: 30, noche: 40, covered: true }],
  },
  distributions: {
    duracion: { labels: ["0–5 s"], counts: [10], n: 10, mean: 3, p50: 3, p90: 4.5, max: 5 },
  },
  top_tracks: [
    {
      track_key: "10-555",
      track_id: 555,
      clase: "embarcacion",
      raw: "Vessel",
      model: "MAGOS",
      t: 1700600000,
      duracion: 340,
      distancia: 920,
      desplazamiento: 780,
      snr: 22.1,
    },
  ],
  lifecycle: [
    {
      mes: "2026-12",
      label: "diciembre 2026",
      tracks: 1400,
      personas: 300,
      embarcaciones: 800,
      otras: 300,
      dias: 2,
      per_day: 700,
      night_share: 0.3,
      super_alertas: 3,
    },
  ],
  partial,
  ms: 48,
});

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("siteIntelService & useSite360 hooks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls /site360 endpoints with expected params and real /reports/* PDF helpers", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue(sampleSites);
    const postSpy = vi
      .spyOn(analyzerHttp, "post")
      .mockResolvedValue({ id: "rep-123", title: "Informe 360", files: { pdf: { name: "inf.pdf" } } });
    const dlSpy = vi
      .spyOn(analyzerHttp, "downloadBlob")
      .mockResolvedValue({ blob: new Blob(["pdf"]), filename: "inf.pdf" });

    await siteIntelService.listSites();
    expect(getSpy).toHaveBeenCalledWith("/site360", { signal: undefined });

    getSpy.mockResolvedValueOnce(makeOverview(true));
    await siteIntelService.getOverview({ siteId: 10, period: "7d", lite: true });
    expect(getSpy).toHaveBeenLastCalledWith("/site360/10", {
      params: { period: "7d", map: 1, lite: 1 },
      signal: undefined,
    });

    getSpy.mockResolvedValueOnce({ matches: [] });
    await siteIntelService.compareSensors([10, 11], "custom", 1000, 2000);
    expect(getSpy).toHaveBeenLastCalledWith("/site360/compare/sensors", {
      params: { ids: "10,11", period: "custom", since: 1000, until: 2000 },
      signal: undefined,
    });

    const rep = await siteIntelService.generateSiteReport({
      siteId: 10,
      period: "7d",
      kind: "ejecutivo",
    });
    expect(postSpy).toHaveBeenCalledWith("/reports/site", {
      site_id: 10,
      period: "7d",
    });
    expect(rep.id).toBe("rep-123");

    await siteIntelService.downloadReport("rep-123", "pdf");
    expect(dlSpy).toHaveBeenCalledWith("/reports/rep-123/download/pdf");
  });

  it("loads site list and progresses lite -> full for 7d period, skipping full when cache already returned partial=false", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockImplementation(async (url, opts) => {
        if (url === "/site360") return sampleSites;
        if (opts?.params && "lite" in opts.params) return makeOverview(true);
        return makeOverview(false);
      });

    const wrapper = makeWrapper();
    const { result: sitesResult } = renderHook(() => useSite360Sites(), { wrapper });
    await waitFor(() => expect(sitesResult.current.data?.length).toBe(1));

    const { result: overviewResult } = renderHook(
      () => useSite360Overview({ siteId: 10, period: "7d" }),
      { wrapper },
    );

    await waitFor(() => expect(overviewResult.current.data?.partial).toBe(false));
    expect(getSpy).toHaveBeenCalledWith("/site360/10", {
      params: { period: "7d", map: 1, lite: 1 },
      signal: expect.any(AbortSignal),
    });
    expect(getSpy).toHaveBeenCalledWith("/site360/10", {
      params: { period: "7d", map: 1 },
      signal: expect.any(AbortSignal),
    });

    getSpy.mockClear();
    getSpy.mockResolvedValue(makeOverview(false));
    const { result: warmResult } = renderHook(
      () => useSite360Overview({ siteId: 22, period: "30d" }),
      { wrapper: makeWrapper() },
    );
    await waitFor(() => expect(warmResult.current.data?.partial).toBe(false));
    expect(getSpy).toHaveBeenCalledTimes(1);
  });
});
