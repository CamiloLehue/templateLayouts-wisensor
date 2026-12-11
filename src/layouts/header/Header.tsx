import { useEffect, useState } from "react";
import ThemeToggleButton from "../modeColor/ThemeToggleButton";
import type { AppConfig } from "@/config/ConfigServer";
import { QuickCommandModal } from "@/components/navigation/QuickCommandModal";
import { NotificationDropdown } from "@/template/notifications";
import { UserMenu } from "@/template/components";
import { useBreakpoint } from "@/hooks/useBreakpoints";
import {
  IconCategory2,
  IconMinusVertical,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import { NavLink } from "react-router";
import {
  useServices,
  type ServiceHealthColor,
} from "@/features/services-status";

const SERVICE_STATUS_META: Record<
  ServiceHealthColor,
  { dotClass: string; textClass: string; label: string }
> = {
  green: {
    dotClass: "bg-green-400",
    textClass: "text-emerald-600 dark:text-emerald-400",
    label: "Operativo",
  },
  yellow: {
    dotClass: "bg-yellow-400",
    textClass: "text-amber-600 dark:text-amber-300",
    label: "Atención / en espera",
  },
  red: {
    dotClass: "bg-red-400",
    textClass: "text-rose-600 dark:text-rose-400",
    label: "Con error / detenido",
  },
};

const HEADER_TOOLTIPS: Record<string, string> = {
  "/live": "Mapa radar en vivo y alertas recientes por centro",
  "/panorama": "Comparativa multi-centro y actividad agregada",
  "/360": "Ficha operativa 360° de un centro",
  "/casos": "Gestión de casos e incidentes de robo o intrusión",
  "/revision": "Validar alertas y etiquetar tracks para el modelo API",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function Header({
  useConfigApp,
  isOpenSidebar,
  setIsOpenSidebar,
}: {
  useConfigApp: AppConfig;
  isOpenSidebar: boolean;
  setIsOpenSidebar: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { isMobile } = useBreakpoint();
  const [isQuickOpen, setIsQuickOpen] = useState(false);
  const { services } = useServices();




  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsQuickOpen((prev) => !prev);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault();
        setIsQuickOpen(true);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className=" text-primary w-full z-60 flex items-center relative ">
      <div className="flex items-center gap-1 bg-foreground rounded-lg rounded-s-none py-1 px-1.5">
        {useConfigApp.NAVIGATION_APP_HEADER.map((item) => {
          const Icon = item.icon;
          const title = HEADER_TOOLTIPS[item.link] ?? item.name;
          return (
            item.name === "Live" ? <NavLink
              key={item.id}
              to={item.link}
              title={title}
              className={({ isActive }: { isActive: boolean }) => `
                    flex items-center gap-1 text-contrast    hover:text-foreground-100 transition-all duration-300 text-nowrap overflow-hidden
                    ${isActive ? "bg-contrast hover:bg-contrast/95 text-contrast-100 ps-7" : "text-contrast"}
            `}
              target={item.target ? "_blank" : "_self"}
              rel="noreferrer"
            >
              <span>
                <Icon size={22} stroke={1.5} className={"text-red-500 animate-pulse"} />
              </span>
              <span className="pe-5">En vivo</span>
              <div className="bg-accent h-10  px-5 flex items-center justify-center gap-1">
                <IconRefresh stroke={2} size={15} className="text-primary" />
                <span className="text-primary text-xs">
                  1 seg
                </span>
              </div>

            </NavLink> :
              <NavLink
                key={item.id}
                to={item.link}
                title={title}
                className={({ isActive }: { isActive: boolean }) => `
                    flex items-center gap-1 text-contrast  py-2 px-4 rounded hover:text-foreground-100 transition-all duration-300 text-nowrap 
                    ${isActive ? "bg-contrast hover:bg-contrast/95 text-contrast-100 px-7" : "text-contrast"}
            `}
                target={item.target ? "_blank" : "_self"}
                rel="noreferrer"
              >
                <span>
                  <Icon size={22} stroke={1.5} />
                </span>
                {item.name}

              </NavLink>
          );
        })}
      </div>
      <div className="px-10 flex gap-2 items-center">
        {services.map((s) => {
          const meta = SERVICE_STATUS_META[s.status] ?? SERVICE_STATUS_META.yellow;
          return (
            <div
              key={s.id}
              tabIndex={0}
              aria-label={`${s.name}: ${meta.label}`}
              className="group relative flex cursor-pointer items-center justify-center p-1 cursor-default focus:outline-none"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
              <div
                role="tooltip"
                className="pointer-events-none invisible absolute top-full left-1/2 z-50 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-foreground/50 backdrop-blur-2xl px-2.5 py-1.5 text-xs opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
              >
                <p className="font-medium text-primary text-xs">{s.name}</p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} />
                  <span className={`text-[11px] font-medium ${meta.textClass}`}>
                    {meta.label}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="w-full flex items-center justify-between  ">
        <div className="relative border-t border-red-500 shadow px-5 flex gap-1 bg-linear-to-bl from-card to-card/10 rounded-tr-none py-1 rounded-full">
          <h4 className="font-bold text-contrast">
            <span className="text-accent">
              {useConfigApp.PROVIDER_APP.slice(0, 2)}
            </span>
            {useConfigApp.PROVIDER_APP.slice(2)}
          </h4>
          <span className="text-contrast"><IconMinusVertical stroke={2} /></span>
          {!isMobile && (
            <div className="">
              <span className="text-contrast capitalize">
                {useConfigApp.NAME_APP}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center gap-3 px-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setIsQuickOpen(true)}
              title="Buscar pantalla, centro o track_key (Ctrl/⌘K)"
              className="flex items-center gap-1.5 rounded-lg border border-border bg-background/70 px-2.5 py-1.5 text-xs text-secondary transition-colors hover:border-brand-100/60 hover:text-primary"
            >
              <IconSearch size={14} />
              <span className="hidden sm:inline">Buscar</span>
              <kbd className="hidden rounded border border-border bg-foreground px-1 text-[10px] font-medium text-secondary md:inline">
                ⌘K
              </kbd>
            </button>
            {isMobile && (
              <button
                className="text-primary"
                onClick={() => setIsOpenSidebar(!isOpenSidebar)}
              >
                <IconCategory2 size={20} />
              </button>
            )}
            <ThemeToggleButton />
            <NotificationDropdown />
          </div>
          <div className="border-s border-border/50  px-0.5">
            <UserMenu />
          </div>
        </div>
      </div>

      <QuickCommandModal
        open={isQuickOpen}
        onClose={() => setIsQuickOpen(false)}
        navigationItems={[
          ...useConfigApp.NAVIGATION_APP,
          ...useConfigApp.NAVIGATION_APP_HEADER,
        ]}
      />
    </header>
  );
}

export default Header;
