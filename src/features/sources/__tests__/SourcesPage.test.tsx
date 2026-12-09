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
import { homeService } from "@/features/home";
import SourcesPage from "../pages/SourcesPage";
import { RepoStatusPill } from "../components/RepoStatusPill";
import { sourcesService } from "../services/sources.service";

const mockPerms = vi.hoisted(() => ({
  isAdmin: true,
  canMutate: true,
  isReadOnly: false,
  role: "admin",
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  usePermissions: () => mockPerms,
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function renderPage(initialEntry = "/repositorio") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <SourcesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("SourcesPage & RepoStatusPill", () => {
  beforeEach(() => {
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;
    mockPerms.isReadOnly = false;
    mockPerms.role = "admin";

    vi.spyOn(sourcesService, "getEngines").mockResolvedValue({
      mongodb: { label: "MongoDB", default_port: 27017 },
      mysql: { label: "MySQL", default_port: 3306 },
    });
    vi.spyOn(sourcesService, "listConnections").mockResolvedValue([
      {
        id: "conn-mongo",
        name: "Seguridad AquaChile",
        engine: "mongodb",
        profile: "produccion",
        host: "10.20.7.93",
        port: 27017,
        database: "seguridad",
        username: "admin",
        has_password: true,
        options: { read_only: true },
        metadata: { sitio: "Norte" },
        tags: ["radar"],
      },
    ]);
    const mockRepoStatus = {
      config: {
        enabled: true,
        connection_id: "conn-mongo",
        namespace: "seguridad",
        interval_s: 60,
        backfill_hours: 24,
        retention_days: 14,
        track_retention_days: 90,
        site_ids: [],
        auto_predict: true,
      },
      state: { running: false, last_error: null },
      lag_s: 42,
      next_in_s: 18,
      tables: {
        tracks: { rows: 1200, from: 1700000000, to: 1700086400 },
      },
      sites_24h: [
        { site_id: 241, centro: "Quellón", tracks: 45, last: 1700086400 },
      ],
      pins: [],
      import: {},
    };
    vi.spyOn(sourcesService, "getRepoStatus").mockResolvedValue(mockRepoStatus);
    vi.spyOn(sourcesService, "pollRepoStatus").mockResolvedValue(mockRepoStatus);
    vi.spyOn(sourcesService, "getZoneSyncStatus").mockResolvedValue({
      config: { interval_s: 300, categories: ["MODULO", "ZONA"] },
      state: { last_run: 1700086000, result: { kept: 12, excluded_by_category: 2 } },
    });
    vi.spyOn(sourcesService, "listJobs").mockResolvedValue([
      {
        id: "job-1",
        name: "Importar radar",
        kind: "import",
        status: "done",
        created_at: 1700080000,
        progress: { rows: 500, objects_done: 1, objects_total: 1, rate: 250, objects: {} },
      },
    ]);
    vi.spyOn(sourcesService, "listDatasetsSummary").mockResolvedValue([
      {
        name: "rt_tracks",
        rows: 1200,
        suggested: { lat: "lat", lon: "lon", entity: "track_key" },
      },
    ]);
    vi.spyOn(homeService, "getCoverage").mockResolvedValue({
      retention_days: 14,
      collections: [
        {
          key: "detalle",
          label: "Detalle punto a punto",
          table: "rt_detalle",
          local_rows: 1000,
          source_rows: 1000,
          ratio: 1,
          fields_replicated: 10,
          fields_total: 12,
          omitted: [],
        },
      ],
      days: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("renders LiveRepo tab with /repo status, coverage card, and admin sync trigger", async () => {
    const runSpy = vi.spyOn(sourcesService, "runRepoCycle").mockResolvedValue({ started: true });
    renderPage("/repositorio");

    expect(
      await screen.findByRole("heading", {
        name: /Fuentes, conexiones y repositorio en vivo/i,
      }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Quellón/i)).toBeInTheDocument();
    expect(screen.getByText(/¿Están todos los datos de la fuente\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sincronizar ahora/i }));
    await waitFor(() => expect(runSpy).toHaveBeenCalled());
  });

  it("switches to Conexiones tab, tests a connection, and opens Explorer on Explorar", async () => {
    const testSpy = vi.spyOn(sourcesService, "testConnection").mockResolvedValue({
      ok: true,
      version: "MongoDB 8.0.20",
      network: { scope: "private", latency_ms: 12 },
    });
    vi.spyOn(sourcesService, "getNamespaces").mockResolvedValue({
      namespaces: ["seguridad"],
      default: "seguridad",
    });
    vi.spyOn(sourcesService, "listObjects").mockResolvedValue([
      { name: "tracks_cabecera", type: "collection", rows_estimate: 320 },
    ]);

    renderPage("/repositorio?tab=connections");

    expect(await screen.findByText("Seguridad AquaChile")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Probar$/i }));
    await waitFor(() => expect(testSpy).toHaveBeenCalledWith("conn-mongo"));
    expect(await screen.findByText(/12 ms/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Explorar/i }));
    expect(await screen.findByText("tracks_cabecera")).toBeInTheDocument();
  });

  it("renders Jobs tab and allows triggering a job run", async () => {
    const runJobSpy = vi.spyOn(sourcesService, "runJob").mockResolvedValue({ submitted: true });
    renderPage("/repositorio?tab=jobs");

    expect(await screen.findByText("Importar radar")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ejecutar/i }));
    await waitFor(() => expect(runJobSpy).toHaveBeenCalledWith("job-1"));
  });

  it("renders RepoStatusPill showing active /repo lag and link to /repositorio", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <RepoStatusPill />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Réplica activa/i)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/repositorio");
  });

  it("guides user to select saved MongoDB connection and disables verify/sync until configured", async () => {
    const unconfiguredRepo = {
      config: {
        enabled: false,
        connection_id: null,
        namespace: "seguridad",
        interval_s: 60,
        backfill_hours: 24,
        retention_days: 14,
        track_retention_days: 90,
        site_ids: [],
        auto_predict: true,
      },
      state: { running: false },
      tables: {},
      sites_24h: [],
      pins: [],
      import: {},
    };
    vi.spyOn(sourcesService, "getRepoStatus").mockResolvedValue(unconfiguredRepo);
    vi.spyOn(sourcesService, "pollRepoStatus").mockResolvedValue(unconfiguredRepo);
    vi.spyOn(homeService, "getCoverage").mockResolvedValue({
      retention_days: 14,
      source_error: "Configure la conexión MongoDB del repositorio en vivo",
      collections: [],
      days: [],
    });

    renderPage("/repositorio");

    expect(
      await screen.findByText(/Selecciona la conexión MongoDB abajo/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Verificar con la fuente/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Sincronizar ahora/i })).toBeDisabled();
  });
});
