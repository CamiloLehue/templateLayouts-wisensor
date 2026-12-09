import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import { AnalyzerSessionBridge } from "../components/AnalyzerSessionBridge";

const mockBetterState = vi.hoisted(() => ({
  user: { email: "operador@wisensor.cl", name: "Operador", role: "admin" },
  isAuthenticated: true,
  isLoading: false,
  signOut: vi.fn().mockResolvedValue(undefined),
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));

const mockRegisterSW = vi.hoisted(() => vi.fn());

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

vi.mock("@/features/profile/services/pwa", () => ({
  registerServiceWorker: () => mockRegisterSW(),
}));

vi.mock("@/features/reports/components/ReportJobsTray", () => ({
  ReportJobsTray: () => <div data-testid="report-jobs-tray" />,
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
    vi.restoreAllMocks();
    mockToast.success.mockReset();
    mockToast.error.mockReset();
    mockRegisterSW.mockReset();
  });

  it("mounts ReportJobsTray when authenticated without rendering a secondary login modal on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/auth/me")) {
          return new Response(
            JSON.stringify({
              user: {
                id: "u-1",
                email: "operador@wisensor.cl",
                name: "Operador",
                role: "admin",
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ detail: "Sesión expirada" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AnalyzerSessionBridge />
        <SitesConsumer />
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId("report-jobs-tray")).toBeInTheDocument();
    await waitFor(() => expect(mockRegisterSW).toHaveBeenCalledTimes(1));

    // Nunca muestra modal ni botón secundario de segundo login
    await waitFor(() =>
      expect(screen.getByText(/Error:/i)).toBeInTheDocument(),
    );
    expect(
      screen.queryByText("Autenticación del Analizador"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Iniciar sesión en Analizador/i }),
    ).not.toBeInTheDocument();
  });
});
