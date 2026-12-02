import { useState, type KeyboardEvent } from "react";
import { IconCheck, IconPencil, IconX } from "@tabler/icons-react";
import { Button, Input } from "@/components/ui";

/** Props for `SiteInlineName`. */
export interface SiteInlineNameProps {
  siteId: number;
  name: string;
  disabled?: boolean;
  isSaving?: boolean;
  hideLabel?: boolean;
  onRename: (siteId: number, name: string) => Promise<unknown>;
}

/**
 * Inline display-name editor for a site, supporting `Enter` to save and `Escape` to cancel.
 * Hides the edit trigger when `disabled` is true (read-only roles).
 */
export function SiteInlineName({
  siteId,
  name,
  disabled = false,
  isSaving = false,
  hideLabel = false,
  onRename,
}: SiteInlineNameProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [prevName, setPrevName] = useState(name);

  if (name !== prevName) {
    setPrevName(name);
    if (!editing) {
      setDraft(name);
    }
  }

  const handleCancel = () => {
    setDraft(name);
    setEditing(false);
  };

  const handleSave = async () => {
    if (disabled || isSaving) {
      return;
    }
    const trimmed = draft.trim();
    if (trimmed === (name ?? "")) {
      setEditing(false);
      return;
    }
    try {
      await onRename(siteId, trimmed);
      setEditing(false);
    } catch {
      /* toast already handled by parent; preserve draft and keep editing mode open */
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void handleSave();
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleCancel();
    }
  };

  if (editing && !disabled) {
    return (
      <div className="flex items-center gap-1.5">
        <Input
          autoFocus
          value={draft}
          maxLength={80}
          disabled={isSaving}
          placeholder="Vacío = nombre de origen"
          aria-label={`Nuevo nombre para ${name}`}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          className="py-1 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="solid"
          aria-label="Guardar nombre"
          disabled={isSaving}
          isLoading={isSaving}
          onClick={() => void handleSave()}
          className="px-2 py-1"
        >
          <IconCheck size={14} />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label="Cancelar edición"
          disabled={isSaving}
          onClick={handleCancel}
          className="px-2 py-1"
        >
          <IconX size={14} />
        </Button>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {!hideLabel && (
        <span className="truncate font-medium text-primary">{name}</span>
      )}
      {!disabled && (
        <button
          type="button"
          title="Editar nombre visible del centro"
          aria-label={`Renombrar ${name}`}
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
          className="inline-flex cursor-pointer items-center justify-center rounded p-1 text-secondary transition hover:bg-foreground hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <IconPencil size={14} />
        </button>
      )}
    </span>
  );
}
