import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mlModelService } from "@/features/classification";
import { integrationsService } from "@/features/integrations";
import { reviewService } from "@/features/review";
import { TrackOutputPage } from "../pages/TrackOutputPage";
import * as trackOutputService from "../services/trackOutput.service";
import { wsStreamsService } from "../services/wsRadarAdapter";

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

const mockPerms = vi.hoisted(() => ({
  isAdmin: true,
  canMutate: true,
  isReadOnly: false,
  analyzerUser: { id: 1, name: "J. Garrido", email: "jgarrido@wisensor.cl", role: "admin" } as unknown,
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  useAuthSession: () => ({ analyzerUser: mockPerms.analyzerUser }),
  usePermissions: () => ({
    isAdmin: mockPerms.isAdmin,
    canMutate: mockPerms.canMutate,
    isReadOnly: mockPerms.isReadOnly,
  }),
}));

function wrap(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={["/salida-tracks"]}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("TrackOutputPage integration", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;
    mockPerms.isReadOnly = false;
    mockPerms.analyzerUser = { id: 1, name: "J. Garrido", role: "admin" };

    vi.spyOn(mlModelService, "listModels").mockResolvedValue({
      active: "rf-prod-12",
      models: [
        {
          id: "rf-prod-12",
          created_at: 1700000000,
          active: true,
          n_samples: 520,
          classes: ["persona", "embarcacion", "boya"],
          accuracy: 0.94,
          macro_f1: 0.91,
        },
      ],
    });
    vi.spyOn(reviewService, "queryTracks").mockResolvedValue({
      rows: [
        {
          track_key: "265-208287",
          site_id: 265,
          site: "Centro Quellón",
          clase_fuente: "boatSmall",
          n: 30,
          dur: 120,
          vel_med: 2.1,
          label: null,
          pred: "embarcacion",
          conf: 0.94,
          t_start: 1700000000,
          t_end: 1700000120,
        },
      ],
      total: 1,
      summary: { total: 1, labeled: 0, by_source: {} },
    } as never);
    vi.spyOn(integrationsService, "listApiKeys").mockResolvedValue({
      keys: [
        {
          id: "k1",
          name: "Sistema Vigilancia",
          prefix: "wsa_vig1",
          scopes: ["read", "ingest"],
          revoked: false,
        },
      ],
      scopes: { read: "Lectura", ingest: "Ingesta" },
    });
    vi.spyOn(wsStreamsService, "list").mockResolvedValue([
      {
        id: "strm-1",
        name: "Plataforma MultiRadar Norte",
        url_masked: "ws://192.10.254.111/api-system/wsRadar?token=***",
        has_token: true,
        default_site_id: 265,
        channels: ["magosRadar", "nanoRadar", "spotter"],
        enabled: true,
        auto_predict: true,
        runtime: {
          connected: true,
          status: "connected",
          frames_rx: 42,
          points_ingested: 120,
          last_message_at: 1796408392,
          last_error: null,
          last_track_keys: ["265-T4497278"],
        },
      },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockToast.info.mockReset();
  });

  it("renders visual pipeline first, 5-step WorkflowContextBar, runs demo simulation, and updates Option A alert rule reactively", async () => {
    wrap(<TrackOutputPage />);

    expect(
      await screen.findByRole("article", {
        name: /Diagrama visual de flujo API de tracks/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /5\. Salidas API/i })).toHaveAttribute(
      "aria-current",
      "step",
    );

    // Run visual demo simulation without an API key
    fireEvent.click(
      screen.getByRole("button", { name: /Simular flujo visual \(demo\)/i }),
    );

    expect(
      await screen.findByText(/estos valores ilustran el flujo visual/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Resultado simulado \(demo\)/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/1 alerta sugerida/i)).toBeInTheDocument();

    // ArrowRight moves focus across tabs (roving tabindex) so keyboard users reach all panels
    const tabInput = screen.getByRole("tab", { name: /Entrada y API Key/i });
    const tabVerif = screen.getByRole("tab", { name: /Verificación Analyzer/i });
    const tabOutput = screen.getByRole("tab", { name: /Output JSON/i });
    tabInput.focus();
    fireEvent.keyDown(tabInput, { key: "ArrowRight" });
    expect(tabVerif).toHaveFocus();
    fireEvent.keyDown(tabVerif, { key: "ArrowRight" });
    expect(tabOutput).toHaveFocus();

    // Open Output JSON tab and toggle embarcacion + trusted checkboxes by accessible name/label
    const jsonPreview = await screen.findByTestId("track-output-json-preview");
    expect(jsonPreview.textContent).toContain('"alerta_robo_sugerida": true');

    // Go back to Entrada tab, disable embarcacion rule checkbox via label association, check Output JSON updates
    fireEvent.click(tabInput);
    const trustedCheckbox = screen.getByRole("checkbox", {
      name: /Exigir estado validado o confiable/i,
    }) as HTMLInputElement;
    expect(trustedCheckbox.checked).toBe(true);
    fireEvent.click(screen.getByText(/Exigir estado validado o confiable/i));
    expect(trustedCheckbox.checked).toBe(false);

    const embCheckbox = screen.getByLabelText(/Alertar categoría embarcacion/i);
    fireEvent.click(embCheckbox);

    fireEvent.click(tabOutput);
    expect(screen.getByTestId("track-output-json-preview").textContent).toContain(
      '"alerta_robo_sugerida": false',
    );

    // If a real API call fails afterwards (401/network), demo simulation banners remain visible because data shown is still demo
    vi.spyOn(trackOutputService, "executeClassifyV1").mockRejectedValueOnce(
      new Error("API key inválida (401)"),
    );
    fireEvent.click(tabInput);
    fireEvent.change(screen.getByLabelText(/X-API-Key de acceso/i), {
      target: { value: "wsa_bad_key" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );
    expect(
      await screen.findByText(/API key inválida \(401\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/estos valores ilustran el flujo visual/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Resultado simulado \(demo\)/i).length).toBeGreaterThanOrEqual(2);
  });

  it("executes real classify, requires ConfirmDialog for detections, shows Verificación & Código tabs, and keeps localStorage empty", async () => {
    const classifySpy = vi
      .spyOn(trackOutputService, "executeClassifyV1")
      .mockResolvedValue({
        results: [
          {
            track_key: "265-208287",
            final_class: "persona",
            status: "validado",
            prediction: {
              class: "persona",
              confidence: 0.96,
              margin: 0.71,
              reliable: true,
              probs: { persona: 0.96, embarcacion: 0.03, boya: 0.01 },
              model_id: "rf-prod-12",
            },
            source: { raw: "unknown", normalized: "desconocido" },
          },
        ],
      });
    const detSpy = vi
      .spyOn(trackOutputService, "executeDetectionsV1")
      .mockResolvedValue({
        received: 2,
        inserted: 2,
        tracks: 1,
        results: [],
      });

    wrap(<TrackOutputPage />);

    const apiKeyInput = await screen.findByLabelText(/X-API-Key de acceso/i);
    fireEvent.change(apiKeyInput, { target: { value: "wsa_live_secret_key" } });

    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );

    await waitFor(() => {
      expect(classifySpy).toHaveBeenCalledTimes(1);
    });
    expect(localStorage.length).toBe(0);

    // Check Verificación Analyzer tab renders source vs final_class inside its accessible tabpanel
    fireEvent.click(
      screen.getByRole("tab", { name: /Verificación Analyzer/i }),
    );
    const verificationPanel = await screen.findByRole("tabpanel", {
      name: /Verificación Analyzer/i,
    });
    expect(
      await within(verificationPanel).findByText(/desconocido/i),
    ).toBeInTheDocument();
    expect(within(verificationPanel).getByText(/rf-prod-12/i)).toBeInTheDocument();

    // Check Código de integración tab renders dynamic curl
    fireEvent.click(
      screen.getByRole("tab", { name: /Código de integración/i }),
    );
    expect(await screen.findByText(/curl -X POST/i)).toBeInTheDocument();

    // Switch to Ingesta en vivo (/v1/detections) via diagram node -> requires ConfirmDialog before execution
    fireEvent.click(screen.getByRole("tab", { name: /Entrada y API Key/i }));
    fireEvent.click(screen.getByRole("button", { name: /Ingesta en vivo/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );
    expect(detSpy).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Sí, ingerir y clasificar/i }),
    );
    await waitFor(() => {
      expect(detSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("blocks /apikeys query for non-admin users while allowing demo simulation and manual API key input", async () => {
    mockPerms.isAdmin = false;
    mockPerms.canMutate = false;
    mockPerms.isReadOnly = true;
    const keysSpy = vi.spyOn(integrationsService, "listApiKeys");

    wrap(<TrackOutputPage />);

    expect(
      await screen.findByLabelText(/X-API-Key de acceso/i),
    ).toBeInTheDocument();
    expect(keysSpy).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /Generar llave rápida/i }),
    ).not.toBeInTheDocument();
    // Non-admins can view sanitized server stream status but cannot create/delete server streams
    expect(
      await screen.findByText("Plataforma MultiRadar Norte"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Guardar stream 24\/7/i }),
    ).not.toBeInTheDocument();
  });

  it("manages 24/7 server WS streams for admins with sanitized URLs and ConfirmDialog deletion", async () => {
    const createSpy = vi.spyOn(wsStreamsService, "create").mockResolvedValue({
      id: "strm-2",
      name: "Centro Sur WS",
      url_masked: "ws://10.0.0.5/wsRadar?token=***",
      has_token: true,
      default_site_id: 310,
      channels: ["magosRadar"],
      enabled: true,
      auto_predict: true,
      runtime: {
        connected: false,
        status: "connecting",
        frames_rx: 0,
        points_ingested: 0,
        last_message_at: null,
        last_error: null,
        last_track_keys: [],
      },
    });
    const deleteSpy = vi
      .spyOn(wsStreamsService, "remove")
      .mockResolvedValue({ ok: true });

    wrap(<TrackOutputPage />);

    expect(
      await screen.findByText("Plataforma MultiRadar Norte"),
    ).toBeInTheDocument();
    expect(screen.getByText(/42 frames · 120 pts/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Nombre del stream WS/i), {
      target: { value: "Centro Sur WS" },
    });
    fireEvent.change(screen.getByLabelText(/URL del servidor wsRadar/i), {
      target: { value: "ws://10.0.0.5/wsRadar?token=abc" },
    });
    fireEvent.change(screen.getByLabelText(/Centro respaldo por defecto/i), {
      target: { value: "310" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar stream 24\/7/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Centro Sur WS",
          url: "ws://10.0.0.5/wsRadar?token=abc",
          default_site_id: 310,
        }),
      );
    });
    expect(localStorage.length).toBe(0);

    // Delete triggers ConfirmDialog first (even if delete rejects once, dialog closes or recovers without unhandled rejection)
    fireEvent.click(
      screen.getByRole("button", {
        name: /Eliminar stream Plataforma MultiRadar Norte/i,
      }),
    );
    expect(deleteSpy).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: /Sí, eliminar stream/i }),
    );
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("strm-1");
    });

    // Rejected test probe is caught gracefully inside UI handler (no unhandled rejection)
    vi.spyOn(wsStreamsService, "test").mockRejectedValueOnce(
      new Error("WS destino inaccesible"),
    );
    fireEvent.change(screen.getByLabelText(/URL del servidor wsRadar/i), {
      target: { value: "ws://10.0.0.5/bad" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Probar conexión/i }));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalled();
    });
  });

  it("switches to ws_radar node, buffers multi-radar frames with bolla->boya normalization, and classifies via /v1/classify or /v1/detections", async () => {
    const classifySpy = vi
      .spyOn(trackOutputService, "executeClassifyV1")
      .mockResolvedValue({
        results: [
          {
            track_key: "265-T4497278",
            final_class: "boya",
            status: "confiable",
            prediction: {
              class: "boya",
              confidence: 0.88,
              reliable: true,
              probs: { boya: 0.88, embarcacion: 0.1, persona: 0.02 },
              model_id: "rf-prod-12",
            },
            source: { raw: "bolla", normalized: "boya" },
          },
        ],
      });
    const detSpy = vi
      .spyOn(trackOutputService, "executeDetectionsV1")
      .mockResolvedValue({
        received: 1,
        inserted: 1,
        tracks: 1,
        results: [],
      });

    // Mock WebSocket constructor for live WS ingestion test
    const socketCloseSpy = vi.fn();
    const openedUrls: string[] = [];
    class FakeWebSocket {
      url: string;
      close = socketCloseSpy;
      onopen?: () => void;
      onmessage?: (ev: { data: string }) => void;
      onclose?: () => void;
      constructor(url: string) {
        this.url = url;
        openedUrls.push(url);
      }
    }
    vi.stubGlobal("WebSocket", FakeWebSocket);

    const { unmount } = wrap(<TrackOutputPage />);

    // Activate 5th input node: Stream WS (wsRadar)
    fireEvent.click(
      await screen.findByRole("button", { name: /Stream WS \(wsRadar\)/i }),
    );

    const siteInput = screen.getByLabelText(/ID de centro destino/i);
    fireEvent.change(siteInput, { target: { value: "265" } });

    // Accumulate default multi-radar frame into per-track buffer
    fireEvent.click(
      screen.getByRole("button", { name: /Acumular frame en buffer/i }),
    );
    expect(await screen.findByText(/T4497278 · 1pt \(boya\)/i)).toBeInTheDocument();

    // Connect live WebSocket URL in memory (token never written to localStorage)
    fireEvent.change(screen.getByLabelText(/URL WebSocket \(wsRadar\)/i), {
      target: { value: "ws://192.10.254.111/api-system/wsRadar?token=jwt_secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Conectar WS/i }));
    expect(openedUrls).toEqual([
      "ws://192.10.254.111/api-system/wsRadar?token=jwt_secret",
    ]);
    expect(localStorage.length).toBe(0);

    // Execute real /v1/classify with buffered wsRadar points
    fireEvent.change(screen.getByLabelText(/X-API-Key de acceso/i), {
      target: { value: "wsa_live_ws" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );
    await waitFor(() => {
      expect(classifySpy).toHaveBeenCalledTimes(1);
    });
    const sentPayload = classifySpy.mock.calls[0][1] as {
      points: Array<Record<string, unknown>>;
    };
    expect(sentPayload.points[0].track_id).toBe("T4497278");
    expect(sentPayload.points[0].clasificacion).toBe("boya");

    // Switching target action to Ingesta (/v1/detections) still gates on ConfirmDialog
    fireEvent.click(
      screen.getByRole("button", { name: /Ingestar en \/v1\/detections/i }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );
    expect(detSpy).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: /Sí, ingerir y clasificar/i }),
    );
    await waitFor(() => {
      expect(detSpy).toHaveBeenCalledTimes(1);
    });

    unmount();
    expect(socketCloseSpy).toHaveBeenCalled();
  });
});
