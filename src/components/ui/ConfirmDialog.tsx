import { Button, type ButtonVariant } from "./Button";
import { Modal } from "./Modal";

export type ConfirmDialogVariant = "danger" | "warning" | "primary";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  isConfirming?: boolean;
  loadingText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_BUTTON_VARIANT: Record<ConfirmDialogVariant, ButtonVariant> = {
  danger: "danger",
  warning: "solid",
  primary: "solid",
};

/**
 * Diálogo de confirmación accesible para reemplazar `window.confirm` en mutaciones críticas.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "primary",
  isConfirming = false,
  loadingText = "Procesando...",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={isConfirming ? () => undefined : onCancel}
      closeOnBackdrop={!isConfirming}
      title={title}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isConfirming}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={CONFIRM_BUTTON_VARIANT[variant]}
            size="sm"
            isLoading={isConfirming}
            loadingText={loadingText}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-secondary">{description}</p>
    </Modal>
  );
}
