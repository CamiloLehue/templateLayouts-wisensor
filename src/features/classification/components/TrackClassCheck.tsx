import { useState } from "react";
import { Alert } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { useTrackAssessment } from "../hooks/useClassCheck";
import { CLASS_PAIRS } from "../libs/classCheckConstants";
import type { TrackPairSelection } from "../types/classification.types";
import { ClassVerdict } from "./ClassVerdict";
import { PairPicker } from "./PairPicker";
import { TrackSignals } from "./TrackSignals";

const TRACK_PAIR_STORAGE_KEY = "wa.cc.trackpair";

function readStoredTrackPair(): TrackPairSelection {
  try {
    const raw = localStorage.getItem(TRACK_PAIR_STORAGE_KEY);
    if (raw === "auto" || CLASS_PAIRS.some(([key]) => key === raw)) {
      return raw as TrackPairSelection;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return "auto";
}

function saveStoredTrackPair(pair: TrackPairSelection): void {
  try {
    localStorage.setItem(TRACK_PAIR_STORAGE_KEY, pair);
  } catch {
    // Ignore storage write errors in restricted environments
  }
}

/** Props for `TrackClassCheck`. */
export interface TrackClassCheckProps {
  trackKey: string;
}

/**
 * Autonomous verification card embedded in ReviewPage and track inspectors.
 * Persists the chosen comparison pair in `localStorage("wa.cc.trackpair")`
 * and renders compact `ClassVerdict` + synchronized `TrackSignals`.
 */
export function TrackClassCheck({ trackKey }: TrackClassCheckProps) {
  const [pair, setPair] = useState<TrackPairSelection>(() =>
    readStoredTrackPair(),
  );

  const assessmentQuery = useTrackAssessment(trackKey, 3, pair);
  const shown =
    assessmentQuery.data && assessmentQuery.data.track_key === trackKey
      ? assessmentQuery.data
      : null;

  const handleChoosePair = (nextPair: TrackPairSelection) => {
    saveStoredTrackPair(nextPair);
    setPair(nextPair);
  };

  return (
    <section
      aria-label={`Firma de señal y verificación de clase de ${trackKey}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-primary">
          Firma de señal y verificación de clase
        </h3>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <PairPicker value={pair} onChange={handleChoosePair} auto />
          {shown && (
            <span className="font-mono text-xs text-secondary">
              {fmtNum(shown.ms, 0)} ms
            </span>
          )}
        </div>
      </div>

      {assessmentQuery.isError && (
        <Alert variant="error">
          {getErrorMessage(
            assessmentQuery.error,
            "No se pudo verificar la firma de clase del track.",
          )}
        </Alert>
      )}

      {!shown && !assessmentQuery.isError && (
        <div className="rounded-lg border border-border bg-background/40 p-6 text-center text-xs text-secondary">
          Comparando con los perfiles de su radar…
        </div>
      )}

      {shown && (
        <div
          className={`grid grid-cols-1 gap-4 xl:grid-cols-2 transition-opacity ${
            assessmentQuery.isFetching ? "opacity-60" : ""
          }`}
        >
          <ClassVerdict assessment={shown} compact />
          <TrackSignals assessment={shown} />
        </div>
      )}
    </section>
  );
}
