import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYZER_AUTH_QUERY_KEY } from "../services/auth.service";
import { resetAnalyzerSessionStore } from "../hooks/analyzerSessionStore";
import { useAuthSession } from "../hooks/useAuthSession";
import { usePermissions } from "../hooks/usePermissions";
import type { AnalyzerUser, BetterAuthExtendedUser } from "../types/auth.types";

const mockUseBetterSession = vi.fn();
const mockUseBetterAuth = vi.fn();

vi.mock("@/libs/better-auth", () => ({
  useBetterSession: () => mockUseBetterSession(),
  useBetterAuth: () => mockUseBetterAuth(),
}));

const unauthorizedListeners = new Set<() => void>();
const mockHttpGet = vi.fn();
const mockHttpPost = vi.fn();

vi.mock("@/services/analyzerHttp", async () => {
  const actual = await vi.importActual<typeof import("@/services/analyzerHttp")>(
    "@/services/analyzerHttp",
  );
  return {
    ...actual,
    analyzerHttp: {
      ...actual.analyzerHttp,
      get: (...args: unknown[]) => mockHttpGet(...args),
      post: (...args: unknown[]) => mockHttpPost(...args),
    },
    onUnauthorized: (cb: () => void) => {
      unauthorizedListeners.add(cb);
      return () => {
        unauthorizedListeners.delete(cb);
      };
    },
  };
});

