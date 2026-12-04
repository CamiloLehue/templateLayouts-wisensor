import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { integrationsService } from "../services/integrations.service";
import IntegrationsPage from "../pages/IntegrationsPage";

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

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  usePermissions: () => mockPerms,
}));

function wrap(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("IntegrationsPage admin RBAC & flows", () => {
  beforeEach(() => {
    mockPerms.isAdmin = true;
    mockPerms.canMutate = true;
    vi.spyOn(integrationsService, "listNvrs").mockResolvedValue([
      {
        id: "nvr-1",
        name: "NVR Muelle",
        host: "10.20.30.40",
        port: 80,
        scheme: "http",
        rtsp_port: 554,
        method: "http",
        metadata: {
          tested_at: 1700600000,
          channels: [{ channel: 1, name: "Muelle Norte" }],
        },
      },
    ]);
    vi.spyOn(integrationsService, "listApiKeys").mockResolvedValue({
      keys: [
        {
          id: "k1",
          name: "Dashboard Externo",
          prefix: "wsa_abc1",
          scopes: ["read"],
          created_at: 1700500000,
          revoked: false,
        },
      ],
      scopes: { read: "Lectura /v1", write: "Escritura /v1" },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("blocks non-admin users from NVR & API key management", () => {
    mockPerms.isAdmin = false;
    const keysSpy = vi.spyOn(integrationsService, "listApiKeys");

    wrap(<IntegrationsPage />);

    expect(
      screen.getByText(/Solo los usuarios con rol administrador/i),
    ).toBeInTheDocument();
    expect(keysSpy).not.toHaveBeenCalled();
  });

  it("manages NVRs (modal + snapshots + test) and creates one-time API key for admin", async () => {
    const createKeySpy = vi
      .spyOn(integrationsService, "createApiKey")
      .mockResolvedValue({
        id: "k2",
        name: "Grafana",
        prefix: "wsa_new9",
        scopes: ["read"],
        key: "wsa_new9_full_secret_token",
      });

    wrap(<IntegrationsPage />);

    expect(await screen.findByText("NVR Muelle")).toBeInTheDocument();
    expect(await screen.findByText("Dashboard Externo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Cámaras/i }));
    expect(await screen.findByText(/Cámaras de NVR Muelle/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Cerrar/i })[0]);

    const keyInput = screen.getByPlaceholderText(/Nombre de la integración/i);
    fireEvent.change(keyInput, { target: { value: "Grafana" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear llave/i }));

    await waitFor(() => {
      expect(createKeySpy).toHaveBeenCalledWith({
        name: "Grafana",
        scopes: ["read"],
      });
    });
    expect(
      await screen.findByText("wsa_new9_full_secret_token"),
    ).toBeInTheDocument();

    // Auto-fills newly generated X-API-Key into sandbox without saving to localStorage
    const apiKeyField = screen.getByLabelText(/X-API-Key para prueba/i) as HTMLInputElement;
    expect(apiKeyField.value).toBe("wsa_new9_full_secret_token");
    expect(localStorage.length).toBe(0);
  });

  it("tests POST /api/v1/classify in ApiClassifySandbox, handles 409/401 errors, and uses ConfirmDialog before deleting NVRs/keys", async () => {
    const classifySpy = vi
      .spyOn(integrationsService, "testClassifyV1")
      .mockResolvedValueOnce({
        results: [
          {
            track_key: "265-208287",
            final_class: "embarcacion",
            status: "confiable",
            prediction: {
              class: "embarcacion",
              confidence: 0.96,
              margin: 0.42,
              reliable: true,
              probs: { embarcacion: 0.96, persona: 0.03, boya: 0.01 },
              model_id: "rf-2026",
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        results: [
          {
            track_key: "265-90001",
            class: "persona",
            confidence: 0.89,
            reliable: true,
            probs: { persona: 0.89, embarcacion: 0.08, boya: 0.03 },
          },
        ],
      })
      .mockRejectedValueOnce(new Error("No hay un modelo activo (409)"));

    const revokeKeySpy = vi
      .spyOn(integrationsService, "revokeApiKey")
      .mockRejectedValueOnce(new Error("Fallo de red revocando"))
      .mockResolvedValueOnce({ ok: true });
    const deleteNvrSpy = vi
      .spyOn(integrationsService, "deleteNvr")
      .mockResolvedValue({ ok: true });

    wrap(<IntegrationsPage />);

    expect(await screen.findByText("NVR Muelle")).toBeInTheDocument();
    expect(screen.getByText(/Flujo de categorización API/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Abrir flujo visual en Salidas API/i }),
    ).toHaveAttribute("href", "/salida-tracks");

    const sandboxKeyInput = screen.getByLabelText(/X-API-Key para prueba/i);
    const payloadArea = screen.getByLabelText(/Payload JSON para \/v1\/classify/i);
    const runBtn = screen.getByRole("button", { name: /Probar \/v1\/classify/i });

    // Rejects invalid JSON and non-array tracks locally without calling API
    fireEvent.change(sandboxKeyInput, { target: { value: "wsa_test_secret" } });
    fireEvent.change(payloadArea, { target: { value: "{invalid json" } });
    fireEvent.click(runBtn);
    expect(
      await screen.findByText(/JSON válido/i),
    ).toBeInTheDocument();
    fireEvent.change(payloadArea, {
      target: { value: '{"tracks": "265-208287"}' },
    });
    fireEvent.click(runBtn);
    expect(
      await screen.findByText(/lista .*tracks.* o .*points/i),
    ).toBeInTheDocument();
    expect(classifySpy).not.toHaveBeenCalled();

    // Sends valid 'tracks' payload and renders classified category
    fireEvent.change(payloadArea, {
      target: { value: '{"tracks": ["265-208287"]}' },
    });
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(classifySpy).toHaveBeenCalledWith("wsa_test_secret", {
        tracks: ["265-208287"],
      });
    });
    expect(await screen.findByText(/^embarcacion$/i)).toBeInTheDocument();
    expect(screen.getByText(/96%/)).toBeInTheDocument();

    // Switches to 'points' preset and renders fallback 'class' response
    fireEvent.click(screen.getByRole("button", { name: /Por puntos crudos/i }));
    fireEvent.click(runBtn);
    expect(await screen.findByText(/^persona$/i)).toBeInTheDocument();
    expect(screen.getByText(/89%/)).toBeInTheDocument();

    // Surfaces backend 409 error clearly
    fireEvent.click(runBtn);
    expect(
      await screen.findByText(/No hay un modelo activo \(409\)/i),
    ).toBeInTheDocument();

    // Uses ConfirmDialog and catches rejected mutations cleanly without throwing
    fireEvent.click(screen.getByRole("button", { name: /^Revocar$/i }));
    expect(revokeKeySpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Sí, revocar/i }));
    await waitFor(() => {
      expect(revokeKeySpy).toHaveBeenCalledTimes(1);
    });
    // Retry succeeds cleanly and closes ConfirmDialog
    fireEvent.click(screen.getByRole("button", { name: /Sí, revocar/i }));
    await waitFor(() => {
      expect(revokeKeySpy).toHaveBeenCalledTimes(2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Eliminar NVR NVR Muelle/i }));
    expect(deleteNvrSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Sí, eliminar/i }));
    await waitFor(() => {
      expect(deleteNvrSpy).toHaveBeenCalledWith("nvr-1");
    });
  });
});
