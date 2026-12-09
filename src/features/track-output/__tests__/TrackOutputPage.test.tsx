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

describe("TrackOutputPage integration (unified UX)", () => {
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
          centro: "Centro Quellón",
          clase_fuente: "boatSmall",
          n_points: 30,
          duration_s: 120,
          speed_mean: 2.1,
          label: null,
          pred: "embarcacion",
          conf: 0.94,
          reliable: true,
          t_start: 1700000000,
          t_end: 1700000120,
        },
      ],
      total: 1,
      summary: { by_source: {} },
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

  it("auto-previews recent live tracks with JSON hidden by default, toggles Mostrar/Ocultar JSON, runs demo simulation, and updates Option A reactively", async () => {
    wrap(<TrackOutputPage />);

    expect(
      await screen.findByRole("article", {
        name: /Diagrama visual de flujo API de tracks/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /5\. Salidas API/i })).toHaveAttribute(
      "aria-current",
      "step",
    );

    // Recent track is immediately shown in "Cómo se ve la salida en vivo"
    const liveCard = await screen.findByRole("article", {
      name: /Salida en vivo para sistemas externos/i,
    });
    expect(
      await within(liveCard).findByText(/En vivo · Recientes del centro/i),
    ).toBeInTheDocument();
    expect(within(liveCard).getByText("265-208287")).toBeInTheDocument();
    expect(within(liveCard).getByText(/embarcacion/i)).toBeInTheDocument();

    // JSON preview starts collapsed with aria-expanded="false" and toggles open/closed
    const toggleJsonBtn = within(liveCard).getByRole("button", {
      name: /Mostrar JSON/i,
    });
    expect(toggleJsonBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("track-output-json-preview"),
    ).not.toBeInTheDocument();

    fireEvent.click(toggleJsonBtn);
    const hideJsonBtn = within(liveCard).getByRole("button", {
      name: /Ocultar JSON/i,
    });
    expect(hideJsonBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      await screen.findByTestId("track-output-json-preview"),
    ).toBeInTheDocument();

    // Switching to Contrato Nativo JSON v1 on auto-preview renders native { results } payload
    fireEvent.click(
      within(liveCard).getByRole("button", {
        name: /Contrato Nativo JSON v1/i,
      }),
    );
    const nativePreviewText = screen.getByTestId(
      "track-output-json-preview",
    ).textContent;
    expect(nativePreviewText).toContain('"results"');
    expect(nativePreviewText).not.toContain('"alerta_robo_sugerida"');

    fireEvent.click(
      within(liveCard).getByRole("button", {
        name: /Payload Alerta Anti-Robo/i,
      }),
    );
    expect(screen.getByTestId("track-output-json-preview").textContent).toContain(
      '"alerta_robo_sugerida"',
    );

    // Run visual demo simulation without API key -> JSON updates to simulado
    fireEvent.click(
      screen.getByRole("button", { name: /Simular flujo visual \(demo\)/i }),
    );
    expect(
      await screen.findByText(/estos valores ilustran el flujo visual/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Resultado simulado \(demo\)/i).length,
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("track-output-json-preview").textContent).toContain(
      '"alerta_robo_sugerida": true',
    );

    // Toggle Option A checkboxes (inside progressive disclosure) updates live JSON reactively
    const trustedCheckbox = screen.getByRole("checkbox", {
      name: /Exigir estado validado o confiable/i,
    }) as HTMLInputElement;
    expect(trustedCheckbox.checked).toBe(true);
    fireEvent.click(screen.getByText(/Exigir estado validado o confiable/i));
    expect(trustedCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByLabelText(/Alertar categoría embarcacion/i));
    expect(screen.getByTestId("track-output-json-preview").textContent).toContain(
      '"alerta_robo_sugerida": false',
    );

    // Collapse JSON again cleanly
    fireEvent.click(hideJsonBtn);
    expect(
      screen.queryByTestId("track-output-json-preview"),
    ).not.toBeInTheDocument();

    // If a subsequent real execution fails, demo simulation notice remains visible
    vi.spyOn(trackOutputService, "executeClassifyV1").mockRejectedValueOnce(
      new Error("API key inválida (401)"),
    );
    fireEvent.change(screen.getByLabelText(/X-API-Key de acceso/i), {
      target: { value: "wsa_bad_key" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Ejecutar contra API real/i }),
    );
    expect(await screen.findByText(/API key inválida \(401\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/estos valores ilustran el flujo visual/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Resultado simulado \(demo\)/i).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("executes real classify, requires ConfirmDialog for detections, shows live cards & snippets, and keeps localStorage empty", async () => {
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

    // Live output shows classified result directly without tab switching
    const liveCard = screen.getByRole("article", {
      name: /Salida en vivo para sistemas externos/i,
    });
    expect(await within(liveCard).findByText(/desconocido/i)).toBeInTheDocument();
    expect(within(liveCard).getByText(/rf-prod-12/i)).toBeInTheDocument();

    // Code integration section renders curl snippet
    expect(screen.getByText(/curl -X POST/i)).toBeInTheDocument();

    // Switching to Ingesta en vivo requires ConfirmDialog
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

  it("blocks /apikeys query and server WS mutations for non-admin users while showing stream status", async () => {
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

    // Switching to Radar WebSocket 24/7 shows live stream summary without admin creation form
    fireEvent.click(
      screen.getByRole("button", { name: /Radar WebSocket 24\/7/i }),
    );
    expect(
      await screen.findByText("Plataforma MultiRadar Norte"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Guardar stream 24\/7/i }),
    ).not.toBeInTheDocument();
  });

  it("integrates wsRadar buffer, live WS socket, and 24/7 server stream management inside the Radar WebSocket 24/7 channel", async () => {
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

    const socketCloseSpy = vi.fn();
    const openedUrls: string[] = [];
    class FakeWebSocket {
      url: string;
      close = socketCloseSpy;
      constructor(url: string) {
        this.url = url;
        openedUrls.push(url);
      }
    }
    vi.stubGlobal("WebSocket", FakeWebSocket);

    const { unmount } = wrap(<TrackOutputPage />);

    // Compact summary link switches to WebSocket 24/7 channel cleanly
    fireEvent.click(
      await screen.findByRole("button", { name: /Radar WebSocket 24\/7/i }),
    );

    expect(
      await screen.findByText("Plataforma MultiRadar Norte"),
    ).toBeInTheDocument();
    expect(screen.getByText(/42 frames · 120 pts/i)).toBeInTheDocument();

    // Buffer frame & live WS connection in memory
    fireEvent.click(
      screen.getByRole("button", { name: /Acumular frame en buffer/i }),
    );
    expect(
      await screen.findByText(/T4497278 · 1pt \(boya\)/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/URL WebSocket \(wsRadar\)/i), {
      target: { value: "ws://192.10.254.111/api-system/wsRadar?token=jwt_secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Conectar WS/i }));
    expect(openedUrls).toEqual([
      "ws://192.10.254.111/api-system/wsRadar?token=jwt_secret",
    ]);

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
    expect(sentPayload.points[0].clasificacion).toBe("boya");

    // Admin 24/7 server stream creation & ConfirmDialog deletion
    fireEvent.change(screen.getByLabelText(/Nombre del stream WS/i), {
      target: { value: "Centro Sur WS" },
    });
    fireEvent.change(screen.getByLabelText(/URL del servidor wsRadar/i), {
      target: { value: "ws://10.0.0.5/wsRadar?token=abc" },
    });
    fireEvent.change(screen.getByLabelText(/Centro respaldo por defecto/i), {
      target: { value: "310" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Guardar stream 24\/7/i }),
    );
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
    });
    expect(localStorage.length).toBe(0);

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

    unmount();
    expect(socketCloseSpy).toHaveBeenCalled();
  });
});
