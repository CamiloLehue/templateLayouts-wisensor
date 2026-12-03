let registered = false;

/** Register `/sw.js` once in secure contexts for PWA shell caching. */
export function registerServiceWorker(): void {
  if (
    registered ||
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !window.isSecureContext
  ) {
    return;
  }
  registered = true;
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