function emitUnauthorized() {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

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

describe("useAuthSession", () => {
  let queryClient: QueryClient;
  let mockSignOut: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetAnalyzerSessionStore();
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
    mockHttpPost.mockReset();
    unauthorizedListeners.clear();
  });

  afterEach(() => {
    cleanup();
    resetAnalyzerSessionStore();
    queryClient.clear();
    vi.clearAllMocks();
  });

  it("does not query /auth/me by default when checkAnalyzerSession is omitted", () => {
    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    expect(mockHttpGet).not.toHaveBeenCalled();
    expect(result.current.betterUser).toEqual(sampleBetterUser);
    expect(result.current.analyzerUser).toBeNull();
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.analyzerSessionRequired).toBe(false);
  });

  it("queries /auth/me when checkAnalyzerSession is true and user is authenticated", async () => {
    mockHttpGet.mockResolvedValueOnce({ user: sampleAnalyzerUser });

    const { result } = renderHook(
      () => useAuthSession({ checkAnalyzerSession: true }),
      { wrapper: createWrapper(queryClient) },
    );

    await waitFor(() => {
      expect(result.current.analyzerUser).toEqual(sampleAnalyzerUser);
    });

    expect(mockHttpGet).toHaveBeenCalledTimes(1);
    expect(mockHttpGet.mock.calls[0][0]).toBe("/auth/me");
  });

  it("does not query /auth/me when checkAnalyzerSession is true but user is not authenticated", () => {
    mockUseBetterSession.mockReturnValue({
      session: null,
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });

    const { result } = renderHook(
      () => useAuthSession({ checkAnalyzerSession: true }),
      { wrapper: createWrapper(queryClient) },
    );

    expect(mockHttpGet).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.analyzerUser).toBeNull();
  });

  it("subscribes to onUnauthorized, marks analyzerSessionRequired, and clears it via clearAnalyzerSessionRequired", () => {
    const { result, unmount } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    expect(unauthorizedListeners.size).toBe(1);

    act(() => {
      emitUnauthorized();
    });
    expect(result.current.analyzerSessionRequired).toBe(true);

    act(() => {
      result.current.clearAnalyzerSessionRequired();
    });
    expect(result.current.analyzerSessionRequired).toBe(false);

    unmount();
    expect(unauthorizedListeners.size).toBe(0);
  });

  it("loginAnalyzer updates query cache and resets analyzerSessionRequired", async () => {
    mockHttpPost.mockResolvedValueOnce({ user: sampleAnalyzerUser });

    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    act(() => {
      emitUnauthorized();
    });
    expect(result.current.analyzerSessionRequired).toBe(true);

    let loggedInUser: AnalyzerUser | undefined;
    await act(async () => {
      loggedInUser = await result.current.loginAnalyzer({
        email: "admin@wisensor.cl",
        password: "secret",
      });
    });

    expect(loggedInUser).toEqual(sampleAnalyzerUser);
    expect(mockHttpPost).toHaveBeenCalledWith("/auth/login", {
      email: "admin@wisensor.cl",
      password: "secret",
    });
    expect(queryClient.getQueryData(ANALYZER_AUTH_QUERY_KEY)).toEqual(
      sampleAnalyzerUser,
    );
    expect(result.current.analyzerUser).toEqual(sampleAnalyzerUser);
    expect(result.current.analyzerSessionRequired).toBe(false);
  });

  it("signOut logs out analyzer (ignoring errors), removes query cache, clears flag, and calls betterAuth.signOut", async () => {
    queryClient.setQueryData(ANALYZER_AUTH_QUERY_KEY, sampleAnalyzerUser);
    mockHttpPost.mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => useAuthSession(), {
      wrapper: createWrapper(queryClient),
    });

    act(() => {
      emitUnauthorized();
    });
    expect(result.current.analyzerSessionRequired).toBe(true);

    await act(async () => {
      await result.current.signOut();
    });

    expect(mockHttpPost).toHaveBeenCalledWith("/auth/logout", {});
    expect(queryClient.getQueryData(ANALYZER_AUTH_QUERY_KEY)).toBeUndefined();
    expect(result.current.analyzerSessionRequired).toBe(false);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("synchronizes analyzerSessionRequired across multiple consumers with a single onUnauthorized listener without re-rendering usePermissions", async () => {
    mockHttpPost.mockResolvedValueOnce({ user: sampleAnalyzerUser });
    let standalonePermRenders = 0;

    const { result } = renderHook(
      () => {
        const consumerA = useAuthSession();
        const consumerB = useAuthSession();
        return { consumerA, consumerB };
      },
      { wrapper: createWrapper(queryClient) },
    );

    const { result: standalonePermResult } = renderHook(
      () => {
        standalonePermRenders += 1;
        return usePermissions();
      },
      { wrapper: createWrapper(queryClient) },
    );

    expect(unauthorizedListeners.size).toBe(1);
    const rendersBeforeUnauthorized = standalonePermRenders;

    act(() => {
      emitUnauthorized();
    });

    expect(result.current.consumerA.analyzerSessionRequired).toBe(true);
    expect(result.current.consumerB.analyzerSessionRequired).toBe(true);
    expect(standalonePermRenders).toBe(rendersBeforeUnauthorized);
    expect(standalonePermResult.current.role).toBe("admin");

    act(() => {
      result.current.consumerA.clearAnalyzerSessionRequired();
    });

    expect(result.current.consumerA.analyzerSessionRequired).toBe(false);
    expect(result.current.consumerB.analyzerSessionRequired).toBe(false);
    expect(standalonePermRenders).toBe(rendersBeforeUnauthorized);

    act(() => {
      emitUnauthorized();
    });
    expect(result.current.consumerB.analyzerSessionRequired).toBe(true);

    await act(async () => {
      await result.current.consumerA.loginAnalyzer({
        email: "admin@wisensor.cl",
        password: "secret",
      });
    });

    expect(result.current.consumerA.analyzerSessionRequired).toBe(false);
    expect(result.current.consumerB.analyzerSessionRequired).toBe(false);
    expect(result.current.consumerB.analyzerUser).toEqual(sampleAnalyzerUser);
    expect(standalonePermResult.current.role).toBe("admin");
  });
});

describe("usePermissions", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    resetAnalyzerSessionStore();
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

  it("computes permissions from both BetterAuth and Analyzer sessions", async () => {
    mockHttpGet.mockResolvedValueOnce({
      user: { ...sampleAnalyzerUser, role: "lector" },
    });

    const { result } = renderHook(
      () => usePermissions({ checkAnalyzerSession: true }),
      { wrapper: createWrapper(queryClient) },
    );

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
