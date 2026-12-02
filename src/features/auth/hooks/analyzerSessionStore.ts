import { useSyncExternalStore } from "react";
import { onUnauthorized } from "@/services/analyzerHttp";

let analyzerSessionRequired = false;
const listeners = new Set<() => void>();
let unsubscribeUnauthorized: (() => void) | null = null;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Actualiza el estado compartido `analyzerSessionRequired` y notifica a los suscriptores. */
export function setAnalyzerSessionRequired(value: boolean): void {
  if (analyzerSessionRequired === value) {
    return;
  }
  analyzerSessionRequired = value;
  notify();
}

/** Limpia el estado compartido `analyzerSessionRequired`. */
export function clearAnalyzerSessionRequired(): void {
  setAnalyzerSessionRequired(false);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!unsubscribeUnauthorized) {
    unsubscribeUnauthorized = onUnauthorized(() => {
      setAnalyzerSessionRequired(true);
    });
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && unsubscribeUnauthorized) {
      unsubscribeUnauthorized();
      unsubscribeUnauthorized = null;
    }
  };
}

function getSnapshot(): boolean {
  return analyzerSessionRequired;
}

/**
 * Suscribe al estado compartido `analyzerSessionRequired` con una única
 * suscripción global ref-counted a `onUnauthorized`.
 */
export function useAnalyzerSessionRequired(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Reinicia el store compartido y limpia la suscripción global (uso en tests). */
export function resetAnalyzerSessionStore(): void {
  if (unsubscribeUnauthorized) {
    unsubscribeUnauthorized();
    unsubscribeUnauthorized = null;
  }
  listeners.clear();
  analyzerSessionRequired = false;
}
