import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveService } from "../services/live.service";
import type {
  AlertEngineState,
  AlertEvent,
  AlertMetaResponse,
  AlertRule,
} from "../types/live.types";
import { AlertCard } from "../components/AlertCard";
import { AlertsTab } from "../components/AlertsTab";
import { AlertRuleModal } from "../components/AlertRuleModal";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
const mockPerms = vi.hoisted(() => ({
  canMutate: true,
  isReadOnly: false,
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
  usePermissions: () => mockPerms,
}));

const sampleEvent: AlertEvent = {
  id: "ev-101",
  rule_id: "r-1",
  rule_name: "Persona en módulo nocturno",
  severity: "alta",
  status: "nueva",
  site_id: 10,
  site_name: "Centro Quellón",
  track_key: "10-555",
  clase: "persona",
  zone: "Módulo Sur",
  lat: -43.1,
  lon: -73.6,
  t: Math.floor(Date.now() / 1000) - 90,
  details: {
    posiciones_dentro: 12,
    permanencia_s: 140,
  },
};

const sampleMeta: AlertMetaResponse = {
  kinds: [
    {
      id: "ingreso_zona",
      label: "Ingreso a zona",
      desc: "El track tiene posiciones dentro de una zona.",
      zone: true,
      params: [
        {
          key: "min_points",
          label: "Posiciones mínimas dentro",
          default: 3,
          min: 1,
          step: 1,
        },
      ],
    },
  ],
  severities: ["baja", "media", "alta", "critica"],
  zone_categories: ["MODULO", "ZONA"],
  classes: [
    { id: "persona", label: "Persona", color: "#fb7185" },
    { id: "embarcacion", label: "Embarcación", color: "#22d3ee" },
  ],
};

const sampleRules: AlertRule[] = [
  {
    id: "r-1",
    name: "Persona en módulo nocturno",
    kind: "ingreso_zona",
    severity: "alta",
    enabled: true,
    site_ids: [10],
    classes: ["persona"],
    zone_categories: ["MODULO"],
    params: { min_points: 10, hours_from: 21, hours_to: 7 },
    events_24h: 3,
    last_event: 1700000000,
    kind_label: "Ingreso a zona",
  },
];

