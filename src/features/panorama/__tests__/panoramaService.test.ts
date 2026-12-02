import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { panoramaService } from "../services/panorama.service";
import { usePanoramaOverview } from "../hooks/usePanorama";
import type { PanoramaResponse } from "../types/panorama.types";

const samplePanorama: PanoramaResponse = {
  params: { days: 7, site_id: null, tz: "America/Santiago", night: [21, 7] },
  coverage: {
    from: 1700000000,
    to: 1700604800,
    tracks_total: 4200,
    prev_coverage: 0.92,
    curr_coverage: 0.96,
    comparable: true,
  },
  kpis: {
    tracks: 1500,
    tracks_prev: 1250,
    tracks_delta: 0.2,
    embarcaciones: 900,
    personas: 320,
    sites: 6,
    night_share: 0.31,
    hours_observed: 162.5,
  },
  classes: [
    { clase: "embarcacion", n: 900, prev: 750, delta: 0.2 },
    { clase: "persona", n: 320, prev: 300, delta: 0.067 },
  ],
  daily: {
    days: ["2026-11-26", "2026-11-27"],
    series: { embarcacion: [420, 480], persona: [150, 170] },
  },
  hourly: {
    t: [1700000000, 1700003600],
    series: { embarcacion: [40, 52], persona: [12, 18] },
  },
  heat: Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 3)),
  sites: [
    {
      site_id: 10,
      centro: "Centro Quellón",
      tracks: 600,
      embarcaciones: 380,
      personas: 120,
      noche: 200,
      prev: 500,
      night_share: 0.33,
      delta: 0.2,
      last24: 110,
      base_mean: 80,
      base_std: 12,
      z: 2.5,
    },
  ],
  anomalies: [],
  alerts: {
    correlaciones: 44,
    alertas: 9,
    alertas_prev: 6,
    delta: 0.5,
    alert_rate: 0.2045,
    evitables: 2,
    zonas: [{ zona: "Muelle", n: 5 }],
    centros: [{ site_id: 10, centro: "Centro Quellón", n: 6 }],
  },
  model: {
    labels: 840,
    active_model: { id: "rf_v3", macro_f1: 0.91 },
    predicted: 1200,
    reliable: 1020,
    fp_filtered: 95,
  },
  video: {
    total: 34,
    ok: 29,
    pending: 2,
    errors: 1,
    tracks_verified: 21,
    confirmed: 15,
    frames: 480,
  },
  cloud: [{ text: "Centro Quellón", weight: 600, type: "centro", ref: 10 }],
  drift: { changed: false, new: [], gone: [] },
  scope: {
    since: 1700000000,
    until: 1700604800,
    positions: 19400,
    source: { origin: "MongoDB · Seguridad3", replica: "DuckDB local", lag_s: 2.1 },
    availability: {
      bucket_s: 3600,
      t0: 1700000000,
      counts: [12, 18, 24],
      with_data: 3,
      observable: 3,
      total: 3,
      ratio: 1,
      max_gap_h: 0,
      gaps: [],
      peak: 24,
      peak_t: 1700007200,
    },
  },
  behavior: {
    total: 5,
    by_severity: { critica: 1, alta: 2, media: 2 },
    by_status: { nueva: 2, reconocida: 2, descartada: 1 },
    by_rule: [
      {
        rule_id: "r1",
        rule_name: "Persona nocturna",
        kind: "persona_horario",
        severity: "alta",
        n: 3,
        last: 1700600000,
      },
    ],
    by_site: [{ site_id: 10, site_name: "Centro Quellón", n: 4 }],
    by_class: { persona: 4 },
    by_hour: Array.from({ length: 24 }, (_, idx) => (idx === 22 ? 3 : 0)),
    recent: [],
    review_rate: 0.6,
    discard_rate: 0.33,
    engine_since: 1699900000,
    rules_active: 4,
  },
  narrative: ["En los últimos 7 días se registraron 1.500 tracks en 6 centros."],
  ms: 42.3,
};

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

describe("panoramaService & usePanoramaOverview", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("requests /insights with days and optional site_id", async () => {
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValue(samplePanorama);

    await panoramaService.getOverview({ days: 7, siteId: null });
    expect(getSpy).toHaveBeenCalledWith("/insights", {
      params: { days: 7 },
      signal: undefined,
    });

    await panoramaService.getOverview({ days: 1, siteId: 10 });
    expect(getSpy).toHaveBeenCalledWith("/insights", {
      params: { days: 1, site_id: 10 },
      signal: undefined,
    });
  });

  it("loads overview data via usePanoramaOverview", async () => {
    vi.spyOn(analyzerHttp, "get").mockResolvedValue(samplePanorama);

    const { result } = renderHook(
      () => usePanoramaOverview({ days: 7, siteId: 10 }),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.data?.kpis?.tracks).toBe(1500));
    expect(result.current.data?.behavior?.total).toBe(5);
  });
});
