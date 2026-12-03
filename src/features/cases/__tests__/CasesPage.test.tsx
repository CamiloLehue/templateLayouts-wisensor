import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { casesService } from "../services/cases.service";
import CasesPage from "../pages/CasesPage";
import { AddToCaseModal } from "../components/AddToCaseModal";
import { CaseFormModal } from "../components/CaseFormModal";
import type { CaseDetail, CaseListResponse } from "../types/cases.types";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
const mockPerms = vi.hoisted(() => ({
  canMutate: true,
  isReadOnly: false,
  isAdmin: true,
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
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
  usePermissions: () => mockPerms,
}));

vi.mock("@/features/sites", () => ({
  useSitesList: () => ({
    data: [{ id: 10, name: "Centro Quellón", tracks_24h: 120 }],
  }),
}));

vi.mock("@/features/video-analytics", () => ({
  AnalysisSummaryBadge: () => <span data-testid="analysis-badge">YOLO ok</span>,
  VideoAnalysisPanel: ({ sourceId }: { sourceId: string }) => (
    <div data-testid="video-analysis-panel">VideoPanel {sourceId}</div>
  ),
}));

const sampleList: CaseListResponse = {
  cases: [
    {
      id: "c1",
      code: "CASO-001",
      title: "Intrusión nocturna Muelle",
      status: "abierto",
      priority: "alta",
      since: 1700550000,
      until: 1700600000,
      items: 2,
      updated_at: 1700600500,
    },
  ],
  statuses: ["abierto", "en_analisis", "cerrado", "archivado"],
  priorities: ["baja", "media", "alta", "critica"],
};

const sampleDetail: CaseDetail = {
  id: "c1",
  code: "CASO-001",
  title: "Intrusión nocturna Muelle",
  description: "Embarcación sin permiso en horario nocturno",
  status: "abierto",
  priority: "alta",
  since: 1700550000,
  until: 1700600000,
  site_ids: [10],
  tags: ["nocturno"],
  by_kind: { video: 1, track: 1 },
  total_bytes: 1_572_864,
  custody_entries: 4,
  items: [
    {
      id: "i-vid",
      case_id: "c1",
      kind: "video",
      kind_name: "Video",
      name: "clip_muelle.mp4",
      mime: "video/mp4",
      size: 1_572_864,
      sha256: "abc123def456",
      uploaded_by: "jgarrido@wisensor.cl",
      created_at: 1700600100,
    },
    {
      id: "i-trk",
      case_id: "c1",
      kind: "track",
      kind_name: "Track radar",
      name: "Track 10-555",
      ref: "10-555",
      size: 4096,
      sha256: "999aaa888bbb",
      uploaded_by: "jgarrido@wisensor.cl",
      created_at: 1700600200,
    },
  ],
};

function wrap(node: ReactNode, initialEntry = "/casos") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={qc}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("CasesPage & AddToCaseModal integration", () => {
  beforeEach(() => {
    mockPerms.canMutate = true;
    mockPerms.isAdmin = true;
    vi.spyOn(casesService, "list").mockResolvedValue(sampleList);
    vi.spyOn(casesService, "getDetail").mockResolvedValue(sampleDetail);
    vi.spyOn(casesService, "getTimeline").mockResolvedValue({
      range: [1700550000, 1700600000],
      full: [1700540000, 1700610000],
      counts: { radar: 1, alertas: 0, correlaciones: 2 },
      events: [
        {
          id: "10-555",
          lane: "radar",
          kind: "embarcacion",
          t: 1700560000,
          end: 1700561200,
          title: "Track 10-555",
          dated: true,
        },
      ],
    });
    vi.spyOn(casesService, "getCustody").mockResolvedValue([
      {
        seq: 1,
        at: 1700600000,
        action: "caso_creado",
        actor: "jgarrido@wisensor.cl",
        ip: "127.0.0.1",
        hash: "deadbeef1234567890",
        details: { title: "Intrusión nocturna Muelle" },
      },
    ]);
    vi.spyOn(casesService, "verifyCase").mockResolvedValue({
      chain_ok: true,
      entries: 1,
      files_ok: 2,
      files: 2,
      files_bad: [],
      seal: "sha256:seal123",
      checked_at: 1700601000,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("lists cases, searches globally, and creates a new case", async () => {
    vi.spyOn(casesService, "search").mockResolvedValue([
      {
        case_id: "c1",
        case: "CASO-001",
        type: "elemento",
        kind: "document",
        name: "informe_radar.pdf",
        snippet: "avistamiento en muelle sur",
      },
    ]);
    const createSpy = vi.spyOn(casesService, "create").mockResolvedValue(sampleDetail);

    wrap(<CasesPage />);

    expect(await screen.findByText("CASO-001")).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Buscar en casos/i);
    fireEvent.change(searchInput, { target: { value: "muelle" } });

    expect(await screen.findByText("informe_radar.pdf")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /\+ Nuevo caso/i }));

    const titleInput = await screen.findByPlaceholderText(/Ingreso no autorizado/i);
    fireEvent.change(titleInput, { target: { value: "Alerta bahía" } });
    fireEvent.click(screen.getByRole("button", { name: /^Guardar$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Alerta bahía" }),
      );
    });
  });

  it("opens case detail with ItemViewer VideoAnalysisPanel, timeline, custody verify, and PDF report", async () => {
    wrap(<CasesPage />, "/casos?id=c1");

    expect(await screen.findByText(/CASO-001 · Intrusión nocturna Muelle/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText("clip_muelle.mp4"));
    expect(await screen.findByTestId("video-analysis-panel")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Línea de tiempo/i }));
    expect(await screen.findByText(/Línea de tiempo del caso/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Cadena de custodia/i }));
    expect(await screen.findByText(/Caso creado/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Verificar ahora/i }));
    expect(await screen.findByText("ÍNTEGRO")).toBeInTheDocument();

    const reportSpy = vi.spyOn(casesService, "downloadCasePdf").mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: /^Informe$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Generar PDF/i }));
    await waitFor(() => expect(reportSpy).toHaveBeenCalledWith("c1", "CASO-001"));
  });

  it("adds track keys from Review via AddToCaseModal cleanly", async () => {
    const addSpy = vi.spyOn(casesService, "addTracks").mockResolvedValue([]);
    const onClose = vi.fn();

    wrap(<AddToCaseModal open trackKeys={["10-555"]} onClose={onClose} />);

    expect(await screen.findByText(/CASO-001 · Intrusión nocturna Muelle/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Agregar$/i }));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith("c1", ["10-555"]);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("preserves null dates when editing undated cases, disables PDF export for read-only, and renders timeline errors", async () => {
    wrap(
      <CaseFormModal
        open
        initial={{ ...sampleDetail, since: null, until: null }}
        onClose={() => {}}
        onSubmit={async () => {}}
      />,
    );
    expect(screen.getByLabelText(/Desde/i)).toHaveValue("");
    expect(screen.getByLabelText(/Hasta/i)).toHaveValue("");
    cleanup();

    mockPerms.canMutate = false;
    vi.spyOn(casesService, "getTimeline").mockRejectedValue(new Error("Fallo timeline"));
    wrap(<CasesPage />, "/casos?id=c1");
    await screen.findByText(/CASO-001 · Intrusión nocturna Muelle/i);

    fireEvent.click(screen.getByRole("button", { name: /Línea de tiempo/i }));
    expect(await screen.findByText(/Fallo timeline/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Informe$/i }));
    expect(
      await screen.findByRole("button", { name: /Generar PDF/i }),
    ).toBeDisabled();
  });
});
