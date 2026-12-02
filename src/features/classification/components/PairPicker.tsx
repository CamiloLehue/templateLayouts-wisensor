import {
  CLASS_PAIRS,
  classColor,
} from "../libs/classCheckConstants";
import type {
  ClassPairKey,
  TrackPairSelection,
} from "../types/classification.types";

/** Props for `PairPicker` when selecting only concrete class pairs. */
export interface PairPickerConcreteProps {
  value: ClassPairKey;
  onChange: (pair: ClassPairKey) => void;
  auto?: false;
  className?: string;
}

/** Props for `PairPicker` when `"auto"` mode is enabled. */
export interface PairPickerAutoProps {
  value: TrackPairSelection;
  onChange: (pair: TrackPairSelection) => void;
  auto: true;
  className?: string;
}

/** Props for `PairPicker`. */
export type PairPickerProps = PairPickerConcreteProps | PairPickerAutoProps;

/**
 * Segmented button control to choose between radar class pairs (or `"auto"`).
 */
export function PairPicker(props: PairPickerProps) {
  const { value, auto = false, className = "" } = props;

  const handleSelect = (pair: TrackPairSelection) => {
    if (props.auto) {
      props.onChange(pair);
    } else if (pair !== "auto") {
      props.onChange(pair);
    }
  };

  return (
    <div
      role="group"
      aria-label="Pares de clases"
      className={`inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background p-1 ${className}`.trim()}
    >
      {auto && (
        <button
          type="button"
          aria-pressed={value === "auto"}
          title="Según la clase que informó la fuente"
          onClick={() => handleSelect("auto")}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
            value === "auto"
              ? "bg-contrast text-contrast-100 shadow-xs"
              : "text-secondary hover:bg-foreground hover:text-primary"
          }`}
        >
          Auto
        </button>
      )}
      {CLASS_PAIRS.map(([pairKey, label, classes]) => {
        const isSelected = value === pairKey;
        return (
          <button
            key={pairKey}
            type="button"
            aria-pressed={isSelected}
            onClick={() => handleSelect(pairKey)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              isSelected
                ? "bg-contrast text-contrast-100 shadow-xs"
                : "text-secondary hover:bg-foreground hover:text-primary"
            }`}
          >
            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
              {classes.map((cls) => (
                <span
                  key={cls}
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: classColor(cls) }}
                />
              ))}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
