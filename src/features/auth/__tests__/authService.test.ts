import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzerHttp } from "@/services/analyzerHttp";
import {
  ANALYZER_AUTH_QUERY_KEY,
  authService,
  resolvePermissions,
} from "../services/auth.service";
import type { AnalyzerUser, BetterAuthExtendedUser } from "../types/auth.types";

function makeBetterUser(
  overrides: Partial<BetterAuthExtendedUser> = {},
): BetterAuthExtendedUser {
  const now = new Date("2026-01-01T00:00:00Z");
  return {
    id: "ba-1",
    email: "user@wisensor.cl",
    name: "Usuario Wisensor",
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeAnalyzerUser(
  overrides: Partial<AnalyzerUser> = {},
): AnalyzerUser {
  return {
    id: "an-1",
    email: "user@wisensor.cl",
    name: "Usuario Analizador",
    role: "operador",
    ...overrides,
  };
}

describe("authService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes the canonical TanStack Query key", () => {
    expect(ANALYZER_AUTH_QUERY_KEY).toEqual(["analyzer-auth", "me"]);
  });

  it("me() requests GET /auth/me with AbortSignal and returns user", async () => {
    const expected = makeAnalyzerUser({ role: "admin" });
    const getSpy = vi
      .spyOn(analyzerHttp, "get")
      .mockResolvedValueOnce({ user: expected });
    const controller = new AbortController();

    const user = await authService.me(controller.signal);

    expect(getSpy).toHaveBeenCalledWith("/auth/me", {
      signal: controller.signal,
    });
    expect(user).toEqual(expected);
    expect("login" in authService).toBe(false);
    expect("logout" in authService).toBe(false);
  });
});

describe("resolvePermissions", () => {
  it("returns unauthenticated permissions when both users are missing", () => {
    expect(resolvePermissions(null, null)).toEqual({
      role: null,
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: false,
      canMutate: false,
    });
    expect(resolvePermissions(undefined, undefined)).toEqual({
      role: null,
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: false,
      canMutate: false,
    });
  });

  it("enforces analyzer 'lector' safeguard even when BetterAuth user is superadmin", () => {
    const betterUser = makeBetterUser({
      role: "superadmin",
      is_superuser: true,
      type_client: 3,
    });
    const analyzerUser = makeAnalyzerUser({ role: "lector" });

    expect(resolvePermissions(betterUser, analyzerUser)).toEqual({
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    });
  });

  it("identifies superadmin from role, is_superuser, or type_client === 3", () => {
    expect(
      resolvePermissions(makeBetterUser({ role: "superadmin" }), null),
    ).toEqual({
      role: "superadmin",
      isSuperAdmin: true,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });

    expect(
      resolvePermissions(makeBetterUser({ is_superuser: true }), null),
    ).toEqual({
      role: "superadmin",
      isSuperAdmin: true,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });

    expect(
      resolvePermissions(makeBetterUser({ type_client: 3 }), null),
    ).toEqual({
      role: "superadmin",
      isSuperAdmin: true,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });
  });

  it("identifies admin from BetterAuth role, type_client === 2, or analyzer role", () => {
    expect(resolvePermissions(makeBetterUser({ role: "admin" }), null)).toEqual({
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });

    expect(
      resolvePermissions(makeBetterUser({ type_client: 2 }), null),
    ).toEqual({
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });

    expect(
      resolvePermissions(
        makeBetterUser({ role: "cliente" }),
        makeAnalyzerUser({ role: "admin" }),
      ),
    ).toEqual({
      role: "admin",
      isSuperAdmin: false,
      isAdmin: true,
      isReadOnly: false,
      canMutate: true,
    });
  });

  it("prioritizes analyzer operador role over BetterAuth cliente role", () => {
    const perms = resolvePermissions(
      makeBetterUser({ role: "cliente" }),
      makeAnalyzerUser({ role: "operador" }),
    );

    expect(perms).toEqual({
      role: "operador",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: false,
      canMutate: true,
    });
  });

  it("defaults BetterAuth user without explicit role or admin flags to 'cliente'", () => {
    expect(resolvePermissions(makeBetterUser(), null)).toEqual({
      role: "cliente",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: false,
      canMutate: true,
    });
  });

  it("marks BetterAuth user with role 'lector' as read-only when not admin", () => {
    expect(
      resolvePermissions(makeBetterUser({ role: "lector" }), null),
    ).toEqual({
      role: "lector",
      isSuperAdmin: false,
      isAdmin: false,
      isReadOnly: true,
      canMutate: false,
    });
  });
});
