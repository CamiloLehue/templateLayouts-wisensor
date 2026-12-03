import { useEffect, useState } from "react";
import { IconDownload, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { registerServiceWorker } from "../services/pwa";

const DISMISS_KEY = "nx_install_dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  return isIOS() || /android|mobile/i.test(navigator.userAgent);
}

function wasRecentlyDismissed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < 3 * 86_400_000;
  } catch {
    return false;
  }
}

/** PWA installation banner supporting native `beforeinstallprompt`, iOS Safari, and HTTPS guidance. */
export function InstallPromptBanner() {
  const [deferredEvt, setDeferredEvt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [mode, setMode] = useState<"native" | "ios" | "insecure" | null>(() =>
    !isStandalone() && !wasRecentlyDismissed() && isIOS() ? "ios" : null,
  );

  useEffect(() => {
    registerServiceWorker();
    if (isStandalone() || wasRecentlyDismissed()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredEvt(e as BeforeInstallPromptEvent);
      setMode("native");
    };
    const onInstalled = () => setMode(null);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    let timer: number | undefined;
    if (!isIOS() && isMobile() && !window.isSecureContext) {
      timer = window.setTimeout(() => {
        setMode((prev) => prev ?? "insecure");
      }, 2500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!mode) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    setMode(null);
  };

  const install = async () => {
    if (!deferredEvt) return;
    await deferredEvt.prompt();
    const res = await deferredEvt.userChoice.catch(() => null);
    if (res?.outcome !== "accepted") dismiss();
    else setMode(null);
  };

  return (
    <section
      role="dialog"
      aria-label="Instalar aplicación"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-brand-500/40 bg-foreground p-3.5 text-xs shadow-sm"
    >
      <img
        src="/icons/icon-192.png"
        alt=""
        className="h-10 w-10 rounded-lg border border-border object-cover"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <strong className="text-primary">
          ¿Instalar Wisensor Analyzer como aplicación?
        </strong>
        {mode === "native" && (
          <p className="text-secondary">
            Acceso directo en pantalla de inicio e ingreso biométrico con rostro y voz.
          </p>
        )}
        {mode === "ios" && (
          <p className="text-secondary">
            En Safari toca <strong>Compartir</strong> y elige{" "}
            <strong>«Agregar a pantalla de inicio»</strong>.
          </p>
        )}
        {mode === "insecure" && (
          <p className="text-secondary">
            La instalación requiere conexión segura HTTPS.
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {mode === "native" && (
          <Button
            type="button"
            size="sm"
            variant="solid"
            leftIcon={<IconDownload size={14} />}
            onClick={() => void install()}
          >
            Instalar
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={dismiss}>
          <IconX size={13} />
          <span className="ml-1">{mode === "native" ? "Ahora no" : "Entendido"}</span>
        </Button>
      </div>
    </section>
  );
}
