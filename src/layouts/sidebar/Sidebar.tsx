import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconFlask,
  IconX,
} from "@tabler/icons-react";
import { useSidebar } from "../../../libs/zustand/hooks/useUI";
import { useTheme } from "@/context/ThemeContext";
import type { CompanyConfig, AppConfig, NavigationItem } from "@/config/ConfigServer";
import { Link, NavLink, useLocation } from "react-router";
import { useEffect, useState } from "react";
import { useBreakpoint } from "@/hooks/useBreakpoints";

function Sidebar({
  useCompany,
  useConfigApp,
  isOpenSidebar,
  setIsOpenSidebar,
}: {
  useCompany: CompanyConfig;
  useConfigApp: AppConfig;
  isOpenSidebar: boolean;
  setIsOpenSidebar: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { isMobile } = useBreakpoint();
  const { isCollapsed, setCollapsed } = useSidebar();
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    if (!isCollapsed && !isHovered) {
      timeout = setTimeout(() => {
        setCollapsed(true);
      }, 1000);
    }
    return () => clearTimeout(timeout);
  }, [isCollapsed, isHovered, setCollapsed]);

  return !isMobile ? (
    <aside className={`relative  min-h-screen w-19 z-10 `}>
      <div
        className={`absolute top-0 left-0 h-full rounded-e-2xl    ${isCollapsed
          ? "w-19 animate-slide-in-left"
          : "w-64  bg-background"
          } transition-all duration-200 ease-in-out flex flex-col justify-between`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <button
          className="absolute top-16.5 right-6 text-foreground-100 outline outline-transparent p-0.5 hover:text-primary bg-background hover:bg-brand-100 rounded"
          onClick={() => setCollapsed(!isCollapsed)}
        >
          {isCollapsed ? (
            <IconChevronRight size={20} />
          ) : (
            <IconChevronLeft size={20} />
          )}
        </button>
        <div className="w-full h-full ">
          <div className=" ">
            <TopSidebar
              isCollapsed={isCollapsed}
              useCompany={useCompany}
              useConfigApp={useConfigApp}
            />
            <MenuNavigation
              isCollapsed={isCollapsed}
              useConfigApp={useConfigApp}
            />
          </div>
        </div>
        <BottomSidebar isCollapsed={isCollapsed} />
      </div>
    </aside>
  ) : (
    isOpenSidebar && (
      <div className="fixed inset-0 z-50 bg-background">
        <button
          className="fixed top-2 right-2 bg-background  z-50 p-2 text-foreground-100 outline outline-transparent "
          onClick={() => setIsOpenSidebar(!isOpenSidebar)}
        >
          <IconX size={20} />
        </button>
        <TopSidebar
          isCollapsed={isCollapsed}
          useCompany={useCompany}
          useConfigApp={useConfigApp}
        />
        <MenuNavigation
          isCollapsed={!isCollapsed}
          useConfigApp={useConfigApp}
        />
      </div>
    )
  );
}

const BottomSidebar = ({ isCollapsed }: { isCollapsed: boolean }) => {
  return (
    <div
      className={`border-t border-border  flex items-center p-3 ${isCollapsed ? "justify-center" : "justify-start"
        } `}
    >
      <span className={`text-xs text-secondary text-center`}>
        © {new Date().getFullYear()} v0.0.1
      </span>
    </div>
  );
};

