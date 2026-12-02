/** Props for `ClassificationKpiCard`. */
export interface ClassificationKpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  accentColor?: string;
}

/**
 * KPI summary card matching `StatCardWidget` styling while visibly rendering
 * an optional contextual subtitle underneath the primary metric.
 */
export function ClassificationKpiCard({
  label,
  value,
  subtitle,
  accentColor,
}: ClassificationKpiCardProps) {
  return (
    <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <div className="flex flex-col gap-1 rounded-lg border border-border-200/40 p-3">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-secondary">
          {label}
        </p>
        <div
          className="mt-0.5 text-3xl font-bold text-primary"
          style={accentColor ? { color: accentColor } : undefined}
        >
          {value}
        </div>
        {subtitle && (
          <p className="mt-1 text-xs text-secondary">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
