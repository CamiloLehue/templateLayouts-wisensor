import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthPermissions } from "@/features/auth";
import type {
  ClassCheckModelOption,
  ClassCheckOverviewResponse,
  LabelsSummaryResponse,
  MlModelDetailResponse,
  MlModelsListResponse,
  MlReliabilityResponse,
  TrackAssessmentResponse,
} from "../types/classification.types";

vi.mock("recharts", () => {
  const Container = ({
    testId,
    children,
    ...rest
  }: {
    testId: string;
    children?: React.ReactNode;
    [k: string]: unknown;
  }) => (
    <div data-testid={testId} data-syncid={String(rest.syncId ?? "")}>
      {children}
    </div>
  );

  return {
    ResponsiveContainer: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="recharts-responsive-container">{children}</div>
    ),
    ComposedChart: ({
      children,
      syncId,
    }: {
      children?: React.ReactNode;
      syncId?: string;
    }) => (
      <Container testId="recharts-composed-chart" syncId={syncId}>
        {children}
      </Container>
    ),
    BarChart: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="recharts-bar-chart">{children}</div>
    ),
    AreaChart: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="recharts-area-chart">{children}</div>
    ),
    Bar: ({ name, dataKey }: { name?: string; dataKey?: string }) => (
      <div data-testid="recharts-bar" data-name={name} data-datakey={dataKey} />
    ),
    Cell: ({ fill }: { fill?: string }) => (
      <div data-testid="recharts-cell" data-fill={fill} />
    ),
    Area: ({ name, dataKey }: { name?: string; dataKey?: string }) => (
      <div data-testid="recharts-area" data-name={name} data-datakey={dataKey} />
    ),
    Line: ({ name, dataKey }: { name?: string; dataKey?: string }) => (
      <div data-testid="recharts-line" data-name={name} data-datakey={dataKey} />
    ),
    XAxis: ({ dataKey }: { dataKey?: string }) => (
      <div data-testid="recharts-xaxis" data-datakey={dataKey ?? ""} />
    ),
    YAxis: ({ dataKey }: { dataKey?: string }) => (
      <div data-testid="recharts-yaxis" data-datakey={dataKey ?? ""} />
    ),
    CartesianGrid: () => <div data-testid="recharts-grid" />,
    Tooltip: () => <div data-testid="recharts-tooltip" />,
    ReferenceArea: ({ x1, x2 }: { x1?: string; x2?: string }) => (
      <div data-testid="recharts-reference-area" data-x1={x1} data-x2={x2} />
    ),
    ReferenceLine: ({ x }: { x?: number | string }) => (
      <div data-testid="recharts-reference-line" data-x={String(x ?? "")} />
    ),
  };
});

const mockNavigate = vi.hoisted(() => vi.fn());
const mockSearchParamsState = vi.hoisted(() => ({
  current: new URLSearchParams(),
}));

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [mockSearchParamsState.current, vi.fn()],
  };
});

const mockPermissionsState = vi.hoisted<{ current: AuthPermissions }>(() => ({
  current: {
    role: "admin",
    isSuperAdmin: false,
    isAdmin: true,
    isReadOnly: false,
    canMutate: true,
  },
}));

