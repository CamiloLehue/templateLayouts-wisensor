import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homeService } from "../services/home.service";
import type { CoverageResponse, HomeOverviewResponse } from "../types/home.types";
import { HomePage } from "../pages/HomePage";
import { mlModelService } from "@/features/classification";

const mockNavigate = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
const mockPerms = vi.hoisted(() => ({
  isAdmin: true,
  canMutate: true,
  isReadOnly: false,
  betterUser: { name: "J. Garrido", email: "jgarrido@wisensor.cl" },
  analyzerUser: null,
}));

vi.mock("react-router", async () => {
  const actual =
    await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  useAuthSession: () => ({
    betterUser: mockPerms.betterUser,
    analyzerUser: mockPerms.analyzerUser,
  }),
  usePermissions: () => ({
    isAdmin: mockPerms.isAdmin,
    canMutate: mockPerms.canMutate,
    isReadOnly: mockPerms.isReadOnly,
  }),
}));

vi.mock("recharts", () => {
  const stub =
    (name: string) =>
    ({ children }: { children?: ReactNode }) =>
      <div data-testid={`recharts-${name}`}>{children}</div>;
  return {
    ResponsiveContainer: stub("ResponsiveContainer"),
    BarChart: stub("BarChart"),
    CartesianGrid: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    Legend: () => null,
    Bar: () => null,
  };
});

const nowEpoch = Math.floor(Date.now() / 1000);

const homeMock: HomeOverviewResponse = {
  now: nowEpoch,
  tracks: 240,
  tracks_prev: 200,
  tracks_last_hour: 28,
  sites_active: 6,
  sites_quiet: 1,
  classes: { persona: 48, embarcacion: 162, boya: 30 },
  by_hour: [
    { h: 8, n: 15, persona: 3, embarcacion: 10 },
    { h: 9, n: 22, persona: 5, embarcacion: 15 },
  ],
  top_sites: [
    {
      site_id: 10,
      name: "Centro Quellón",
      tracks: 92,
      persona: 14,
      embarcacion: 70,
      last: nowEpoch - 120,
    },
  ],
  history: {
    tracks: 15000,
    points: 980000,
    correlaciones: 410,
    sites: 12,
    persona: 1800,
    embarcacion: 11200,
    from: nowEpoch - 25 * 86400,
    days: 25,
    retention_days: 30,
    track_retention_days: 90,
  },
  live: { tracks: 7, persona: 1, embarcacion: 5 },
  alerts: { new: 3, last_24h: 9 },
  alerts_today: {
    total: 5,
    recent: [
      {
        id: "a-1",
        rule_name: "Persona en módulo",
        severity: "alta",
        site_id: 10,
        site_name: "Centro Quellón",
        clase: "persona",
        t: nowEpoch - 300,
      },
    ],
  },
  replica: { lag_s: 2.1, last_ok: nowEpoch - 10, error: null },
};

const coverageMock: CoverageResponse = {
  retention_days: 30,
  collections: [
    {
      key: "detalle",
      label: "Detalle posiciones",
      table: "rt_detalle",
      local_rows: 980000,
      source_rows: 980000,
      ratio: 1,
      missing_days: [],
      outside_retention: [],
      fields_replicated: 12,
      fields_total: 12,
      omitted: [],
    },
  ],
  days: [{ day: "2026-12-02", status: "completo", local: 42000, source: 42000 }],
};

