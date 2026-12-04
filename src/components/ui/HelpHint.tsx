import { useEffect, useId, useState } from "react";
import { IconHelpCircle } from "@tabler/icons-react";

export interface HelpHintProps {
  label: string;
  description: string;
  className?: string;
}

/**
 * Ayuda contextual no intrusiva (`?`) que explica en lenguaje simple conceptos técnicos o flujo de API.
 */
export function HelpHint({ label, description, className = "" }: HelpHintProps) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className={`inline-flex flex-col items-start gap-1.5 ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 rounded-md border border-border bg-background/70 px-2 py-1 text-xs text-secondary transition-colors hover:border-brand-100/50 hover:text-primary"
      >
        <IconHelpCircle size={14} className="shrink-0" />
        <span>{label}</span>
      </button>

      {open && (
        <div
          id={contentId}
          role="note"
          className="max-w-xl rounded-lg border border-border bg-background px-3 py-2 text-xs leading-relaxed text-secondary shadow-sm"
        >
          {description}
        </div>
      )}
    </div>
  );
}
