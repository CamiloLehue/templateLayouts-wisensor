import { Link, useInRouterContext } from "react-router";
import { useServices } from "../hooks/useServices";
import type { ServiceHealthColor } from "../types/servicesStatus.types";

const COLOR_MAP: Record<
  ServiceHealthColor,
  { dot: string; ring: string; label: string; text: string }
> = {
  green: {
    dot: "bg-emerald-500",
    ring: "ring-emerald-500/25",
    label: "Operativo",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  yellow: {
    dot: "bg-amber-400",
    ring: "ring-amber-400/25",
    label: "Atención / en espera",
    text: "text-amber-600 dark:text-amber-300",
  },
  red: {
    dot: "bg-rose-500",
    ring: "ring-rose-500/25",
    label: "Con error / detenido",
    text: "text-rose-600 dark:text-rose-400",
  },
};

export interface ServiceStatusDotProps {
  status: ServiceHealthColor;
  label?: string;
  title?: string;
  size?: "sm" | "md";
  pulse?: boolean;
  className?: string;
}

/**
 * Reusable green/yellow/red status dot powered by `useServices()` or explicit `status`.
 */
export function ServiceStatusDot({
  status,
  label,
  title,
  size = "sm",
  pulse = false,
  className = "",
}: ServiceStatusDotProps) {
  const palette = COLOR_MAP[status] ?? COLOR_MAP.yellow;
  const dim = size === "md" ? "h-2.5 w-2.5" : "h-2 w-2";
  const a11yText = label ? `${label}: ${palette.label}` : palette.label;

  return (
    <span
      role="status"
      aria-label={a11yText}
      title={title ?? a11yText}
      className={`inline-flex items-center gap-1.5 ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 rounded-full ring-2 ${dim} ${palette.dot} ${palette.ring} ${pulse && status === "green" ? "animate-pulse" : ""}`}
      />
      {label && (
        <span className={`text-[11px] font-medium ${palette.text}`}>
          {label}
        </span>
      )}
    </span>
  );
}

export interface ServicesDotBarProps {
  /** Specific service IDs to show; defaults to core stack (`python`, `postgresql`, `duckdb`, `mongodb`). */
  serviceIds?: string[];
  compact?: boolean;
  className?: string;
}

const DEFAULT_CORE_IDS = ["python", "postgresql", "duckdb", "mongodb"];

const SHORT_NAMES: Record<string, string> = {
  python: "Python",
  postgresql: "PostgreSQL",
  duckdb: "DuckDB",
  mongodb: "MongoDB",
  livesync: "LiveSync",
  ml_classifier: "ML",
  vision: "Visión",
  wsradar: "wsRadar",
  platforms: "API v1",
  alerts: "Alertas",
  reports: "Informes",
  transfer: "ETL",
};

/**
 * Compact strip of green/yellow/red dots summarizing live services anywhere in the UI.
 */
export function ServicesDotBar({
  serviceIds = DEFAULT_CORE_IDS,
  compact = true,
  className = "",
}: ServicesDotBarProps) {
  const inRouter = useInRouterContext();
  const { byId, services } = useServices();

  const items = serviceIds
    .map((id) => byId[id])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (!services.length || !items.length) {
    return null;
  }

  const content = (
    <div
      className={`inline-flex flex-wrap items-center gap-2.5 rounded-lg border border-border bg-foreground/80 px-2.5 py-1 text-[11px] ${className}`.trim()}
    >
      {items.map((svc) => (
        <ServiceStatusDot
          key={svc.id}
          status={svc.status}
          label={compact ? (SHORT_NAMES[svc.id] ?? svc.name) : svc.name}
          title={`${svc.name} (${svc.version}) — ${svc.summary}`}
        />
      ))}
    </div>
  );

  if (!inRouter) {
    return content;
  }

  return (
    <Link
      to="/template/servicios"
      className="inline-flex transition-opacity hover:opacity-90"
      title="Ver estado detallado de servicios en Administración"
    >
      {content}
    </Link>
  );
}
