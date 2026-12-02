interface DeltaChipProps {
  value?: number | null;
  invert?: boolean;
}

/** Compact percentage variation badge vs previous period. */
export function DeltaChip({ value, invert = false }: DeltaChipProps) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null;
  }
  const pct = Math.round(value * 100);
  if (pct === 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-border bg-background/60 px-2 py-0.5 text-[11px] font-medium text-secondary">
        0%
      </span>
    );
  }
  const positiveGood = invert ? pct < 0 : pct > 0;
  const cls = positiveGood
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
    : "border-rose-500/30 bg-rose-500/10 text-rose-300";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {pct > 0 ? `+${pct}%` : `${pct}%`}
    </span>
  );
}
