import { Suspense, lazy, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconKey } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { registerServiceWorker } from "@/features/profile/services/pwa";
import { setAnalyzerSessionRequired } from "../hooks/analyzerSessionStore";
import { useAuthSession } from "../hooks/useAuthSession";
import { AnalyzerSessionModal } from "./AnalyzerSessionModal";

const LazyReportJobsTray = lazy(() =>
  import("@/features/reports/components/ReportJobsTray").then((m) => ({
    default: m.ReportJobsTray,
  })),
);

/**
 * Global bridge mounted by migrated analyzer pages that listens for HTTP 401
 * (`onUnauthorized`), opens `AnalyzerSessionModal` with the BetterAuth email,
 * refetches domain queries on successful authentication, and renders global
 * floating tools (re-open trigger and active report queue tray).
 */
export function AnalyzerSessionBridge() {
  const queryClient = useQueryClient();
  const {
    analyzerSessionRequired,
    analyzerUser,
    betterUser,
    clearAnalyzerSessionRequired,
  } = useAuthSession({ checkAnalyzerSession: true });
  const [dismissedAfter401, setDismissedAfter401] = useState(false);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  const [prevRequired, setPrevRequired] = useState(analyzerSessionRequired);
  if (analyzerSessionRequired !== prevRequired) {
    setPrevRequired(analyzerSessionRequired);
    if (analyzerSessionRequired) {
      setDismissedAfter401(false);
    }
  }

  const handleClose = () => {
    setDismissedAfter401(true);
    clearAnalyzerSessionRequired();
  };

  const handleAuthenticated = () => {
    setDismissedAfter401(false);
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] !== "auth",
    });
  };

  return (
    <>
      <AnalyzerSessionModal
        open={analyzerSessionRequired}
        onClose={handleClose}
        defaultEmail={betterUser?.email ?? ""}
        onAuthenticated={handleAuthenticated}
      />

      {dismissedAfter401 && !analyzerSessionRequired && (
        <div className="fixed bottom-4 right-4 z-40">
          <Button
            size="sm"
            variant="solid"
            onClick={() => setAnalyzerSessionRequired(true)}
            leftIcon={<IconKey size={14} />}
          >
            Iniciar sesión en Analizador
          </Button>
        </div>
      )}

      {Boolean(analyzerUser) && !analyzerSessionRequired && (
        <Suspense fallback={null}>
          <LazyReportJobsTray />
        </Suspense>
      )}
    </>
  );
}
