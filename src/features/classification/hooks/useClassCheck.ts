import { useEffect, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CLASS_PAIRS } from "../libs/classCheckConstants";
import { classCheckService } from "../services/classCheck.service";
import type {
  ClassCheckModelOption,
  ClassCheckOverviewResponse,
  ClassPairKey,
  TrackAssessmentResponse,
} from "../types/classification.types";

/** Query hook fetching radar models available in the selected `days` window. */
export function useClassCheckModels(days: number) {
  return useQuery<ClassCheckModelOption[]>({
    queryKey: ["classcheck", "models", days] as const,
    queryFn: ({ signal }) => classCheckService.getModels(days, signal),
    placeholderData: keepPreviousData,
  });
}

/**
 * Query hook fetching ClassCheck overview for `(model, days, pair)`.
 * Silently prefetches the remaining pairs once per `(model, days)` when the
 * active overview succeeds.
 */
export function useClassCheckOverview(
  model: string,
  days: number,
  pair: ClassPairKey,
) {
  const query = useQuery<ClassCheckOverviewResponse>({
    queryKey: ["classcheck", "overview", model, days, pair] as const,
    enabled: Boolean(model),
    queryFn: ({ signal }) =>
      classCheckService.getOverview({ model, days, pair }, signal),
    placeholderData: keepPreviousData,
  });

  const prefetchedScopeRef = useRef<string>("");
  const isOk = query.data?.ok === true;
  useEffect(() => {
    const scopeKey = `${model}|${days}`;
    if (!model || !isOk || prefetchedScopeRef.current === scopeKey) {
      return;
    }
    prefetchedScopeRef.current = scopeKey;
    for (const [otherPair] of CLASS_PAIRS) {
      if (otherPair !== pair) {
        void classCheckService.prefetchOverview({
          model,
          days,
          pair: otherPair,
        });
      }
    }
  }, [model, days, pair, isOk]);

  return query;
}

/** Query hook fetching per-track ClassCheck assessment with 110s TTL caching. */
export function useTrackAssessment(
  trackKey: string | null,
  days = 3,
  pair = "persona-boya",
) {
  return useQuery<TrackAssessmentResponse>({
    queryKey: ["classcheck", "track", trackKey, days, pair] as const,
    enabled: Boolean(trackKey),
    queryFn: ({ signal }) =>
      classCheckService.getTrackAssessment(trackKey!, days, pair, signal),
    placeholderData: keepPreviousData,
  });
}
