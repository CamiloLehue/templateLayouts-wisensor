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
import { reviewService } from "@/features/review";
import { sitesService } from "@/features/sites";
import { workspaceService } from "@/features/workspace";
import { zonesService } from "@/features/zones";
import { ReportJobsTray } from "../components/ReportJobsTray";
import ReportsPage from "../pages/ReportsPage";
import { reportsService } from "../services/reports.service";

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

function renderPage(initialEntry = "/informes") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <ReportsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ReportsPage & ReportJobsTray", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;

    vi.spyOn(reportsService, "listHistory").mockResolvedValue([
      {
        id: "rep-1",
        title: "Operativo · Quellón",
        status: "done",
        dataset: "site:241",
        created_at: 1700080000,
        timings: { total: 1450 },
        files: {
          pdf: { size: 245760 },
          xlsx: { size: 51200 },
        },
      },
    ]);
    vi.spyOn(reportsService, "getActiveJobs").mockResolvedValue([
      {
        id: "rep-2",
        title: "Cierre global 7d",
        status: "running",
        created_at: 1700086000,
        started_at: 1700086005,
        progress: { pct: 45, stage: "Generando mapas", detail: "Centro 2 de 4" },
      },
    ]);
    vi.spyOn(reportsService, "getJob").mockResolvedValue({
      id: "rep-new",
      title: "Operativo generado",
      status: "done",
      created_at: 1700086200,
      files: { pdf: { size: 120000 } },
    });
    vi.spyOn(reportsService, "getSystemInfo").mockResolvedValue({
      duckdb: { threads: "8", memory_limit: "8.0 GiB" },
      cache: { entries: 4, hits: 12, saved_s: 9.4 },
    });
    vi.spyOn(sitesService, "list").mockResolvedValue([
      {
        id: 241,
        name: "Quellón",
        empresa: "AquaChile",
        tracks_24h: 120,
        zones_by_category: { MODULO: 3 },
      } as never,
    ]);
    vi.spyOn(reviewService, "getTaxonomy").mockResolvedValue({
      labels: [{ id: "embarcacion", label: "Embarcación", color: "#3b82f6" }],
    } as never);
    vi.spyOn(workspaceService, "listDatasets").mockResolvedValue([]);
    vi.spyOn(zonesService, "list").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockToast.info.mockReset();
  });

  it("renders ReportsPage with Operational form, DuckDB system metrics, and Blob download history", async () => {
    const startSpy = vi.spyOn(reportsService, "startJob").mockResolvedValue({
      id: "rep-new",
      title: "Operativo · Quellón",
      status: "queued",
      created_at: 1700086100,
    });
    const dlSpy = vi.spyOn(reportsService, "downloadFile").mockResolvedValue(undefined);

    renderPage("/informes");

    expect(
      await screen.findByRole("heading", { name: /^Informes$/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/DuckDB 8 hilos/i)).toBeInTheDocument();
    expect(await screen.findByText("Operativo · Quellón")).toBeInTheDocument();

    const option = await screen.findByText(/Quellón · AquaChile/i);
    const select = option.closest("select")!;
    fireEvent.change(select, { target: { value: "241" } });

    const nightStartInput = screen.getByLabelText(/Noche desde/i);
    const nightEndInput = screen.getByLabelText(/Noche hasta/i);
    fireEvent.change(nightStartInput, { target: { value: "0" } });
    fireEvent.change(nightEndInput, { target: { value: "0" } });

    fireEvent.click(
      screen.getByRole("button", { name: /Generar informe operativo/i }),
    );
    await waitFor(() =>
      expect(startSpy).toHaveBeenCalledWith(
        "operativo",
        expect.objectContaining({ site_id: 241, night_start: 0, night_end: 0 }),
      ),
    );

    const pdfBtn = screen.getByRole("button", { name: /PDF/i });
    fireEvent.click(pdfBtn);
    await waitFor(() => expect(dlSpy).toHaveBeenCalledWith("rep-1", "pdf"));
  });

  it("renders floating ReportJobsTray showing active progress and cancel button", async () => {
    const cancelSpy = vi.spyOn(reportsService, "cancelJob").mockResolvedValue({
      id: "rep-2",
      title: "Cierre global 7d",
      status: "cancelled",
      created_at: 1700086000,
    });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ReportJobsTray />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const tray = await screen.findByRole("complementary", {
      name: /Cola de informes/i,
    });
    expect(tray.className).toContain("right-4");
    expect(await screen.findByText(/Generando 1 informe/i)).toBeInTheDocument();
    expect(screen.getByText("Cierre global 7d")).toBeInTheDocument();
    expect(screen.getByText(/Generando mapas/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Cancelar/i }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith("rep-2"));
  });

  it("hides Cancel button inside ReportJobsTray when user is read-only", async () => {
    mockPerms.canMutate = false;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ReportJobsTray />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Cierre global 7d")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar/i })).not.toBeInTheDocument();
  });
});