const sampleEngine: AlertEngineState = {
  running: true,
  watermark: 1700000000,
  last_eval: 1700000000,
  last_ms: 14,
  last_error: null,
  last_new: 1,
  rules_active: 1,
  evaluated_tracks: 18,
  tick_s: 15,
  lookback_s: 1800,
};

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Alerts module (AlertCard, AlertsTab, AlertRuleModal)", () => {
  beforeEach(() => {
    mockPerms.canMutate = true;
    mockPerms.isReadOnly = false;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("renders AlertCard actions, navigates to /revision?track=..., locates, and acks safely", async () => {
    const onLocate = vi.fn();
    const ackSpy = vi
      .spyOn(liveService, "ackAlertEvent")
      .mockResolvedValue({ ...sampleEvent, status: "reconocida" });

    renderWithProviders(
      <AlertCard event={sampleEvent} onLocate={onLocate} canMutate />,
    );

    expect(screen.getByText("ALTA")).toBeInTheDocument();
    expect(screen.getByText("Persona en módulo nocturno")).toBeInTheDocument();
    expect(screen.getByText(/dentro 12 pos\./)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ver ubicación/i }));
    expect(onLocate).toHaveBeenCalledWith(sampleEvent);

    fireEvent.click(screen.getByRole("button", { name: /Revisar/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/revision?track=10-555");

    fireEvent.click(screen.getByRole("button", { name: /Reconocer/i }));
    await waitFor(() => {
      expect(ackSpy).toHaveBeenCalledWith("ev-101", "reconocida", undefined);
    });
  });

  it("blocks ack, ack-all, and rule mutations when canMutate is false", async () => {
    mockPerms.canMutate = false;
    mockPerms.isReadOnly = true;

    const ackAllSpy = vi
      .spyOn(liveService, "ackAllAlerts")
      .mockResolvedValue({ updated: 1 });
    vi.spyOn(liveService, "getAlertMeta").mockResolvedValue(sampleMeta);
    vi.spyOn(liveService, "listAlertRules").mockResolvedValue(sampleRules);

    renderWithProviders(
      <>
        <AlertsTab
          events={[sampleEvent]}
          newCount={1}
          engine={sampleEngine}
          filter="nueva"
          onFilterChange={vi.fn()}
          soundEnabled={false}
          onToggleSound={vi.fn()}
          onLocate={vi.fn()}
          canMutate={false}
        />
        <AlertRuleModal
          open
          onClose={vi.fn()}
          sites={[{ id: 10, name: "Centro Quellón" }]}
        />
      </>,
    );

    expect(
      screen.getByRole("button", { name: /Reconocer todas/i }),
    ).toBeDisabled();
    expect(ackAllSpy).not.toHaveBeenCalled();

    expect(
      await screen.findByRole("button", { name: /\+ Nueva regla/i }),
    ).toBeDisabled();
  });

  it("tests and saves a new alert rule inside AlertRuleModal", async () => {
    vi.spyOn(liveService, "getAlertMeta").mockResolvedValue(sampleMeta);
    vi.spyOn(liveService, "listAlertRules").mockResolvedValue(sampleRules);
    const testSpy = vi.spyOn(liveService, "testAlertRule").mockResolvedValue({
      hours: 6,
      positions: 420,
      tracks: 15,
      events: 2,
      per_hour: 0.3,
      by_site: [{ site_id: 10, site_name: "Centro Quellón", n: 2 }],
      sample: [
        {
          t: 1700000100,
          site_id: 10,
          site_name: "Centro Quellón",
          clase: "persona",
          zone: "Módulo Sur",
          track_key: "10-555",
          details: { posiciones_dentro: 8 },
        },
      ],
      ms: 11,
    });
    const createSpy = vi
      .spyOn(liveService, "createAlertRule")
      .mockResolvedValue({
        ...sampleRules[0],
        id: "r-2",
        name: "Prueba nocturna",
      });

    renderWithProviders(
      <AlertRuleModal
        open
        onClose={vi.fn()}
        sites={[{ id: 10, name: "Centro Quellón" }]}
      />,
    );

    const newBtn = await screen.findByRole("button", { name: /\+ Nueva regla/i });
    fireEvent.click(newBtn);

    const nameInput = screen.getByPlaceholderText(/Embarcación rondando/i);
    fireEvent.change(nameInput, { target: { value: "Prueba nocturna" } });

    fireEvent.click(screen.getByRole("button", { name: /Probar/i }));
    await waitFor(() => {
      expect(testSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/2 alertas en 6 h/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Crear regla/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Prueba nocturna",
          kind: "ingreso_zona",
        }),
      );
    });
  });

  it("resiste si /api/alerts/meta devuelve kinds como objeto legado sin romper render", async () => {
    vi.spyOn(liveService, "getAlertMeta").mockResolvedValue({
      kinds: {
        ingreso_zona: { label: "Ingreso a zona", desc: "Traza dentro de zona", zone: true },
        permanencia: { label: "Permanencia", desc: "Permanencia prolongada", zone: true },
      } as unknown as AlertMetaResponse["kinds"],
      severities: ["baja", "media", "alta"],
      zone_categories: ["MODULO"],
      classes: [{ id: "persona", label: "Persona", color: "#ef4444" }],
    });
    vi.spyOn(liveService, "listAlertRules").mockResolvedValue(sampleRules);

    renderWithProviders(
      <AlertRuleModal
        open
        onClose={vi.fn()}
        sites={[{ id: 10, name: "Centro Quellón" }]}
      />,
    );

    expect(await screen.findByText("Persona en módulo nocturno")).toBeInTheDocument();
    expect(screen.getByText(/Ingreso a zona/)).toBeInTheDocument();
  });
});
