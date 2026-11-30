import { useState, useRef, useEffect } from "react";
import { NavLink } from "react-router";
import { IconChevronDown } from "@tabler/icons-react";
import { useBetterAuth, useBetterSession } from "@/libs/better-auth";
import {
  USER_MENU_ITEMS,
  ADMIN_MENU_ITEMS,
  LOGOUT_ITEM,
} from "@/template/config";

export default function UserMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { user } = useBetterSession();
  const { signOut } = useBetterAuth();

  // Cerrar menú al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    setIsOpen(false);
    signOut();
  };

  // @ts-expect-error - is_superuser puede venir del backend
  const isSuperuser = user?.is_superuser || user?.role === "admin";

  return (
    <div className="relative" ref={menuRef}>
      {/* Trigger */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 py-1 pe-2 ps-0.5 bg-background  hover:bg-foreground rounded-lg transition-colors"
      >
        <div className="w-8 h-8 bg-background rounded-lg flex justify-center items-center">
          <span className="font-bold text-brand-200">
            {user?.name?.charAt(0).toUpperCase() || "?"}
          </span>
        </div>
        <div className="flex flex-col text-left">
          <span className="text-sm font-medium text-primary">
            {user?.name}
          </span>
          <span className="text-xs text-secondary">{user?.email}</span>
        </div>
        <IconChevronDown
          size={16}
          className={`transition-transform text-primary ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute animate-fade-in-down animate-duration-300  right-0 top-full mt-2 w-64 bg-background border border-border rounded-lg shadow-lg z-500 overflow-hidden">
          {/* Header del menú */}
          <div className="px-4 py-3 border-b border-border bg-foreground">
            <p className="text-sm font-semibold">{user?.name}</p>
            <p className="text-xs text-primary">{user?.email}</p>
          </div>

          {/* Opciones del usuario */}
          <div className="py-2">
            {USER_MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.id}
                  to={item.link}
                  onClick={() => setIsOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-2 text-sm hover:bg-foreground transition-colors ${isActive ? "bg-foreground primary" : "text-primary"
                    }`
                  }
                >
                  <Icon size={18} stroke={1.5} />
                  <div>
                    <p className="font-medium">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-secondary">
                        {item.description}
                      </p>
                    )}
                  </div>
                </NavLink>
              );
            })}
          </div>

          {/* Opciones de admin (solo si es superusuario) */}
          {isSuperuser && (
            <>
              <div className="border-t border-border" />
              <div className="py-2">
                <p className="px-4 py-1 text-xs font-semibold text-secondary uppercase">
                  Administración
                </p>
                {ADMIN_MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.id}
                      to={item.link}
                      onClick={() => setIsOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-4 py-2 text-sm hover:bg-foreground transition-colors ${isActive ? "bg-foreground primary" : "text-primary"
                        }`
                      }
                    >
                      <Icon size={18} stroke={1.5} />
                      <div>
                        <p className="font-medium">{item.name}</p>
                        {item.description && (
                          <p className="text-xs text-secondary">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </NavLink>
                  );
                })}
              </div>
            </>
          )}

          {/* Cerrar sesión */}
          <div className="border-t border-border">
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 px-4 py-3 text-sm w-full hover:bg-card  text-primary transition-colors"
            >
              <LOGOUT_ITEM.icon size={18} stroke={1.5} />
              <span className="font-medium">{LOGOUT_ITEM.name}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
