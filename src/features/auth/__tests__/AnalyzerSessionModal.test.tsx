import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyzerHttpError } from "@/services/analyzerHttp";
import { AnalyzerSessionModal } from "../components/AnalyzerSessionModal";
import { ANALYZER_AUTH_QUERY_KEY, authService } from "../services/auth.service";
import type { AnalyzerUser } from "../types/auth.types";

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock("@/libs/sonner", () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: mockToastError,
    info: vi.fn(),
    warning: vi.fn(),
    promise: vi.fn(),
    dismiss: vi.fn(),
    dismissAll: vi.fn(),
  }),
}));

function renderWithQuery(ui: ReactNode, queryClient: QueryClient) {
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

const loggedUser: AnalyzerUser = {
  id: "an-7",
  email: "operador@wisensor.cl",
  name: "Operador",
  role: "operador",
};

describe("AnalyzerSessionModal", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockToastSuccess.mockReset();
    mockToastError.mockReset();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("does not render when open is false", () => {
    renderWithQuery(
      <AnalyzerSessionModal open={false} onClose={vi.fn()} />,
      queryClient,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("syncs defaultEmail when empty or on open without overwriting user input", () => {
    const { rerender } = renderWithQuery(
      <AnalyzerSessionModal
        open={true}
        onClose={vi.fn()}
        defaultEmail=""
      />,
      queryClient,
    );

    const emailInput = screen.getByLabelText(/correo/i) as HTMLInputElement;
    expect(emailInput.value).toBe("");

    rerender(
      <QueryClientProvider client={queryClient}>
        <AnalyzerSessionModal
          open={true}
          onClose={vi.fn()}
          defaultEmail="auto@wisensor.cl"
        />
      </QueryClientProvider>,
    );
    expect(emailInput.value).toBe("auto@wisensor.cl");

    fireEvent.change(emailInput, { target: { value: "manual@wisensor.cl" } });
    rerender(
      <QueryClientProvider client={queryClient}>
        <AnalyzerSessionModal
          open={true}
          onClose={vi.fn()}
          defaultEmail="nuevo@wisensor.cl"
        />
      </QueryClientProvider>,
    );
    expect(emailInput.value).toBe("manual@wisensor.cl");
  });

  it("validates empty email and password client-side and renders inline Alert error", async () => {
    const loginSpy = vi.spyOn(authService, "login");
    renderWithQuery(
      <AnalyzerSessionModal open={true} onClose={vi.fn()} />,
      queryClient,
    );

    const submitBtn = screen.getByRole("button", { name: /ingresar|conectar|iniciar/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/correo/i), {
      target: { value: "operador@wisensor.cl" },
    });
    fireEvent.click(submitBtn);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it("submits trimmed email, updates query cache, clears password, toasts success, and calls callbacks", async () => {
    const loginSpy = vi
      .spyOn(authService, "login")
      .mockResolvedValueOnce(loggedUser);
    const onClose = vi.fn();
    const onAuthenticated = vi.fn();

    renderWithQuery(
      <AnalyzerSessionModal
        open={true}
        onClose={onClose}
        defaultEmail="  operador@wisensor.cl  "
        onAuthenticated={onAuthenticated}
      />,
      queryClient,
    );

    const passwordInput = screen.getByLabelText(
      /contraseña/i,
    ) as HTMLInputElement;
    fireEvent.change(passwordInput, { target: { value: "pass123" } });

    fireEvent.click(
      screen.getByRole("button", { name: /ingresar|conectar|iniciar/i }),
    );

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    expect(loginSpy).toHaveBeenCalledWith({
      email: "operador@wisensor.cl",
      password: "pass123",
    });
    expect(queryClient.getQueryData(ANALYZER_AUTH_QUERY_KEY)).toEqual(
      loggedUser,
    );
    expect(passwordInput.value).toBe("");
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    expect(onAuthenticated).toHaveBeenCalledWith(loggedUser);
  });

  it("displays error message in Alert without closing modal when login fails", async () => {
    vi.spyOn(authService, "login").mockRejectedValueOnce(
      new AnalyzerHttpError("Credenciales inválidas", 401),
    );
    const onClose = vi.fn();
    const onAuthenticated = vi.fn();

    renderWithQuery(
      <AnalyzerSessionModal
        open={true}
        onClose={onClose}
        defaultEmail="operador@wisensor.cl"
        onAuthenticated={onAuthenticated}
      />,
      queryClient,
    );

    fireEvent.change(screen.getByLabelText(/contraseña/i), {
      target: { value: "wrong" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /ingresar|conectar|iniciar/i }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Credenciales inválidas");
    expect(onClose).not.toHaveBeenCalled();
    expect(onAuthenticated).not.toHaveBeenCalled();
  });
});
