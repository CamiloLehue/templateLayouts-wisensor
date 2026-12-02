import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { IconKey } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { setAnalyzerSessionRequired } from "../hooks/analyzerSessionStore";
import { useAuthSession } from "../hooks/useAuthSession";
import { AnalyzerSessionModal } from "./AnalyzerSessionModal";

/**
 * Global bridge mounted by migrated analyzer pages that listens for HTTP 401
 * (`onUnauthorized`), opens `AnalyzerSessionModal` with the BetterAuth email,
 * refetches domain queries on successful authentication, and offers a quick
 * floating re-open trigger if dismissed while `:8090` remains unauthenticated.
 */
export function AnalyzerSessionBridge() {
  const queryClient = useQueryClient();
  const { analyzerSessionRequired, betterUser, clearAnalyzerSessionRequired } =
    useAuthSession();
  const [dismissedAfter401, setDismissedAfter401] = useState(false);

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
    </>
  );
}
