import { Suspense, lazy, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { registerServiceWorker } from "@/features/profile/services/pwa";
import { useToast } from "@/libs/sonner";
import { onUnauthorized } from "@/services/analyzerHttp";
import { ANALYZER_AUTH_QUERY_KEY } from "../services/auth.service";
import { useAuthSession } from "../hooks/useAuthSession";

const LazyReportJobsTray = lazy(() =>
  import("@/features/reports/components/ReportJobsTray").then((m) => ({
    default: m.ReportJobsTray,
  })),
);

/**
 * Puente global de sesión BetterAuth: registra el Service Worker PWA tras
 * autenticar, monta la bandeja flotante de informes (`ReportJobsTray`) e
 * invalida la caché de perfil ante respuestas HTTP `401` sin abrir segundo login.
 */
export function AnalyzerSessionBridge() {
  const { isAuthenticated, analyzerUser } = useAuthSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const swAttemptedRef = useRef(false);
  const unauthorizedNotifiedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      swAttemptedRef.current = false;
      unauthorizedNotifiedRef.current = false;
      return;
    }
    if (!swAttemptedRef.current) {
      swAttemptedRef.current = true;
      void registerServiceWorker();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    return onUnauthorized(() => {
      queryClient.invalidateQueries({ queryKey: ANALYZER_AUTH_QUERY_KEY });
      if (!unauthorizedNotifiedRef.current) {
        unauthorizedNotifiedRef.current = true;
        toast.error("Tu sesión expiró o no es válida. Vuelve a iniciar sesión.");
      }
    });
  }, [queryClient, toast]);

  if (!analyzerUser) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <LazyReportJobsTray />
    </Suspense>
  );
}
