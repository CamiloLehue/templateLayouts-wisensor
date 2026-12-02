import { analyzerHttp } from "@/services/analyzerHttp";
import type {
  ClassCheckModelOption,
  ClassCheckOverviewParams,
  ClassCheckOverviewResponse,
  TrackAssessmentResponse,
} from "../types/classification.types";

const TRACK_CACHE_TTL_MS = 110_000;
const TRACK_CACHE_MAX_ENTRIES = 200;

interface TrackCacheEntry {
  at: number;
  promise: Promise<TrackAssessmentResponse>;
}

const trackCache = new Map<string, TrackCacheEntry>();

function buildTrackCacheKey(
  trackKey: string,
  days: number,
  pair: string,
): string {
  return `${trackKey}|${days}|${pair}`;
}

function createAbortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function withAbortSignal<T>(
  promise: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/** HTTP client and TTL cache for `/classcheck/*` endpoints. */
export const classCheckService = {
  /** Fetch available radar models and class track counts for `days`. */
  getModels(
    days: number,
    signal?: AbortSignal,
  ): Promise<ClassCheckModelOption[]> {
    return analyzerHttp.get<ClassCheckModelOption[]>(
      `/classcheck/models?days=${days}`,
      signal ? { signal } : undefined,
    );
  },

  /** Fetch ClassCheck statistical overview for a radar model, window, and pair. */
  getOverview(
    { model, days, pair }: ClassCheckOverviewParams,
    signal?: AbortSignal,
  ): Promise<ClassCheckOverviewResponse> {
    return analyzerHttp.get<ClassCheckOverviewResponse>("/classcheck/overview", {
      params: { model, days, pair },
      ...(signal ? { signal } : {}),
    });
  },

  /** Silently warm the backend cache for another pair overview. */
  prefetchOverview({
    model,
    days,
    pair,
  }: ClassCheckOverviewParams): Promise<void> {
    return analyzerHttp
      .poll<ClassCheckOverviewResponse>("/classcheck/overview", {
        params: { model, days, pair },
      })
      .then(() => undefined)
      .catch(() => undefined);
  },

  /**
   * Fetch per-track ClassCheck assessment using a 110s in-memory TTL cache
   * (max 200 entries, FIFO eviction). Caller `AbortSignal` cancels only that
   * caller's wait without poisoning or evicting the shared cache entry.
   */
  getTrackAssessment(
    trackKey: string,
    days = 3,
    pair = "persona-boya",
    signal?: AbortSignal,
  ): Promise<TrackAssessmentResponse> {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    const cacheKey = buildTrackCacheKey(trackKey, days, pair);
    const hit = trackCache.get(cacheKey);
    if (hit && Date.now() - hit.at < TRACK_CACHE_TTL_MS) {
      return withAbortSignal(hit.promise, signal);
    }
    if (hit) {
      trackCache.delete(cacheKey);
    }

    const sharedPromise: Promise<TrackAssessmentResponse> = analyzerHttp
      .poll<TrackAssessmentResponse>(
        `/classcheck/track/${encodeURIComponent(trackKey)}`,
        {
          params: { days, pair },
        },
      )
      .catch((err: unknown) => {
        if (trackCache.get(cacheKey)?.promise === sharedPromise) {
          trackCache.delete(cacheKey);
        }
        throw err;
      });

    trackCache.set(cacheKey, { at: Date.now(), promise: sharedPromise });

    if (trackCache.size > TRACK_CACHE_MAX_ENTRIES) {
      const oldestKey = trackCache.keys().next().value;
      if (oldestKey !== undefined) {
        trackCache.delete(oldestKey);
      }
    }

    return withAbortSignal(sharedPromise, signal);
  },

  /** Clear all cached per-track assessments. */
  clearTrackCache(): void {
    trackCache.clear();
  },
};
