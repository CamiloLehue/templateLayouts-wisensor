import type { ReactNode } from "react";
import { cn } from "@/libs/clsx";

export type BentoVariant = "default" | "spotlight" | "subtle";

export interface BentoTileProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  variant?: BentoVariant;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}

const VARIANT_CLASSES: Record<BentoVariant, string> = {
  default:
    "border-border bg-foreground shadow-xs",
  spotlight:
    "border-border bg-linear-to-br from-foreground via-foreground to-brand-100/10 shadow-sm",
  subtle:
    "border-border/80 bg-background/60 shadow-none",
};

/**
 * Contenedor Bento semántico (`<article>`) con jerarquía visual modular y protección `min-w-0` para grids de 12 columnas.
 */
export function BentoTile({
  title,
  subtitle,
  badge,
  action,
  variant = "default",
  className,
  children,
  "aria-label": ariaLabel,
}: BentoTileProps) {
  const hasHeader = Boolean(title || subtitle || badge || action);

  return (
    <article
      aria-label={ariaLabel}
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-2xl border p-4 transition-colors",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {title && (
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-primary">
                  {title}
                </h3>
                {badge}
              </div>
            )}
            {!title && badge}
            {subtitle && (
              <p className="mt-0.5 text-xs text-secondary">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </article>
  );
}
