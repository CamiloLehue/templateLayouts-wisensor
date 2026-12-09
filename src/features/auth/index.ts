export type {
  AnalyzerBackendRole,
  AnalyzerUser,
  AppRole,
  AuthPermissions,
  BetterAuthExtendedUser,
  BetterAuthRole,
} from "./types/auth.types";

export {
  ANALYZER_AUTH_QUERY_KEY,
  authService,
  resolvePermissions,
} from "./services/auth.service";

export {
  useAuthIdentity,
  useAuthSession,
  type UseAuthIdentityResult,
  type UseAuthSessionOptions,
  type UseAuthSessionResult,
} from "./hooks/useAuthSession";

export { usePermissions } from "./hooks/usePermissions";

export { AnalyzerSessionBridge } from "./components/AnalyzerSessionBridge";
