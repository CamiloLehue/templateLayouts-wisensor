let registered = false;

/**
 * Register `/sw.js` once in production secure contexts for PWA shell caching.
 * In development (`import.meta.env.DEV`), any active SW is unregistered so Vite HMR/CSS updates are never stale.
 */
export function registerServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  if (import.meta.env.DEV) {
    if (!registered) {
      registered = true;
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
    return;
  }
  if (registered || !window.isSecureContext) {
    return;
  }
  registered = true;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
