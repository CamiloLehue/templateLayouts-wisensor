import { IconChevronLeft, IconChevronRight, IconX } from "@tabler/icons-react";
import { useSidebar } from "../../../libs/zustand/hooks/useUI";
import { useTheme } from "@/context/ThemeContext";
import type { CompanyConfig, AppConfig, NavigationItem } from "@/config/ConfigServer";
import { Link, NavLink } from "react-router";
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
    <aside className={`relative bg-foreground min-h-screen w-19 z-10 `}>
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
          <div className="bg-background ">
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
      className={`border-t border-border bg-foreground flex items-center p-3 ${isCollapsed ? "justify-center" : "justify-start"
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

  return (
    <div
      className={` ${_isCollapsed ? "mt-4 p-1 space-y-2" : "mt-4 p-1 mx-1 bg-background rounded-lg space-y-3"} `}
    >
      {categories.map(([category, items], groupIndex) => (
        <div key={category}>
          {!_isCollapsed ? (
            <span className="block px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-100 truncate">
              {category}
            </span>
          ) : (
            groupIndex > 0 && <div className="my-1 border-t border-border" />
          )}

          <div className="space-y-0.5">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.id}
                  to={item.link}
                  className={({ isActive }: { isActive: boolean }) => `
                    flex items-center bg-foreground text-contrast p-3 rounded hover:bg-card hover:text-contrast transition-all duration-300
                    ${_isCollapsed ? "justify-center" : "justify-start"}
                    ${isActive ? "bg-contrast hover:bg-card" : "text-contrast"}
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
      ))}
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
