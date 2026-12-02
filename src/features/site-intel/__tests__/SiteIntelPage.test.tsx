import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { siteIntelService } from "../services/siteIntel.service";
import SiteIntelPage from "../pages/SiteIntelPage";
import type { Site360Response, Site360SiteItem } from "../types/siteIntel.types";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  usePermissions: () => ({ canMutate: true, isReadOnly: false, isAdmin: true }),
}));

vi.mock("@/features/sites", () => ({
  SiteInlineName: ({ name }: { name: string }) => <span>{name}</span>,
  SiteProvenanceModal: () => null,
  useRenameSite: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/features/live", () => ({
  LiveSitePanel: ({ siteId }: { siteId: number }) => (
    <div data-testid="live-site-panel">LiveSitePanel {siteId}</div>
  ),
  ALERT_SEVERITY_META: {
    critica: { label: "Crítica", color: "#ef4444" },
    alta: { label: "Alta", color: "#f97316" },
    media: { label: "Media", color: "#eab308" },
    baja: { label: "Baja", color: "#38bdf8" },
  },
}));

vi.mock("@/components/baseMap", () => ({
  BaseMap: ({ children }: { children?: unknown }) => (
    <div data-testid="mock-base-map">{children as never}</div>
  ),
  GeoJsonExtrusionLayer: () => <div data-testid="mock-geojson-layer" />,
  HeatmapLayer: () => <div data-testid="mock-heatmap-layer" />,
  TrackPath3DLayer: () => <div data-testid="mock-track-3d-layer" />,
  resolveMapInstance: () => null,
}));

vi.mock("recharts", () => {
  const Box = ({ name, children }: { name: string; children?: unknown }) => (
    <div data-testid={`recharts-${name}`}>{children as never}</div>
  );
  return {
    ResponsiveContainer: ({ children }: { children?: unknown }) => (
      <div data-testid="recharts-ResponsiveContainer">{children as never}</div>
    ),
    AreaChart: ({ children }: { children?: unknown }) => (
      <Box name="AreaChart">{children}</Box>
    ),
    BarChart: ({ children }: { children?: unknown }) => (
      <Box name="BarChart">{children}</Box>
    ),
    RadarChart: ({ children }: { children?: unknown }) => (
      <Box name="RadarChart">{children}</Box>
    ),
    ScatterChart: ({ children }: { children?: unknown }) => (
      <Box name="ScatterChart">{children}</Box>
    ),
    Area: () => null,
    Bar: () => null,
    Radar: () => null,
    Scatter: () => null,
    PolarGrid: () => null,
    PolarAngleAxis: () => null,
    PolarRadiusAxis: () => null,
    XAxis: () => null,
    YAxis: () => null,
    ZAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Cell: () => null,
  };
});

const mockSites: Site360SiteItem[] = [
  {
    id: 10,
    name: "Centro Quellón",
    source_name: "Quellón",
    empresa: "AST",
    models: ["MAGOS", "C40D"],
    artefactos: ["Pontón A"],
    last24: 120,
    total: 9800,
    last: 1700604700,
    live: true,
  },
  {
    id: 22,
    name: "Centro Dalcahue",
    source_name: "Dalcahue",
    empresa: "AST",
    models: ["C40D"],
    artefactos: ["Pontón B"],
    last24: 45,
    total: 4200,
    last: 1700600000,
    live: false,
  },
];

