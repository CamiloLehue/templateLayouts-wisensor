import { IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import type { TaxonomyLabel } from "../types/review.types";

/** Props for `LabelBar`. */
export interface LabelBarProps {
  labels: TaxonomyLabel[];
  currentLabel?: string | null;
  onLabel: (labelId: string) => void;
  onRemoveLabel?: () => void;
  disabled?: boolean;
  canMutate?: boolean;
}

/**
 * Tactile taxonomy classification bar supporting 1–9 keyboard shortcuts,
 * optional label removal, and read-only permission guards.
 */
export function LabelBar({
  labels,
  currentLabel,
  onLabel,
  onRemoveLabel,
  disabled = false,
  canMutate = true,
}: LabelBarProps) {
  const blocked = disabled || !canMutate;
  const blockedReason = !canMutate
    ? "Modo solo lectura: sin permisos para etiquetar"
    : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {labels.map((item) => {
          const isSelected = currentLabel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={blocked}
              aria-pressed={isSelected}
              title={blockedReason ?? `Tecla ${item.key}`}
              onClick={() => onLabel(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isSelected
                  ? "border-blue-500 bg-blue-500/15 text-primary ring-1 ring-blue-500/40"
                  : "border-border bg-background text-primary hover:border-blue-400/60 hover:bg-background/80"
              }`}
            >
              <kbd className="rounded border border-border bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                {item.key}
              </kbd>
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </button>
          );
        })}

        {currentLabel && onRemoveLabel && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={blocked}
            title={blockedReason ?? "Quitar etiqueta asignada"}
            leftIcon={<IconTrash size={14} />}
            onClick={onRemoveLabel}
          >
            Quitar etiqueta
          </Button>
        )}
      </div>

      {!canMutate && (
        <p className="text-xs text-amber-500">
          Solo lectura: su rol no permite asignar ni quitar etiquetas.
        </p>
      )}
    </div>
  );
}