function renderHome() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("HomePage integration", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;
    mockPerms.analyzerUser = null;
    vi.spyOn(homeService, "pollOverview").mockResolvedValue(homeMock);
    vi.spyOn(homeService, "getCoverage").mockResolvedValue(coverageMock);
    vi.spyOn(mlModelService, "listModels").mockResolvedValue({
      models: [],
      active: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockPerms.isAdmin = true;
  });

  it("renders operational greeting, 6 KPI tiles, Recharts hourly chart, history, alerts, and coverage", async () => {
    renderHome();

    expect(await screen.findByText(/J\. Garrido/)).toBeInTheDocument();
    expect(screen.getByText(/Tracks detectados hoy/i)).toBeInTheDocument();
    expect(screen.getByText(/vs ayer a esta hora/i)).toBeInTheDocument();
    expect(screen.getByTestId("recharts-BarChart")).toBeInTheDocument();
    expect(screen.getByText("Todo lo guardado en este equipo")).toBeInTheDocument();
    expect(screen.getByText("Persona en módulo")).toBeInTheDocument();
    expect(
      await screen.findByText(/¿Están todos los datos de la fuente\?/i),
    ).toBeInTheDocument();
  });

  it("navigates across quick actions, top sites, alerts, and history CTAs", async () => {
    renderHome();

    await screen.findByText("Tracks detectados hoy");

    fireEvent.click(screen.getByRole("button", { name: /Abrir en vivo/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/live");

    fireEvent.click(screen.getByRole("button", { name: /Centro Quellón.*92/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/360?site=10");

    fireEvent.click(screen.getByRole("button", { name: /Panorama general/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/panorama");

    fireEvent.click(screen.getByRole("button", { name: /Persona en módulo/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/live?tab=alertas");
  });

  it("triggers coverage audit safely with admin permissions and hides audit CTA for non-admins", async () => {
    mockPerms.isAdmin = true;
    const auditSpy = vi
      .spyOn(homeService, "triggerCoverageAudit")
      .mockResolvedValue({ ok: true });

    const { unmount } = renderHome();

    const auditBtn = await screen.findByRole("button", {
      name: /Verificar con la fuente/i,
    });
    fireEvent.click(auditBtn);

    await waitFor(() => {
      expect(auditSpy).toHaveBeenCalledTimes(1);
    });
    unmount();

    mockPerms.isAdmin = false;
    renderHome();
    await screen.findByText(/¿Están todos los datos de la fuente\?/i);
    expect(
      screen.queryByRole("button", { name: /Verificar con la fuente/i }),
    ).not.toBeInTheDocument();
  });

  it("renders active ML / API readiness pill and guided next steps when analyzerUser has active or missing model", async () => {
    mockPerms.analyzerUser = {
      id: 1,
      email: "jgarrido@wisensor.cl",
      name: "J. Garrido",
      role: "admin",
    } as never;
    const listModelsSpy = vi
      .spyOn(mlModelService, "listModels")
      .mockResolvedValueOnce({
        active: "rf-2026-12",
        models: [
          {
            id: "rf-2026-12",
            created_at: nowEpoch - 3600,
            active: true,
            n_samples: 420,
            classes: ["persona", "embarcacion", "boya"],
            accuracy: 0.94,
            macro_f1: 0.92,
          },
        ],
      })
      .mockResolvedValueOnce({
        active: null,
        models: [],
      });

    const { unmount } = renderHome();

    expect(
      await screen.findByText(/API lista · Modelo activo/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/94%/)).toBeInTheDocument();
    expect(
      screen.getByText(/Siguientes pasos recomendados/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Probar API \/v1\/classify/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/integraciones");

    unmount();
    mockNavigate.mockReset();

    renderHome();
    expect(
      await screen.findByText(/API sin modelo activo/i),
    ).toBeInTheDocument();
    expect(listModelsSpy).toHaveBeenCalledTimes(2);
    fireEvent.click(
      screen.getByRole("button", { name: /Activar o entrenar modelo/i }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/modelo-ml");
  });

  it("routes non-admins from guided steps and quick actions to /salida-tracks", async () => {
    mockPerms.isAdmin = false;
    mockPerms.analyzerUser = {
      id: 2,
      email: "operador@wisensor.cl",
      name: "Operador",
      role: "viewer",
    } as never;
    vi.spyOn(mlModelService, "listModels").mockResolvedValue({
      active: "rf-2026-12",
      models: [
        {
          id: "rf-2026-12",
          created_at: nowEpoch - 3600,
          active: true,
          n_samples: 420,
          classes: ["persona", "embarcacion", "boya"],
          accuracy: 0.94,
          macro_f1: 0.92,
        },
      ],
    });

    renderHome();

    fireEvent.click(
      await screen.findByRole("button", { name: /Abrir Salidas API/i }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/salida-tracks");

    mockNavigate.mockReset();
    fireEvent.click(
      screen.getByRole("button", { name: /Salida de tracks API/i }),
    );
    expect(mockNavigate).toHaveBeenCalledWith("/salida-tracks");
  });

  it("organizes HomePage into Bento Modular Editorial 12-column <article> tiles and handles missing history gracefully", async () => {
    vi.spyOn(homeService, "pollOverview").mockResolvedValueOnce({
      ...homeMock,
      history: undefined,
    });

    renderHome();

    expect(await screen.findByText(/Tracks detectados hoy/i)).toBeInTheDocument();
    const articles = screen.getAllByRole("article");
    expect(articles.length).toBeGreaterThanOrEqual(6);
    expect(
      articles.some((el) => el.className.includes("lg:col-span-8")),
    ).toBe(true);
    expect(
      articles.some((el) => el.className.includes("lg:col-span-7")),
    ).toBe(true);
    expect(
      screen.getByRole("heading", { level: 2, name: /Pulso operativo de hoy/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Todo lo guardado en este equipo"),
    ).not.toBeInTheDocument();
  });
});
