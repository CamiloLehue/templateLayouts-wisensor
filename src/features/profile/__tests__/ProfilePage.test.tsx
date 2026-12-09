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
  UserProfilePanel: () => (
    <div data-testid="template-user-profile">Panel Plantilla</div>
  ),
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

describe("ProfilePage (sin biometría)", () => {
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
        last_login_at: 1700080000,
      },
    ]);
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

  it("renders Cuenta y dispositivos by default without biometric tabs or badges, and switches to Empresa y servicios", async () => {
    const updateNameSpy = vi.spyOn(profileService, "updateName").mockResolvedValue({
      ...mockAuthState.analyzerUser,
      name: "Admin Editado",
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: /Mi perfil/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rostro y voz/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/rostro vinculad/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/voz vinculad/i)).not.toBeInTheDocument();
    expect(await screen.findByText("Chrome macOS")).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Nombre con el que el sistema te saluda/i);
    fireEvent.change(nameInput, { target: { value: "Admin Editado" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar nombre/i }));
    await waitFor(() => expect(updateNameSpy).toHaveBeenCalledWith("Admin Editado"));

    fireEvent.click(screen.getByRole("button", { name: /Empresa y servicios/i }));
    expect(await screen.findByTestId("template-user-profile")).toBeInTheDocument();
  });

  it("renders Usuarios y seguridad without biometric threshold forms or face/voice columns", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Usuarios y seguridad/i }));
    const emailMatches = await screen.findAllByText("admin@wisensor.cl");
    expect(emailMatches.length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Umbrales biométricos/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Rostro \/ Voz/i)).not.toBeInTheDocument();
  });
});
