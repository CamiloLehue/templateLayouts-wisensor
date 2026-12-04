import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { zonesService } from "@/features/zones";
import { ZonesFromDatasetModal } from "../components/ZonesFromDatasetModal";
import GeoAnalysisPage from "../pages/GeoAnalysisPage";
import RelationsPage from "../pages/RelationsPage";
import WorkspacePage from "../pages/WorkspacePage";
import { workspaceService } from "../services/workspace.service";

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

vi.mock("@/components/baseMap", () => ({
  BaseMap: ({ children }: { children?: ReactNode }) => (
    <div data-testid="mock-basemap">{children}</div>
  ),
  GeoJsonExtrusionLayer: () => <div data-testid="mock-extrusion-layer" />,
  HeatmapLayer: () => <div data-testid="mock-heatmap-layer" />,
  Terrain3DLayer: () => null,
}));

const mockFitBounds = vi.hoisted(() => vi.fn());
const mockFlyTo = vi.hoisted(() => vi.fn());

vi.mock("react-map-gl", () => ({
  Source: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Layer: () => <div />,
  useMap: () => ({ current: { fitBounds: mockFitBounds, flyTo: mockFlyTo } }),
}));

function renderWithProviders(ui: ReactNode, initialEntry = "/workspace") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Workspace, GeoAnalysis 3D & Relations", () => {
  beforeEach(() => {
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;

    vi.spyOn(workspaceService, "listDatasets").mockResolvedValue([
      {
        name: "rt_tracks",
        rows: 500,
        columns: [
          { name: "lat", type: "DOUBLE" },
          { name: "lon", type: "DOUBLE" },
          { name: "ts", type: "DOUBLE" },
          { name: "track_key", type: "VARCHAR" },
        ],
        suggested: {
          lat: "lat",
          lon: "lon",
          time: "ts",
          entity: "track_key",
        },
      },
      {
        name: "zonas_mysql",
        rows: 12,
        columns: [
          { name: "vertices", type: "VARCHAR" },
          { name: "nombre", type: "VARCHAR" },
        ],
        suggested: {},
      },
    ]);
    vi.spyOn(zonesService, "list").mockResolvedValue([
      {
        id: "z-1",
        name: "Módulo Norte",
        color: "#10b981",
        kind: "polygon",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-73.6, -43.1],
              [-73.59, -43.1],
              [-73.59, -43.09],
              [-73.6, -43.1],
            ],
          ],
        },
      },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("renders WorkspacePage, runs DuckDB SQL, and inspects dataset profile with zones action", async () => {
    const sqlSpy = vi.spyOn(workspaceService, "runSql").mockResolvedValue({
      columns: ["track_key"],
      rows: [{ track_key: "TRK-1" }],
      truncated: false,
    });
    vi.spyOn(workspaceService, "getDataset").mockResolvedValue({
      name: "zonas_mysql",
      rows: 12,
      columns: [{ name: "vertices", type: "VARCHAR" }],
      profile: {
        suggested: {},
        columns: [
          {
            name: "vertices",
            type: "VARCHAR",
            semantic: ["vertices"],
            non_null: 12,
            nulls: 0,
            distinct: 12,
          },
        ],
      },
    });
    vi.spyOn(workspaceService, "getDatasetRows").mockResolvedValue({
      columns: ["vertices", "nombre"],
      rows: [{ vertices: "[]", nombre: "Jaula 1" }],
      total: 1,
    });

    renderWithProviders(<WorkspacePage />, "/workspace");

    expect(await screen.findByText(/Consola SQL \(DuckDB\)/i)).toBeInTheDocument();
    expect(await screen.findByText("rt_tracks")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ejecutar \(Ctrl\+Enter\)/i }));
    await waitFor(() => expect(sqlSpy).toHaveBeenCalled());
    expect(await screen.findByText("TRK-1")).toBeInTheDocument();

    fireEvent.click(screen.getByText("zonas_mysql"));
    expect(
      await screen.findByRole("button", { name: /Crear zonas desde este dataset/i }),
    ).toBeInTheDocument();
  });

  it("renders GeoAnalysisPage with Mapbox 3D heatmap/extrusion and analyzes zones", async () => {
    vi.spyOn(workspaceService, "geoDensity").mockResolvedValue({
      points: 120,
      cell_deg: 0.001,
      cells: [[-43.1, -73.6, 25]],
      extent: { min_lat: -43.12, max_lat: -43.08, min_lon: -73.62, max_lon: -73.58 },
    });
    vi.spyOn(workspaceService, "geoSample").mockResolvedValue({
      points: [{ lat: -43.1, lon: -73.6, entity: "TRK-1", t: 1700000000 }],
    });
    const analyzeSpy = vi.spyOn(workspaceService, "geoZonesAnalysis").mockResolvedValue({
      points_total: 120,
      points_in_any_zone: 90,
      entities_total: 8,
      visits_total: 14,
      has_time: true,
      zones: [
        {
          zone: "Módulo Norte",
          kind: "polygon",
          color: "#10b981",
          points: 90,
          entities: 8,
          visits: 14,
          avg_dwell_s: 120,
          median_dwell_s: 90,
          max_dwell_s: 300,
        },
      ],
      transitions: [],
      visits: [],
    });

    renderWithProviders(<GeoAnalysisPage />, "/analisis-zonas?dataset=rt_tracks");

    expect(await screen.findByTestId("mock-basemap")).toBeInTheDocument();
    expect(await screen.findByTestId("mock-heatmap-layer")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Analizar$/i }));
    await waitFor(() => expect(analyzeSpy).toHaveBeenCalled());
    expect(await screen.findByText(/Resumen por zona/i)).toBeInTheDocument();
    expect(screen.getAllByText("Módulo Norte").length).toBeGreaterThanOrEqual(2);
  });

  it("renders RelationsPage and discovers candidate relations graph", async () => {
    const discSpy = vi.spyOn(workspaceService, "discoverRelations").mockResolvedValue({
      columns_analyzed: 6,
      graph: {
        nodes: [
          { id: "rt_tracks", rows: 500, source: "duckdb" },
          { id: "zonas_mysql", rows: 12, source: "mysql" },
        ],
        edges: [
          {
            source: "rt_tracks",
            target: "zonas_mysql",
            score: 0.85,
            label: "site_id",
            kind: "N:1",
          },
        ],
      },
      relations: [
        {
          left_dataset: "rt_tracks",
          left_column: "site_id",
          right_dataset: "zonas_mysql",
          right_column: "site_id",
          kind: "N:1",
          score: 0.85,
          containment_left: 0.9,
          containment_right: 1.0,
          name_similarity: 1.0,
          shared_values: 4,
          examples: ["241"],
        },
      ],
    });

    renderWithProviders(<RelationsPage />, "/relaciones");

    fireEvent.click(screen.getByRole("button", { name: /Descubrir relaciones/i }));
    await waitFor(() => expect(discSpy).toHaveBeenCalled());
    expect(await screen.findByText(/Grafo de relaciones/i)).toBeInTheDocument();
  });

  it("previews and imports zones from dataset using backend parsed/failed/saved/type/vertices schema", async () => {
    vi.spyOn(workspaceService, "detectZoneColumns").mockResolvedValue({
      geometry: "vertices",
      geometry_candidates: ["vertices"],
      name: "nombre",
      name_template: "{nombre}",
    });
    const zfdSpy = vi
      .spyOn(workspaceService, "zonesFromDataset")
      .mockResolvedValueOnce({
        parsed: 2,
        failed: 1,
        preview: [
          { name: "Jaula A", color: "#10b981", type: "Polygon", vertices: 5 },
        ],
      })
      .mockResolvedValueOnce({
        parsed: 2,
        failed: 1,
        saved: 2,
        preview: [],
      });

    renderWithProviders(
      <ZonesFromDatasetModal open initialDataset="zonas_mysql" onClose={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /Previsualizar \(dry-run\)/i }),
    );
    expect(await screen.findByText(/2 detectadas · 1 fallida/i)).toBeInTheDocument();
    expect(screen.getByText(/Jaula A \(Polygon · 5 vért\.\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Importar zonas/i }));
    await waitFor(() =>
      expect(zfdSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ dataset: "zonas_mysql", dry_run: false }),
      ),
    );
    expect(mockToast.success).toHaveBeenCalledWith("Zonas creadas: 2");
  });

  it("provides DuckDB quick-query presets on WorkspacePage and collapsible Opciones avanzadas on GeoAnalysisPage", async () => {
    vi.spyOn(workspaceService, "geoDensity").mockResolvedValue({
      points: 10,
      cell_deg: 0.001,
      cells: [[-43.1, -73.6, 5]],
    });
    vi.spyOn(workspaceService, "geoSample").mockResolvedValue({ points: [] });

    const { unmount } = renderWithProviders(<WorkspacePage />, "/workspace");
    expect(await screen.findByText(/Consultas rápidas/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Últimos tracks por centro/i }),
    );
    const textarea = screen.getByPlaceholderText(
      /SELECT \* FROM rt_tracks LIMIT 100/i,
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain("GROUP BY");
    unmount();

    renderWithProviders(<GeoAnalysisPage />, "/analisis-zonas?dataset=rt_tracks");
    expect(await screen.findByText(/Opciones avanzadas/i)).toBeInTheDocument();
    const gapInput = screen.getByLabelText(/Corte de visita \(s\)/i);
    expect(gapInput.closest("details")).not.toHaveAttribute("open");
  });
});
