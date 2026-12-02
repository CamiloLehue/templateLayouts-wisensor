import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { resetAnalyzerSessionStore } from "../hooks/analyzerSessionStore";
import { authService } from "../services/auth.service";
import { AnalyzerSessionBridge } from "../components/AnalyzerSessionBridge";

const mockBetterState = vi.hoisted(() => ({
  user: { email: "operador@wisensor.cl", name: "Operador" },
  isAuthenticated: true,
  isLoading: false,
  signOut: vi.fn().mockResolvedValue(undefined),
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/libs/better-auth", () => ({
  useBetterSession: () => ({
    user: mockBetterState.user,
    isAuthenticated: mockBetterState.isAuthenticated,
    isLoading: mockBetterState.isLoading,
  }),
  useBetterAuth: () => ({
    signOut: mockBetterState.signOut,
  }),
}));

vi.mock("@/libs/sonner", () => ({
  useToast: () => mockToast,
}));

function SitesConsumer() {
  const q = useQuery({
    queryKey: ["sites"],
    queryFn: ({ signal }) => analyzerHttp.get<Array<{ name: string }>>("/sites", { signal }),
    retry: false,
  });
  if (q.isError) return <p>Error: {(q.error as Error).message}</p>;
  return <p>Centros: {(q.data ?? []).map((s) => s.name).join(", ")}</p>;
}

describe("AnalyzerSessionBridge", () => {
  afterEach(() => {
    cleanup();
    resetAnalyzerSessionStore();
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
  });

  it("opens AnalyzerSessionModal on HTTP 401, allows dismiss/reopen, and refetches domain queries on login", async () => {
    let authed = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (!authed) {
          return new Response(JSON.stringify({ detail: "Sesión requerida" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify([{ name: "Centro Quellón" }]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const loginSpy = vi
      .spyOn(authService, "login")
      .mockImplementation(async ({ email }) => {
        authed = true;
        return {
          id: "u-1",
          email,
          name: "Admin",
          role: "admin",
        };
      });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AnalyzerSessionBridge />
        <SitesConsumer />
      </QueryClientProvider>,
    );

    // 401 from /api/sites automatically opens the AnalyzerSessionModal with prefilled email
    expect(
      await screen.findByText("Autenticación del Analizador"),
    ).toBeInTheDocument();
    const emailInput = screen.getByLabelText(/Correo electrónico/i) as HTMLInputElement;
    expect(emailInput.value).toBe("operador@wisensor.cl");

    // Dismissing shows the subtle reopen pill
    fireEvent.click(screen.getByRole("button", { name: /Cancelar/i }));
    await waitFor(() => {
      expect(
        screen.queryByText("Autenticación del Analizador"),
      ).not.toBeInTheDocument();
    });
    const reopenBtn = await screen.findByRole("button", {
      name: /Iniciar sesión en Analizador/i,
    });
    fireEvent.click(reopenBtn);

    expect(
      await screen.findByText("Autenticación del Analizador"),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Contraseña/i), {
      target: { value: "clave1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Ingresar/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: "operador@wisensor.cl",
        password: "clave1234",
      });
    });

    // Domain queries automatically refetch once authenticated
    expect(
      await screen.findByText("Centros: Centro Quellón"),
    ).toBeInTheDocument();
  });
});
