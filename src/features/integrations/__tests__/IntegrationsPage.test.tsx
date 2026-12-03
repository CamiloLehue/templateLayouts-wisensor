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
  });
});
