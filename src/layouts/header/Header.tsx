import ThemeToggleButton from "../modeColor/ThemeToggleButton";
import type { AppConfig } from "@/config/ConfigServer";
import { NotificationDropdown } from "@/template/notifications";
import { UserMenu } from "@/template/components";
import { useBreakpoint } from "@/hooks/useBreakpoints";
import { IconCategory2, IconMinusVertical, IconRefresh } from "@tabler/icons-react";
import { NavLink } from "react-router";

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
  return (
    <header className=" text-primary w-full z-60 flex items-center relative ">
      <div className="flex items-center gap-1 bg-foreground rounded-lg rounded-s-none py-1 px-1.5">
        {useConfigApp.NAVIGATION_APP_HEADER.map((item) => {
          const Icon = item.icon;
          return (
            item.name === "Live" ? <NavLink
              key={item.id}
              to={item.link}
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
      <div className="px-10 flex gap-4 items-center">
        <div className="h-1.5 w-1.5 bg-green-400 rounded-full "></div>
        <div className="h-1.5 w-1.5 bg-amber-300 rounded-full "></div>
        <div className="h-1.5 w-1.5 bg-green-400 rounded-full "></div>
      </div>
      <div className="w-full flex items-center justify-between  ">
        <div className="relative border-t border-red-500 shadow px-5 flex gap-1 bg-linear-to-bl from-card to-card/10 rounded-tr-none py-1 rounded-full">
          <h4 className="font-bold text-contrast">
            <span className="text-card">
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
    </header>
  );
}

export default Header;
