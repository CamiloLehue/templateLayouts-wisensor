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
import ProfilePage from "../pages/ProfilePage";
import { profileService } from "../services/profile.service";

const mockAuthState = vi.hoisted(() => ({
  analyzerUser: {
    id: "u1",
    email: "admin@wisensor.cl",
    name: "Admin AST",
    role: "admin" as "admin" | "operador" | "lector",
    face_enrolled: true,
    voice_enrolled: false,
    session_method: "password",
  },
  betterUser: { email: "admin@wisensor.cl", name: "Admin AST" },
  isAuthenticated: true,
  isLoading: false,
}));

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
  ANALYZER_AUTH_QUERY_KEY: ["auth", "analyzer", "me"],
  useAuthSession: () => mockAuthState,
  usePermissions: () => mockPerms,
}));

vi.mock("@/template/user-profile", () => ({
  UserProfilePanel: () => <div data-testid="template-user-profile">Panel Plantilla</div>,
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function renderPage(initialEntry = "/template/perfil") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <ProfilePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ProfilePage", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPerms.isAdmin = true;
    mockAuthState.analyzerUser.role = "admin";

    vi.spyOn(profileService, "listDevices").mockResolvedValue([
      {
        id: "dev-1",
        name: "Chrome macOS",
        created_at: 1700000000,
        last_used_at: 1700080000,
        revoked: false,
      },
    ]);
    vi.spyOn(profileService, "listUsers").mockResolvedValue([
      {
        id: "u1",
        email: "admin@wisensor.cl",
        name: "Admin AST",
        role: "admin",
        active: true,
        face_enrolled: true,
        voice_enrolled: false,
        last_login_at: 1700080000,
      },
    ]);
    vi.spyOn(profileService, "getThresholds").mockResolvedValue({
      face_max_dist: 0.48,
      voice_max_z: 2.2,
      phrase_min: 0.5,
      mouth_motion_min: 0.02,
      require_voice: true,
      require_liveness: true,
    });
    vi.spyOn(profileService, "getAuthLog").mockResolvedValue([
      {
        at: 1700080000,
        email: "admin@wisensor.cl",
        method: "password",
        ok: true,
        ip: "127.0.0.1",
      },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("renders ProfilePage with biometric status badges, devices/account tab, and template company panel", async () => {
    const updateNameSpy = vi.spyOn(profileService, "updateName").mockResolvedValue({
      ...mockAuthState.analyzerUser,
      name: "Admin Editado",
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: /Mi perfil/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/rostro vinculado/i)).toBeInTheDocument();
    expect(screen.getByText(/voz pendiente/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Cuenta y dispositivos/i }));
    expect(await screen.findByText("Chrome macOS")).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Nombre con el que el sistema te saluda/i);
    fireEvent.change(nameInput, { target: { value: "Admin Editado" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nombre/i }));
    await waitFor(() => expect(updateNameSpy).toHaveBeenCalledWith("Admin Editado"));

    fireEvent.click(screen.getByRole("button", { name: /Empresa y servicios/i }));
    expect(await screen.findByTestId("template-user-profile")).toBeInTheDocument();
  });

  it("renders Admin Security tab for admin users and saves biometric thresholds", async () => {
    const saveThSpy = vi.spyOn(profileService, "saveThresholds").mockResolvedValue({
      face_max_dist: 0.45,
      voice_max_z: 2.2,
      phrase_min: 0.5,
      mouth_motion_min: 0.02,
      require_voice: true,
      require_liveness: true,
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Usuarios y seguridad/i }));
    const emailMatches = await screen.findAllByText("admin@wisensor.cl");
    expect(emailMatches.length).toBeGreaterThanOrEqual(2);
    expect(await screen.findByText(/Umbrales biométricos/i)).toBeInTheDocument();

    const faceDistInput = screen.getByLabelText(/Distancia facial máx\./i) as HTMLInputElement;
    fireEvent.change(faceDistInput, { target: { value: "0." } });
    expect(faceDistInput.value).toBe("0.");
    fireEvent.change(faceDistInput, { target: { value: "0.42" } });
    expect(faceDistInput.value).toBe("0.42");

    fireEvent.click(screen.getByRole("button", { name: /Guardar umbrales/i }));
    await waitFor(() =>
      expect(saveThSpy).toHaveBeenCalledWith(
        expect.objectContaining({ face_max_dist: 0.42 }),
      ),
    );
  });
});
