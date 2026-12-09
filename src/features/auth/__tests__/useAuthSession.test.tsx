import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYZER_AUTH_QUERY_KEY } from "../services/auth.service";
import { useAuthSession } from "../hooks/useAuthSession";
import { usePermissions } from "../hooks/usePermissions";
import type { AnalyzerUser, BetterAuthExtendedUser } from "../types/auth.types";

const mockUseBetterSession = vi.fn();
const mockUseBetterAuth = vi.fn();

vi.mock("@/libs/better-auth", () => ({
  useBetterSession: () => mockUseBetterSession(),
  useBetterAuth: () => mockUseBetterAuth(),
}));

const mockHttpGet = vi.fn();

vi.mock("@/services/analyzerHttp", async () => {
  const actual = await vi.importActual<typeof import("@/services/analyzerHttp")>(
    "@/services/analyzerHttp",
  );
  return {
    ...actual,
    analyzerHttp: {
      ...actual.analyzerHttp,
      get: (...args: unknown[]) => mockHttpGet(...args),
    },
  };
});

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

const sampleBetterUser: BetterAuthExtendedUser = {
  id: "ba-1",
  email: "admin@wisensor.cl",
  name: "Admin",
  emailVerified: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  role: "admin",
};

const sampleAnalyzerUser: AnalyzerUser = {
  id: "an-1",
  email: "admin@wisensor.cl",
  name: "Admin Analizador",
  role: "admin",
};

describe("useAuthSession (unified BetterAuth session)", () => {
  let queryClient: QueryClient;
  let mockSignOut: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    mockSignOut = vi.fn().mockResolvedValue(undefined);
    mockUseBetterSession.mockReturnValue({
      session: { id: "sess-1" },
      user: sampleBetterUser,
      isAuthenticated: true,
      isLoading: false,
    });
    mockUseBetterAuth.mockReturnValue({
      signOut: mockSignOut,
      isLoading: false,
      error: null,
      signIn: { email: vi.fn(), social: vi.fn() },
      signUp: vi.fn(),
      refreshSession: vi.fn(),
    });
    mockHttpGet.mockReset();
    mockHttpGet.mockResolvedValue({ user: sampleAnalyzerUser });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.clearAllMocks();
  });

  it("automatically queries /auth/me using BetterAuth JWT when authenticated", async () => {
    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    expect(result.current.betterUser).toEqual(sampleBetterUser);
    expect(result.current.isAuthenticated).toBe(true);
    expect("analyzerSessionRequired" in result.current).toBe(false);
    expect("loginAnalyzer" in result.current).toBe(false);

    await waitFor(() => {
      expect(result.current.analyzerUser).toEqual(sampleAnalyzerUser);
    });

    expect(mockHttpGet).toHaveBeenCalledTimes(1);
    expect(mockHttpGet.mock.calls[0][0]).toBe("/auth/me");
  });

  it("skips /auth/me when checkAnalyzerSession is explicitly false", () => {
    const { result } = renderHook(
      () => useAuthSession({ checkAnalyzerSession: false }),
      { wrapper: createWrapper(queryClient) },
    );

    expect(mockHttpGet).not.toHaveBeenCalled();
    expect(result.current.betterUser).toEqual(sampleBetterUser);
    expect(result.current.analyzerUser).toBeNull();
  });

  it("does not query /auth/me when user is not authenticated", () => {
    mockUseBetterSession.mockReturnValue({
      session: null,
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    expect(mockHttpGet).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.analyzerUser).toBeNull();
  });

  it("signOut clears analyzer query cache and calls betterAuth.signOut without /auth/logout", async () => {
    queryClient.setQueryData(ANALYZER_AUTH_QUERY_KEY, sampleAnalyzerUser);

    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(queryClient.getQueryData(ANALYZER_AUTH_QUERY_KEY)).toBeUndefined();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe("usePermissions", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mockUseBetterSession.mockReturnValue({
      session: { id: "sess-1" },
      user: { ...sampleBetterUser, role: "superadmin" },
      isAuthenticated: true,
      isLoading: false,
    });
    mockUseBetterAuth.mockReturnValue({
      signOut: vi.fn(),
      isLoading: false,
      error: null,
      signIn: { email: vi.fn(), social: vi.fn() },
      signUp: vi.fn(),
      refreshSession: vi.fn(),
    });
    mockHttpGet.mockReset();
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
  });

  it("computes permissions from unified BetterAuth + /auth/me role", async () => {
    mockHttpGet.mockResolvedValueOnce({
      user: { ...sampleAnalyzerUser, role: "lector" },
    });

    const { result } = renderHook(() => usePermissions(), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => {
      expect(result.current.role).toBe("lector");
    });

    expect(result.current).toEqual({
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    });
  });
});
