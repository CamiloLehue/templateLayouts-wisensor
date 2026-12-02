export type {
  AnalyzerBackendRole,
  AnalyzerLoginPayload,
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
  useAuthSession,
  type UseAuthSessionOptions,
  type UseAuthSessionReturn,
} from "./hooks/useAuthSession";

export { usePermissions } from "./hooks/usePermissions";

export {
  AnalyzerSessionModal,
  type AnalyzerSessionModalProps,
} from "./components/AnalyzerSessionModal";

export { AnalyzerSessionBridge } from "./components/AnalyzerSessionBridge";
