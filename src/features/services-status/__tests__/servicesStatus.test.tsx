import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ServicesDotBar,
  ServiceStatusDot,
  ServicesStatusPage,
  servicesStatusService,
  useServices,
} from "../index";
import type { SystemServicesResponse } from "../types/servicesStatus.types";

const mockAuthState = vi.hoisted(() => ({
  isAuthenticated: true,
  analyzerUser: { id: "1", email: "admin@ast.cl", name: "Admin", role: "admin" },
}));

vi.mock("@/features/auth", () => ({
  AnalyzerSessionBridge: () => null,
  useAuthSession: () => mockAuthState,
}));

vi.mock("@/template/services-panel", () => ({
  ServicesPanel: () => <div data-testid="template-services-panel">Servicios Empresa</div>,
}));

const samplePayload: SystemServicesResponse = {
  summary: {
    green: 2,
    yellow: 1,
    red: 1,
    total: 4,
    overall: "red",
    checked_at: 1700000000,
    ms: 18.4,
  },
  services: [
    {
      id: "python",
      name: "API Python / FastAPI",
      category: "runtime",
      status: "green",
      version: "Python 3.14.6 · FastAPI 0.115",
      summary: "Proceso PID 123 activo",
      latency_ms: 1.2,
      details: { pid: 123 },
    },
    {
      id: "postgresql",
      name: "PostgreSQL Principal",
      category: "database",
      status: "green",
      version: "PostgreSQL 16.4",
      summary: "Conexión transaccional activa",
      latency_ms: 3.5,
      details: {},
    },
    {
      id: "mongodb",
      name: "MongoDB Fuente en Vivo",
      category: "database",
      status: "yellow",
      version: "PyMongo 4.10",
      summary: "Replicación pausada",
      latency_ms: 12.0,
      details: {},
    },
    {
      id: "duckdb",
      name: "DuckDB Analítico",
      category: "database",
      status: "red",
      version: "DuckDB 1.2.1",
      summary: "Error de prueba simulado",
      latency_ms: null,
      details: {},
    },
  ],
};

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </MemoryRouter>
    );
  };
}

describe("useServices, ServiceStatusDot & ServicesStatusPage", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    mockAuthState.isAuthenticated = true;
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    vi.spyOn(servicesStatusService, "getServices").mockResolvedValue(samplePayload);
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("useServices loads /system/services and exposes byId, getColor, counts, and refreshNow", async () => {
    const getSpy = vi.spyOn(servicesStatusService, "getServices");

    const { result } = renderHook(() => useServices(), {
      wrapper: makeWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.services).toHaveLength(4));

    expect(result.current.overall).toBe("red");
    expect(result.current.counts).toEqual({ green: 2, yellow: 1, red: 1, total: 4 });
    expect(result.current.getColor("python")).toBe("green");
    expect(result.current.getColor("mongodb")).toBe("yellow");
    expect(result.current.getColor("duckdb")).toBe("red");
    expect(result.current.byId.postgresql?.version).toBe("PostgreSQL 16.4");

    await result.current.refreshNow();
    expect(getSpy).toHaveBeenCalledWith(true);
  });

  it("ServiceStatusDot and ServicesDotBar render green, yellow, and red dots", async () => {
    render(
      <>
        <ServiceStatusDot status="green" label="Python" />
        <ServiceStatusDot status="yellow" label="MongoDB" />
        <ServiceStatusDot status="red" label="DuckDB" />
        <ServicesDotBar serviceIds={["python", "mongodb", "duckdb"]} />
      </>,
      { wrapper: makeWrapper(queryClient) },
    );

    await waitFor(() => {
      const dots = screen.getAllByRole("status");
      expect(dots.length).toBeGreaterThanOrEqual(6);
      expect(dots.some((el) => el.innerHTML.includes("bg-emerald-500"))).toBe(true);
      expect(dots.some((el) => el.innerHTML.includes("bg-amber-400"))).toBe(true);
      expect(dots.some((el) => el.innerHTML.includes("bg-rose-500"))).toBe(true);
    });
  });

  it("ServicesStatusPage renders active service cards, refreshes, and switches to company services tab", async () => {
    const getSpy = vi.spyOn(servicesStatusService, "getServices");

    render(<ServicesStatusPage />, { wrapper: makeWrapper(queryClient) });

    expect(await screen.findByText("API Python / FastAPI")).toBeInTheDocument();
    expect(screen.getByText("Python 3.14.6 · FastAPI 0.115")).toBeInTheDocument();
    expect(screen.getByText("PostgreSQL 16.4")).toBeInTheDocument();
    expect(screen.getByText("Error de prueba simulado")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Actualizar estado/i }));
    await waitFor(() => expect(getSpy).toHaveBeenCalledWith(true));

    fireEvent.click(screen.getByRole("button", { name: /Servicios asignados y logs/i }));
    expect(await screen.findByTestId("template-services-panel")).toBeInTheDocument();
  });
});