const MenuNavigation = ({
  isCollapsed: _isCollapsed,
  useConfigApp: _useConfigApp,
}: {
  isCollapsed: boolean;
  useConfigApp: AppConfig;
}) => {
  const location = useLocation();
  const groupedNavigation = _useConfigApp.NAVIGATION_APP.reduce<
    Record<string, NavigationItem[]>
  >((acc, item) => {
    const category = item.category || "general";
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(item);
    return acc;
  }, {});

  const categories = Object.entries(groupedNavigation);
  const labItems = groupedNavigation.laboratorio ?? [];
  const isLabRouteActive = labItems.some(
    (item) => item.link === location.pathname,
  );
  const [labOverride, setLabOverride] = useState<{
    path: string;
    open: boolean;
  } | null>(null);
  const labOpen =
    labOverride && labOverride.path === location.pathname
      ? labOverride.open
      : isLabRouteActive;
  const toggleLab = () => {
    setLabOverride({ path: location.pathname, open: !labOpen });
  };

  return (
    <div
      className={` ${_isCollapsed ? "mt-4 p-1 space-y-2" : "mt-4 p-1 mx-1  rounded-lg space-y-3"} `}
    >
      {categories.map(([category, items], groupIndex) => {
        const isCollapsibleGroup = category === "laboratorio";
        const visibleItems =
          isCollapsibleGroup && !labOpen ? [] : items;

        return (
          <div key={category}>
            {!_isCollapsed ? (
              isCollapsibleGroup ? (
                <button
                  type="button"
                  aria-expanded={labOpen}
                  onClick={toggleLab}
                  className="flex w-full items-center justify-between px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-100 hover:text-primary"
                >
                  <span className="truncate">{category}</span>
                  {labOpen ? (
                    <IconChevronDown size={14} />
                  ) : (
                    <IconChevronRight size={14} />
                  )}
                </button>
              ) : (
                <span className="block px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-100 truncate">
                  {category}
                </span>
              )
            ) : (
              <>
                {groupIndex > 0 && <div className="my-1 border-t border-border" />}
                {isCollapsibleGroup && (
                  <button
                    type="button"
                    aria-expanded={labOpen}
                    aria-label="Laboratorio"
                    title="Laboratorio avanzado"
                    onClick={toggleLab}
                    className={`flex w-full items-center justify-center p-2.5 text-contrast transition-colors hover:text-lime-400 ${
                      labOpen || isLabRouteActive ? "text-lime-500" : ""
                    }`}
                  >
                    <IconFlask size={20} stroke={1.5} />
                  </button>
                )}
              </>
            )}

            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.id}
                    to={item.link}
                    title={item.name}
                    className={({ isActive }: { isActive: boolean }) => `
                      flex items-center border-e-2 border-transparent  text-contrast p-3  hover:border-e-lime-400 hover:text-lime-400 transition-all duration-300
                      ${_isCollapsed ? "justify-center" : "justify-start"}
                      ${isActive ? "border-e-2 border-e-lime-400 text-lime-500 " : "text-contrast"}
                    `}
                    target={item.target ? "_blank" : "_self"}
                    rel="noreferrer"
                  >
                    <span>
                      <Icon size={22} stroke={1.5} />
                    </span>
                    {!_isCollapsed && (
                      <span className="ml-2 truncate">{item.name}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const TopSidebar = ({
  isCollapsed,
  useCompany,
  useConfigApp,
}: {
  isCollapsed: boolean;
  useCompany: CompanyConfig;
  useConfigApp: AppConfig;
}) => {
  const { theme } = useTheme();

  return (
    <div
      className={`
          w-full h-18 flex items-center overflow-hidden
          ${isCollapsed ? "px-2 py-2" : "px-5 py-2"}
          `}
    >
      <div
        className={` h-full flex items-center justify-center
        ${isCollapsed ? "w-full" : "px-5 py-2"}
        `}
      >
        <Link to="/">
          <img
            src={
              theme === "dark"
                ? useCompany.LOGO_COMPANY_WHITE
                : useCompany.LOGO_COMPANY_BLACK
            }
            alt={useCompany.NAME_COMPANY}
            className="h-8 object-cover "
          />
        </Link>
      </div>
      {!isCollapsed && (
        <span className="ml-2 truncate text-xs font-medium">
          {useConfigApp.NAME_APP}
        </span>
      )}
    </div>
  );
};

export default Sidebar;