const fullResponse: Site360Response = {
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
  points: {
    points: 18500,
    tracks: 980,
    points_per_track: 18.9,
    interval_median_s: 1.5,
    interval_p90_s: 3.2,
    fields: { RCS: 0.92, Rango: 0.99 },
  },
  alerts: {
    correlaciones: 28,
    super_alertas: 6,
    dur_mean: 45,
    alert_rate: 0.21,
    zonas: [{ zona: "Muelle", correlaciones: 20, alertas: 5 }],
    recent: [],
  },
  peers: [
    { id: 11, name: "Centro Quellón Sur", models: ["C40D"], tracks_30d: 4500, km: 0.25 },
  ],
  comparison: {
    window: [1700000000, 1700604800],
    hours: 168,
    sites: [
      { id: 10, name: "Centro Quellón", models: ["MAGOS"], tracks: 980, per_hour: 5.83 },
      { id: 11, name: "Centro Quellón Sur", models: ["C40D"], tracks: 840, per_hour: 5.0 },
    ],
    matches: [
      {
        a: 10,
        b: 11,
        a_name: "Centro Quellón",
        b_name: "Centro Quellón Sur",
        tracks_a: 980,
        tracks_b: 840,
        matched_a: 620,
        matched_b: 615,
        pct_a_in_b: 0.632,
        pct_b_in_a: 0.732,
        class_agreement: 0.88,
        class_agreement_known: 0.91,
        pairs_known: 410,
        only_a: { persona: 12 },
        only_b: { embarcacion: 19 },
        match_m: 60,
        slack_s: 3,
        mean_offset_m: 14.5,
      },
    ],
  },
  advanced: {
    window_days: 1,
    tracks: 120,
    sample: 120,
    kinematics: [
      {
        clase: "embarcacion",
        label: "Embarcación",
        color: "#06b6d4",
        tracks: 80,
        v_mean: 2.1,
        v_max_p90: 4.5,
        giro: 6.2,
        acc: 0.3,
        rect: 0.82,
        dur: 54,
        dist: 240,
        night_share: 0.3,
      },
    ],
    rose: {
      sectors: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"],
      series: {
        embarcacion: Array.from({ length: 16 }, () => 12),
        persona: Array.from({ length: 16 }, () => 4),
        otras: Array.from({ length: 16 }, () => 2),
      },
    },
    hotspots: [
      {
        id: 1,
        lat: -43.118,
        lon: -73.612,
        radius_m: 28,
        tracks: 94,
        classes: { embarcacion: 70, persona: 24 },
        dominant: "embarcacion",
        relevant: 94,
        night_share: 0.42,
        dur_median: 40,
        zone: "Muelle (exclusion)",
        zone_dist_m: 0,
        inside: true,
      },
    ],
    scatter: [{ k: "10-555", c: "embarcacion", d: 340, m: 920, v: 2.7 }],
  },
  trend: {
    days: 7,
    reliable: true,
    slope_per_day: 4.2,
    pct_per_day: 0.03,
    ci: [1.1, 7.2],
    tau: 0.62,
    p_value: 0.014,
    significant: true,
    mean: 140,
    direction: "alza",
  },
  map: {
    zones: [
      {
        id: "z1",
        name: "Muelle",
        category: "exclusion",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-73.615, -43.12],
              [-73.61, -43.12],
              [-73.61, -43.116],
              [-73.615, -43.116],
              [-73.615, -43.12],
            ],
          ],
        },
      },
    ],
    tracks: [
      {
        track_key: "10-555",
        clase: "embarcacion",
        color: "#06b6d4",
        pts: [
          [-43.119, -73.614],
          [-43.117, -73.611],
        ],
      },
    ],
    density: [[-43.118, -73.612, 24]],
    hotspots: [],
    window_days: 2,
  },
  scope: {
    since: 1700000000,
    until: 1700604800,
    positions: 18500,
    source: { origin: "MongoDB · Seguridad3", replica: "DuckDB local", lag_s: 1.8 },
    availability: {
      bucket_s: 3600,
      t0: 1700000000,
      counts: [14, 18, 22],
      with_data: 3,
      observable: 3,
      total: 3,
      ratio: 1,
      max_gap_h: 0,
      gaps: [],
      peak: 22,
      peak_t: 1700007200,
    },
  },
  behavior: {
    total: 0,
    by_severity: {},
    by_rule: [],
    by_site: [],
    recent: [],
    review_rate: null,
    discard_rate: null,
    engine_since: null,
    rules_active: 3,
  },
  narrative: ["Últimos 7 días: 980 tracks (5.83 por hora). Clase dominante: embarcación (46%)."],
  partial: false,
  ms: 54,
};

function renderSiteIntel(initialEntry = "/360") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={qc}>
        <SiteIntelPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("SiteIntelPage (/360) integration", () => {
  beforeEach(() => {
    vi.spyOn(siteIntelService, "listSites").mockResolvedValue(mockSites);
    vi.spyOn(siteIntelService, "getOverview").mockResolvedValue(fullResponse);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
  });

  it("renders interactive SiteGrid picker when no site is selected and opens selected site", async () => {
    renderSiteIntel("/360");

    expect(await screen.findByText("Centro Quellón")).toBeInTheDocument();
    expect(screen.getByText("Centro Dalcahue")).toBeInTheDocument();

    const search = screen.getByPlaceholderText(/Filtrar centros/i);
    fireEvent.change(search, { target: { value: "Quellón" } });
    expect(screen.queryByText("Centro Dalcahue")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Centro Quellón/i }));
    await waitFor(() => {
      expect(siteIntelService.getOverview).toHaveBeenCalledWith(
        expect.objectContaining({ siteId: 10 }),
      );
    });
  });

  it("renders pulse, 3D map, mode toggle (En vivo), advanced rose/scatter, sensor compare, and top tracks navigation", async () => {
    renderSiteIntel("/360?site=10&period=7d");

    expect(await screen.findByText(/Pulso del mes/i)).toBeInTheDocument();
    expect(screen.getByTestId("mock-base-map")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-RadarChart")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-ScatterChart")).toBeInTheDocument();
    expect(screen.getAllByText(/Centro Quellón Sur/i).length).toBeGreaterThanOrEqual(1);

    // Switch map view to En vivo mode
    fireEvent.click(screen.getByRole("button", { name: /En vivo \(cámaras y vivo\)/i }));
    expect(await screen.findByTestId("live-site-panel")).toBeInTheDocument();

    // Top track row navigates to /revision
    fireEvent.click(screen.getByText("10-555"));
    expect(mockNavigate).toHaveBeenCalledWith("/revision?track=10-555");
  });

  it("generates real /reports/site report in PdfBatchModal and triggers authenticated download", async () => {
    const genSpy = vi
      .spyOn(siteIntelService, "generateSiteReport")
      .mockResolvedValue({
        id: "rep-77",
        title: "Informe ejecutivo · Centro Quellón",
        files: { pdf: { name: "ejecutivo.pdf" } },
      });
    const dlSpy = vi
      .spyOn(siteIntelService, "downloadReport")
      .mockResolvedValue(undefined);

    renderSiteIntel("/360?site=10");

    await screen.findByText(/Pulso del mes/i);
    fireEvent.click(screen.getByRole("button", { name: /Informe PDF/i }));

    expect(await screen.findByText(/Exportar informe PDF/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Generar PDF/i }));

    await waitFor(() => {
      expect(genSpy).toHaveBeenCalledWith({
        siteId: 10,
        period: "7d",
        kind: "ejecutivo",
        since: undefined,
        until: undefined,
      });
    });

    const downloadBtn = await screen.findByRole("button", { name: /Descargar PDF/i });
    fireEvent.click(downloadBtn);
    await waitFor(() => {
      expect(dlSpy).toHaveBeenCalledWith("rep-77", "pdf");
    });
  });
});
