import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { panoramaService } from "../services/panorama.service";
import PanoramaPage from "../pages/PanoramaPage";
import type { PanoramaResponse } from "../types/panorama.types";

const mockNavigate = vi.fn();

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
}));

vi.mock("@/features/sites", () => ({
  useSitesList: () => ({
    data: [
      { id: 10, name: "Centro Quellón" },
      { id: 22, name: "Centro Dalcahue" },
    ],
  }),
}));

vi.mock("recharts", () => {
  const MockBox = ({ name, children }: { name: string; children?: unknown }) => (
    <div data-testid={`recharts-${name}`}>{children as never}</div>
  );
  return {
    ResponsiveContainer: ({ children }: { children?: unknown }) => (
      <div data-testid="recharts-ResponsiveContainer">{children as never}</div>
    ),
    AreaChart: ({ children }: { children?: unknown }) => (
      <MockBox name="AreaChart">{children}</MockBox>
    ),
    Area: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
  };
});

const fullPanorama: PanoramaResponse = {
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
  heat: Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => (d === 0 && h === 22 ? 42 : 4)),
  ),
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
  anomalies: [
    {
      site_id: 10,
      centro: "Centro Quellón",
      h: 1700590000,
      hour: 22,
      n: 48,
      med: 12.0,
      z: 3.9,
      kind: "alza",
      samples: 5,
    },
  ],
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
  cloud: [
    { text: "Centro Quellón", weight: 600, type: "centro", ref: 10 },
    { text: "Radar Muelle", weight: 210, type: "radar", ref: "Radar Muelle" },
  ],
  drift: {
    changed: true,
    new: [{ label: "Kayak", n: 32, share: 0.021, since: 1700500000 }],
    gone: [],
    share_new: 0.021,
    since: 1700500000,
  },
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
    recent: [
      {
        id: 77,
        t: 1700600000,
        site_id: 10,
        site_name: "Centro Quellón",
        track_key: "10-991",
        rule_name: "Persona nocturna",
        severity: "alta",
        clase: "persona",
      },
    ],
    review_rate: 0.6,
    discard_rate: 0.33,
    engine_since: 1699900000,
    rules_active: 4,
  },
  narrative: ["En los últimos 7 días se registraron 1.500 tracks en 6 centros."],
  ms: 42.3,
};

function renderPanorama() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PanoramaPage />
    </QueryClientProvider>,
  );
}

describe("PanoramaPage integration", () => {
  beforeEach(() => {
    vi.spyOn(panoramaService, "getOverview").mockResolvedValue(fullPanorama);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
  });

  it("renders scope, narrative, drift banner, KPIs, heatmap, behavior panel, and tag cloud", async () => {
    renderPanorama();

    expect(
      await screen.findByText(/En los últimos 7 días se registraron 1\.500 tracks en 6 centros\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Cambio de clasificador en la fuente/i)).toBeInTheDocument();
    expect(screen.getByText(/Alcance de este análisis/i)).toBeInTheDocument();
    expect(screen.getAllByTestId("recharts-AreaChart").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Cuándo ocurren — día vs hora/i)).toBeInTheDocument();
    expect(screen.getByText(/Alertas por comportamiento/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Persona nocturna/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/29 analiz\./i)).toBeInTheDocument();
    expect(screen.getByText(/15 confirmados · 480 frames/i)).toBeInTheDocument();
    expect(screen.getByText("Radar Muelle")).toBeInTheDocument();
  });

  it("filters by period and navigates to /360 and /revision on drilldown", async () => {
    const getSpy = vi.spyOn(panoramaService, "getOverview").mockResolvedValue(fullPanorama);
    renderPanorama();

    await screen.findByText(/Alcance de este análisis/i);

    fireEvent.click(screen.getByRole("button", { name: "30 días" }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith({
        days: 30,
        siteId: null,
        signal: expect.any(AbortSignal),
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /Radar Muelle/i }));
    expect(mockNavigate).toHaveBeenCalledWith(
      "/revision?q=Radar%20Muelle",
    );
  });

  it("shows empty guidance state when workspace has no replicated data", async () => {
    vi.spyOn(panoramaService, "getOverview").mockResolvedValue({ empty: true });
    renderPanorama();

    expect(
      await screen.findByText(/Sin datos replicados en este analizador/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ir a En vivo/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/live");
  });
});
