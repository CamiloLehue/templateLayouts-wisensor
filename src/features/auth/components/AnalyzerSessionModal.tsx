import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, Label, Modal } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { clearAnalyzerSessionRequired } from "../hooks/analyzerSessionStore";
import { ANALYZER_AUTH_QUERY_KEY, authService } from "../services/auth.service";
import type { AnalyzerLoginPayload, AnalyzerUser } from "../types/auth.types";

/** Props del modal puente para autenticar la sesión en el backend analizador (:8090). */
export interface AnalyzerSessionModalProps {
  open: boolean;
  onClose: () => void;
  defaultEmail?: string;
  onAuthenticated?: (user: AnalyzerUser) => void;
}

/**
 * Diálogo modal que autentica al usuario en el backend analizador (`POST /auth/login`)
 * cuando una operación protegida responde HTTP 401.
 */
export function AnalyzerSessionModal({
  open,
  onClose,
  defaultEmail = "",
  onAuthenticated,
}: AnalyzerSessionModalProps) {
  const emailId = useId();
  const passwordId = useId();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevDefaultEmail, setPrevDefaultEmail] = useState(defaultEmail);

  if (open !== prevOpen || defaultEmail !== prevDefaultEmail) {
    setPrevOpen(open);
    setPrevDefaultEmail(defaultEmail);
    if (open && defaultEmail && (!prevOpen || !email.trim())) {
      setEmail(defaultEmail);
    }
    if (open && !prevOpen) {
      setPassword("");
      setErrorMessage(null);
    }
  }

  const loginMutation = useMutation({
    mutationFn: (payload: AnalyzerLoginPayload) => authService.login(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(ANALYZER_AUTH_QUERY_KEY, user);
      clearAnalyzerSessionRequired();
      setPassword("");
      setErrorMessage(null);
      toast.success("Sesión del analizador iniciada");
      onAuthenticated?.(user);
      onClose();
    },
    onError: (err) => {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : "No se pudo iniciar sesión en el backend analizador.";
      setErrorMessage(message);
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setErrorMessage("Ingresa tu correo electrónico.");
      return;
    }

    if (!password.trim()) {
      setErrorMessage("Ingresa tu contraseña.");
      return;
    }

    setErrorMessage(null);
    loginMutation.mutate({ email: trimmedEmail, password });
  };

  const handleClose = () => {
    if (loginMutation.isPending) {
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeOnBackdrop={!loginMutation.isPending}
      title="Autenticación del Analizador"
      subtitle="Ingresa tus credenciales del backend analizador para continuar."
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

        <div>
          <Label htmlFor={emailId} required>
            Correo electrónico
          </Label>
          <Input
            id={emailId}
            type="email"
            autoComplete="username"
            placeholder="operador@wisensor.cl"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={loginMutation.isPending}
          />
        </div>

        <div>
          <Label htmlFor={passwordId} required>
            Contraseña
          </Label>
          <Input
            id={passwordId}
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={loginMutation.isPending}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={loginMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="solid"
            isLoading={loginMutation.isPending}
            loadingText="Verificando…"
          >
            Ingresar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
