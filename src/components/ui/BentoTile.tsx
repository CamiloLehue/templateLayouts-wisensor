import { forwardRef, type ReactNode } from "react";
import { cn } from "@/libs/clsx";

export type BentoVariant = "default" | "spotlight" | "subtle";
export type BentoDensity = "default" | "compact";

export interface BentoTileProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  variant?: BentoVariant;
  density?: BentoDensity;
  headingLevel?: "h2" | "h3";
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}

const VARIANT_CLASSES: Record<BentoVariant, string> = {
  default: "border-border bg-foreground shadow-xs",
  spotlight:
    "border-border bg-linear-to-br from-foreground via-foreground to-brand-100/10 shadow-sm",
  subtle: "border-border/80 bg-background/60 shadow-none",
};

const DENSITY_CLASSES: Record<BentoDensity, string> = {
  default: "gap-3 p-4",
  compact: "gap-1.5 p-3",
};

/**
 * Contenedor Bento semántico (`<article>`) con jerarquía visual modular y protección `min-w-0` para grids de 12 columnas.
 */
export const BentoTile = forwardRef<HTMLElement, BentoTileProps>(
  function BentoTile(
    {
      title,
      subtitle,
      badge,
      action,
      variant = "default",
      density = "default",
      headingLevel = "h3",
      className,
      children,
      "aria-label": ariaLabel,
    },
    ref,
  ) {
    const hasHeader = Boolean(title || subtitle || badge || action);
    const Heading = headingLevel;

    return (
      <article
        ref={ref}
        aria-label={ariaLabel}
        className={cn(
          "flex min-w-0 flex-col rounded-2xl border transition-colors",
          DENSITY_CLASSES[density],
          VARIANT_CLASSES[variant],
          className,
        )}
      >
        {hasHeader && (
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {title && (
                <div className="flex flex-wrap items-center gap-2">
                  <Heading className="text-sm font-semibold tracking-tight text-primary">
                    {title}
                  </Heading>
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
  },
);