vi.mock("@/features/auth", () => ({
  usePermissions: () => mockPermissionsState.current,
  AnalyzerSessionBridge: () => null,
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  promise: vi.fn(),
  dismiss: vi.fn(),
  dismissAll: vi.fn(),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

import { TrackClassCheck } from "../components/TrackClassCheck";
import { ClassCheckPage } from "../pages/ClassCheckPage";
import { ModelPage } from "../pages/ModelPage";
import { classCheckService } from "../services/classCheck.service";
import { mlModelService } from "../services/mlModel.service";

const sampleModels: ClassCheckModelOption[] = [
  { model: "Navtech W300", persona: 150, boya: 320, embarcacion: 110 },
  { model: "Furuno X2", persona: 40, boya: 60, embarcacion: 30 },
];

const sampleOverview: ClassCheckOverviewResponse = {
  ok: true,
  model: "Navtech W300",
  pair: "persona-boya",
  days: 3,
  classes: ["persona", "boya"],
  counts: { persona: 150, boya: 320 },
  features_used: ["velocidad", "snr", "rcs_instantaneo"],
  features: [
    {
      key: "velocidad",
      label: "Velocidad",
      unit: "m/s",
      group: "Movimiento",
      auc: 0.91,
      power: 0.82,
      edges: [0, 1, 2, 3, 4],
      density: {
        persona: [0.1, 0.4, 0.35, 0.15],
        boya: [0.7, 0.2, 0.08, 0.02],
      },
      stats: {
        persona: { q25: 0.8, q50: 1.4, q75: 2.1 },
        boya: { q25: 0.1, q50: 0.25, q75: 0.45 },
      },
    },
    {
      key: "snr",
      label: "SNR",
      unit: "dB",
      group: "Señal",
      auc: 0.84,
      power: 0.68,
      edges: [5, 10, 15, 20, 25],
      density: {
        persona: [0.2, 0.5, 0.2, 0.1],
        boya: [0.1, 0.2, 0.4, 0.3],
      },
      stats: {
        persona: { q25: 10, q50: 14, q75: 18 },
        boya: { q25: 16, q50: 21, q75: 24 },
      },
    },
  ],
  validation: { kind: "AUC", auc: 0.923, accuracy: 0.885, n_holdout: 140 },
  consistency: {
    matrix: {
      persona: { persona: 0.82, boya: 0.11, ambiguo: 0.07 },
      boya: { persona: 0.06, boya: 0.86, ambiguo: 0.08 },
    },
    p_hist: {
      persona: Array.from({ length: 20 }, (_, i) => (i > 14 ? 20 : 2)),
      boya: Array.from({ length: 20 }, (_, i) => (i < 5 ? 30 : 1)),
    },
    own_hist: {
      persona: Array.from({ length: 20 }, () => 5),
      boya: Array.from({ length: 20 }, () => 5),
    },
    threshold: 0.7,
  },
  age_curves: {
    persona: {
      age: [0, 5, 10],
      snr: { q25: [9, 10, 11], q50: [12, 13, 14], q75: [15, 16, 17] },
      velocidad: { q25: [0.9, 1.0, 1.1], q50: [1.3, 1.4, 1.5], q75: [1.8, 1.9, 2.0] },
    },
    boya: {
      age: [0, 5, 10],
      snr: { q25: [16, 17, 18], q50: [19, 20, 21], q75: [22, 23, 24] },
      velocidad: { q25: [0.1, 0.1, 0.1], q50: [0.2, 0.22, 0.25], q75: [0.35, 0.4, 0.42] },
    },
  },
  suspects: {
    persona_como_boya: [
      {
        track_key: "TRK-99",
        site_name: "Centro Alpha",
        t: 1700001000,
        n: 42,
        behaves: "boya",
        p_behaves: 0.89,
      },
    ],
    boya_como_persona: [],
  },
  ms: 38,
  age_s: 120,
};

const sampleAssessment: TrackAssessmentResponse = {
  track_key: "TRK-99",
  pair: "persona-boya",
  days: 3,
  model: "Navtech W300",
  classes: ["persona", "boya"],
  clase_fuente: "persona",
  clase_detalle: "boya",
  points: 42,
  ms: 19,
  cached: false,
  verdict: {
    ok: true,
    status: "inconsistente",
    claimed: "persona",
    behaves_like: "boya",
    p: { persona: 0.11, boya: 0.89 },
    threshold: 0.7,
    axis: ["boya", "persona"],
    detail_disagrees: true,
    contributions: Array.from({ length: 10 }, (_, idx) => ({
      key: `feat_${idx}`,
      label: idx === 0 ? "Velocidad" : `Variable ${idx + 1}`,
      unit: idx === 0 ? "m/s" : "dB",
      group: idx % 2 === 0 ? "Movimiento" : "Señal",
      value: 0.2 + idx * 0.1,
      llr: -0.9 + idx * 0.05,
      persona: { q25: 0.8, q50: 1.4, q75: 2.1 },
      boya: { q25: 0.1, q50: 0.25, q75: 0.45 },
    })),
    counts: { persona: 150, boya: 320 },
    validation: { kind: "AUC", auc: 0.923, accuracy: 0.885, n_holdout: 140 },
  },
  recurrence: {
    tracks: 18,
    radius_m: 35,
    days: 7,
    by_class: [
      { clase: "boya", share: 0.78 },
      { clase: "persona", share: 0.22 },
    ],
  },
  series_meta: [
    { key: "snr", label: "SNR", unit: "dB" },
    { key: "velocidad", label: "Velocidad", unit: "m/s" },
  ],
  series: {
    age: [0, 5, 10],
    snr: [18, 20, 21],
    velocidad: [0.2, 0.25, 0.18],
  },
  age_curves: sampleOverview.age_curves,
};

function renderWithQuery(ui: React.ReactElement, client: QueryClient) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ClassCheckPage, TrackClassCheck & ModelPage", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockNavigate.mockReset();
    mockSearchParamsState.current = new URLSearchParams();
    mockPermissionsState.current = {
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    };
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
    classCheckService.clearTrackCache();
  });

  it("renders ClassCheckPage KPIs, consistency matrix, charts, suspect prefetch & inspector navigation to /revision", async () => {
    mockSearchParamsState.current = new URLSearchParams(
      "model=Navtech%20W300&pair=persona-boya",
    );

    vi.spyOn(classCheckService, "getModels").mockResolvedValue(sampleModels);
    const overviewSpy = vi
      .spyOn(classCheckService, "getOverview")
      .mockResolvedValue(sampleOverview);
    vi.spyOn(classCheckService, "prefetchOverview").mockResolvedValue(undefined);
    const trackSpy = vi
      .spyOn(classCheckService, "getTrackAssessment")
      .mockResolvedValue(sampleAssessment);

    renderWithQuery(<ClassCheckPage />, queryClient);

    expect(
      await screen.findByText(/Verificación de clase · persona · embarcación · boya/i),
    ).toBeInTheDocument();

    // KPIs + visible subtitles + findings + consistency matrix + histogram legend
    expect(await screen.findByText("Separabilidad (AUC)")).toBeInTheDocument();
    expect(screen.getByText("88,5%")).toBeInTheDocument();
    expect(screen.getByText("140 tracks de validación")).toBeInTheDocument();
    expect(screen.getByText("Etiquetadas persona (150)")).toBeInTheDocument();
    expect(screen.getByText("Etiqueta de la fuente (filas) vs comportamiento observado (columnas)")).toBeInTheDocument();
    expect(
      screen.getByTitle("Etiqueta persona → se comporta como persona: 82%"),
    ).toHaveTextContent("82%");

    // Recharts charts rendered (score histogram, feature power, age curves, density curves)
    expect(screen.getAllByTestId("recharts-bar-chart").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByTestId("recharts-composed-chart").length).toBeGreaterThanOrEqual(2);

    // Suspect list row hover prefetches, click opens inspector
    const suspectBtn = screen.getByRole("button", { name: /Centro Alpha/i });
    fireEvent.mouseEnter(suspectBtn);
    await waitFor(() => {
      expect(trackSpy).toHaveBeenCalledWith("TRK-99", 3, "persona-boya");
    });

    fireEvent.click(suspectBtn);
    expect(
      await screen.findByText(/Inspección del track/i),
    ).toBeInTheDocument();
    expect(await screen.findByText("INCONSISTENTE")).toBeInTheDocument();
    // Non-compact inspector shows up to 13 contributions (10 here)
    expect(screen.getByText("Variable 10")).toBeInTheDocument();

    // Synced TrackSignals charts rendered
    const syncedCharts = screen
      .getAllByTestId("recharts-composed-chart")
      .filter((el) => el.getAttribute("data-syncid") === "cc-signals");
    expect(syncedCharts).toHaveLength(2);

    // Navigate to ReviewPage
    fireEvent.click(screen.getByRole("button", { name: /Abrir en Revisión/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/revision?track=TRK-99");

    // Window change triggers new overview fetch while keeping inspector mounted
    fireEvent.click(screen.getByRole("button", { name: "7 días" }));
    await waitFor(() => {
      expect(overviewSpy).toHaveBeenCalledWith(
        { model: "Navtech W300", days: 7, pair: "persona-boya" },
        expect.any(AbortSignal),
      );
    });
    expect(screen.getByText(/Inspección del track/i)).toBeInTheDocument();
    expect(localStorage.getItem("wa.cc.model")).toBe("Navtech W300");
    expect(localStorage.getItem("wa.cc.pair")).toBe("persona-boya");
  });

  it("renders ClassCheckPage in 3-class 'todas' mode with macro KPIs and suspect chip tabs", async () => {
    mockSearchParamsState.current = new URLSearchParams(
      "model=Navtech%20W300&pair=todas",
    );

    const threeClassOverview: ClassCheckOverviewResponse = {
      ...sampleOverview,
      pair: "todas",
      classes: ["persona", "embarcacion", "boya"],
      counts: { persona: 150, embarcacion: 110, boya: 320 },
      validation: {
        kind: "AUC macro (una contra el resto)",
        auc: 0.904,
        accuracy: 0.86,
        n_holdout: 210,
      },
      consistency: {
        matrix: {
          persona: { persona: 0.8, embarcacion: 0.08, boya: 0.05, ambiguo: 0.07 },
          embarcacion: { persona: 0.04, embarcacion: 0.85, boya: 0.06, ambiguo: 0.05 },
          boya: { persona: 0.03, embarcacion: 0.05, boya: 0.87, ambiguo: 0.05 },
        },
        own_hist: {
          persona: Array.from({ length: 20 }, () => 5),
          embarcacion: Array.from({ length: 20 }, () => 5),
          boya: Array.from({ length: 20 }, () => 5),
        },
        threshold: 0.6,
      },
      suspects: {
        persona_como_boya: [
          {
            track_key: "TRK-P1",
            site_name: "Centro Norte",
            t: 1700001000,
            n: 30,
            behaves: "boya",
            p_behaves: 0.82,
          },
        ],
        embarcacion_como_persona: [
          {
            track_key: "TRK-E1",
            site_name: "Centro Sur",
            t: 1700002000,
            n: 45,
            behaves: "persona",
            p_behaves: 0.79,
          },
        ],
      },
    };

    vi.spyOn(classCheckService, "getModels").mockResolvedValue(sampleModels);
    vi.spyOn(classCheckService, "getOverview").mockResolvedValue(threeClassOverview);
    vi.spyOn(classCheckService, "prefetchOverview").mockResolvedValue(undefined);

    renderWithQuery(<ClassCheckPage />, queryClient);

    expect(await screen.findByText("Separabilidad (AUC macro)")).toBeInTheDocument();
    expect(screen.getByText("210 tracks de validación")).toBeInTheDocument();
    expect(screen.getByText("Personas fuera de su perfil")).toBeInTheDocument();
    expect(screen.getByText("Embarcaciones fuera de su perfil")).toBeInTheDocument();
    expect(screen.getByText("Boyas fuera de su perfil")).toBeInTheDocument();
    expect(
      screen.getByText("Tracks cuyo comportamiento no coincide con su etiqueta"),
    ).toBeInTheDocument();

    expect(screen.getByText("Centro Norte")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Embarcación\s*→\s*Persona/i }));
    expect(await screen.findByText("Centro Sur")).toBeInTheDocument();
  });

  it("renders autonomous TrackClassCheck with compact ClassVerdict, syncId='cc-signals' TrackSignals, and persisted pair", async () => {
    const assessmentSpy = vi
      .spyOn(classCheckService, "getTrackAssessment")
      .mockResolvedValue(sampleAssessment);

    renderWithQuery(<TrackClassCheck trackKey="TRK-99" />, queryClient);

    expect(
      await screen.findByText("Firma de señal y verificación de clase"),
    ).toBeInTheDocument();
    expect(assessmentSpy).toHaveBeenCalledWith(
      "TRK-99",
      3,
      "auto",
      expect.any(AbortSignal),
    );
    expect(await screen.findByText("INCONSISTENTE")).toBeInTheDocument();
    // Compact mode limits contributions to 7 rows
    expect(screen.getByText("Variable 7")).toBeInTheDocument();
    expect(screen.queryByText("Variable 8")).not.toBeInTheDocument();

    // Context of recurrence rendered
    expect(screen.getByText(/Contexto del lugar/i)).toBeInTheDocument();

    // Synced signals present
    const syncedCharts = screen
      .getAllByTestId("recharts-composed-chart")
      .filter((el) => el.getAttribute("data-syncid") === "cc-signals");
    expect(syncedCharts).toHaveLength(2);

    // Switching pair persists to localStorage("wa.cc.trackpair")
    fireEvent.click(screen.getByRole("button", { name: /Embarcación · Boya/i }));
    expect(localStorage.getItem("wa.cc.trackpair")).toBe("embarcacion-boya");
    await waitFor(() => {
      expect(assessmentSpy).toHaveBeenCalledWith(
        "TRK-99",
        3,
        "embarcacion-boya",
        expect.any(AbortSignal),
      );
    });
  });

  it("renders ModelPage, trains/activates/predicts/deletes when canMutate is true, and inspects ModelDetailPanel", async () => {
    const labelsData: LabelsSummaryResponse = {
      summary: { total: 24, by_label: { persona: 12, boya: 12 } },
    };
    const modelsList: MlModelsListResponse = {
      active: "mdl-1",
      models: [
        {
          id: "mdl-1",
          created_at: 1700000000,
          active: true,
          n_samples: 24,
          classes: ["persona", "boya"],
          accuracy: 0.91,
          macro_f1: 0.9,
          high_confidence: { accuracy: 0.96, coverage: 0.8 },
        },
        {
          id: "mdl-2",
          created_at: 1700000500,
          active: false,
          n_samples: 24,
          classes: ["persona", "boya"],
          accuracy: 0.87,
          macro_f1: 0.85,
          high_confidence: { accuracy: 0.94, coverage: 0.72 },
        },
      ],
    };
    const modelDetail: MlModelDetailResponse = {
      id: "mdl-1",
      created_at: 1700000000,
      active: true,
      metrics: {
        accuracy: 0.91,
        macro_f1: 0.9,
        source_accuracy_on_labels: 0.74,
        high_confidence: {
          reached: true,
          threshold: 0.82,
          target: 0.95,
          accuracy: 0.96,
          coverage: 0.8,
        },
        false_positive: {
          filtered: 14,
          total_fp: 16,
          precision: 0.95,
          recall: 0.875,
        },
        threshold_curve: [
          { threshold: 0.5, accuracy: 0.88, coverage: 0.98 },
          { threshold: 0.82, accuracy: 0.96, coverage: 0.8 },
          { threshold: 0.95, accuracy: 0.99, coverage: 0.55 },
        ],
        importance: [
          { feature: "velocidad_q50", importance: 0.42 },
          { feature: "snr_q50", importance: 0.31 },
        ],
        per_class: [
          { label: "persona", precision: 0.92, recall: 0.9, f1: 0.91, support: 12 },
          { label: "boya", precision: 0.9, recall: 0.92, f1: 0.91, support: 12 },
        ],
        confusion: {
          labels: ["persona", "boya"],
          matrix: [
            [11, 1],
            [1, 11],
          ],
        },
      },
    };
    const reliabilityData: MlReliabilityResponse = {
      total: 24,
      weekly: [
        {
          week: "2026-W01",
          labels: 24,
          source_accuracy: 0.75,
          model_accuracy: 0.92,
          fp_share: 0.12,
        },
      ],
      sites: [
        { site: "Centro Alpha", labels: 24, source_accuracy: 0.75, fp_share: 0.12 },
      ],
      source_confusion: {
        rows: ["persona", "boya"],
        cols: ["persona", "boya"],
        matrix: [
          [10, 2],
          [4, 8],
        ],
      },
    };

    vi.spyOn(mlModelService, "getLabelsSummary").mockResolvedValue(labelsData);
    vi.spyOn(mlModelService, "listModels").mockResolvedValue(modelsList);
    const detailSpy = vi
      .spyOn(mlModelService, "getModelDetail")
      .mockResolvedValue(modelDetail);
    vi.spyOn(mlModelService, "getReliability").mockResolvedValue(reliabilityData);
    const trainSpy = vi
      .spyOn(mlModelService, "train")
      .mockResolvedValue({ id: "mdl-3", activated: true });
    const predictSpy = vi
      .spyOn(mlModelService, "predict")
      .mockResolvedValue({ predicted: 58, seconds: 1.4 });
    const activateSpy = vi
      .spyOn(mlModelService, "activate")
      .mockResolvedValue({ ok: true });
    const removeSpy = vi
      .spyOn(mlModelService, "remove")
      .mockResolvedValue({ ok: true });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderWithQuery(<ModelPage />, queryClient);

    expect(await screen.findByText("24 etiquetas")).toBeInTheDocument();
    // Model detail loads automatically for active mdl-1
    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith("mdl-1", expect.any(AbortSignal));
    });
    expect(await screen.findByText("Exactitud y cobertura según el umbral")).toBeInTheDocument();
    expect(screen.getByText("velocidad_q50")).toBeInTheDocument();
    expect(screen.getByText("Confiabilidad en el tiempo")).toBeInTheDocument();
    expect(screen.getByText("Centro Alpha")).toBeInTheDocument();

    // Train model
    fireEvent.click(screen.getByRole("button", { name: /Entrenar modelo/i }));
    await waitFor(() => {
      expect(trainSpy).toHaveBeenCalledWith({
        target_precision: 0.95,
        use_source: true,
        use_site: false,
        activate: true,
      });
    });
    expect(mockToast.success).toHaveBeenCalledWith("Modelo entrenado y activado");

    // Reclassify hours
    fireEvent.click(screen.getByRole("button", { name: /Aplicar modelo activo/i }));
    await waitFor(() => {
      expect(predictSpy).toHaveBeenCalledWith(24);
    });

    // Activate mdl-2 via ConfirmDialog
    fireEvent.click(screen.getByRole("button", { name: /^Activar$/i }));
    expect(activateSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Sí, activar/i }));
    await waitFor(() => {
      expect(activateSpy).toHaveBeenCalledWith("mdl-2");
    });

    // Workflow continuity CTA to API sandbox is rendered
    expect(
      screen.getByRole("link", { name: /Probar en API \/v1\/classify/i }),
    ).toBeInTheDocument();

    // Select mdl-2 row
    const mdl2Row = screen.getByText("87.0%").closest("tr");
    expect(mdl2Row).not.toBeNull();
    fireEvent.click(mdl2Row!);
    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith("mdl-2", expect.any(AbortSignal));
    });

    // Delete mdl-1 via ConfirmDialog
    const deleteButtons = screen.getAllByRole("button", { name: /Eliminar modelo/i });
    fireEvent.click(deleteButtons[0]);
    expect(removeSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Sí, eliminar/i }));
    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("mdl-1");
    });
  });

  it("blocks train, predict, activate, and delete actions on ModelPage when canMutate is false", async () => {
    mockPermissionsState.current = {
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    };

    vi.spyOn(mlModelService, "getLabelsSummary").mockResolvedValue({
      summary: { total: 24, by_label: { persona: 12, boya: 12 } },
    });
    vi.spyOn(mlModelService, "listModels").mockResolvedValue({
      active: "mdl-1",
      models: [
        {
          id: "mdl-1",
          created_at: 1700000000,
          active: true,
          n_samples: 24,
          classes: ["persona", "boya"],
          accuracy: 0.91,
          macro_f1: 0.9,
          high_confidence: { accuracy: 0.96, coverage: 0.8 },
        },
        {
          id: "mdl-2",
          created_at: 1700000500,
          active: false,
          n_samples: 24,
          classes: ["persona", "boya"],
          accuracy: 0.87,
          macro_f1: 0.85,
          high_confidence: { accuracy: 0.94, coverage: 0.72 },
        },
      ],
    });
    vi.spyOn(mlModelService, "getModelDetail").mockResolvedValue({
      id: "mdl-1",
      created_at: 1700000000,
      active: true,
      metrics: {},
    });
    vi.spyOn(mlModelService, "getReliability").mockResolvedValue({
      total: 0,
      weekly: [],
      sites: [],
    });

    const trainSpy = vi.spyOn(mlModelService, "train");
    const predictSpy = vi.spyOn(mlModelService, "predict");
    const activateSpy = vi.spyOn(mlModelService, "activate");
    const removeSpy = vi.spyOn(mlModelService, "remove");

    renderWithQuery(<ModelPage />, queryClient);

    expect(await screen.findByText("Solo lectura")).toBeInTheDocument();

    const trainBtn = screen.getByRole("button", { name: /Entrenar modelo/i });
    const predictBtn = screen.getByRole("button", { name: /Aplicar modelo activo/i });
    const activateBtn = await screen.findByRole("button", { name: /^Activar$/i });
    const deleteBtns = screen.getAllByRole("button", { name: /Eliminar modelo/i });

    expect(trainBtn).toBeDisabled();
    expect(predictBtn).toBeDisabled();
    expect(activateBtn).toBeDisabled();
    for (const btn of deleteBtns) {
      expect(btn).toBeDisabled();
    }

    fireEvent.click(trainBtn);
    fireEvent.click(predictBtn);
    fireEvent.click(activateBtn);
    fireEvent.click(deleteBtns[0]);

    expect(trainSpy).not.toHaveBeenCalled();
    expect(predictSpy).not.toHaveBeenCalled();
    expect(activateSpy).not.toHaveBeenCalled();
    expect(removeSpy).not.toHaveBeenCalled();
    expect(within(document.body).queryByText("Modelo entrenado")).not.toBeInTheDocument();
  });

  it("renders gracefully without crashing when /ml/models omits models array", async () => {
    let resolved = false;
    vi.spyOn(mlModelService, "getLabelsSummary").mockResolvedValue({
      summary: { total: 0, by_label: {} },
    });
    vi.spyOn(mlModelService, "listModels").mockImplementation(async () => {
      resolved = true;
      return {} as unknown as MlModelsListResponse;
    });
    vi.spyOn(mlModelService, "getReliability").mockResolvedValue({
      total: 0,
      weekly: [],
      sites: [],
    });

    renderWithQuery(<ModelPage />, queryClient);

    await waitFor(() => {
      expect(resolved).toBe(true);
    });
    expect(
      await screen.findByRole("heading", { name: /Modelo y confiabilidad/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/0 etiquetas/i)).toBeInTheDocument();
  });
});
