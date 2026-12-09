import { useState } from "react";
import {
  IconCopy,
  IconEdit,
  IconKey,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
  IconRefresh,
  IconServer,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { Alert, BentoTile, Button, ConfirmDialog } from "@/components/ui";
import { cn } from "@/libs/clsx";
import { useToast } from "@/libs/sonner";
import type {
  PlatformCreatedKey,
  PlatformInputKind,
  PlatformPipelineRecord,
} from "../types/trackOutput.types";

const KIND_LABELS: Record<PlatformInputKind, string> = {
  http_poll: "REST Pull",
  ws_radar: "WS Radar 24/7",
  http_push: "Push HTTP",
};

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  connected: {
    label: "Conectado",
    cls: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  },
  polling: {
    label: "Consultando",
    cls: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  },
  connecting: {
    label: "Conectando",
    cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  reconnecting: {
    label: "Reconectando",
    cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  error: {
    label: "Error",
    cls: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  },
  stopped: {
    label: "Detenido",
    cls: "bg-background text-secondary border border-border",
  },
};

export interface PlatformsDirectoryCardProps {
  isAdmin: boolean;
  canMutate: boolean;
  platforms: PlatformPipelineRecord[];
  selectedPlatformId: string | null;
  isLoading: boolean;
  isFetching?: boolean;
  isDeleting: boolean;
  isRotatingKey: boolean;
  lastCreatedKey: {
    platformName: string;
    slug: string;
    key: PlatformCreatedKey;
  } | null;
  onDismissCreatedKey: () => void;
  onSelectPlatform: (id: string) => void;
  onOpenCreate: () => void;
  onOpenEdit: (platform: PlatformPipelineRecord) => void;
  onToggle: (id: string, enabled: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  onRotateKey: (id: string) => Promise<unknown>;
  onRefresh?: () => void;
}

/**
 * Directorio de plataformas externas con entrada en crudo y salida única aislada por plataforma.
 */
export function PlatformsDirectoryCard({
  isAdmin,
  canMutate,
  platforms,
  selectedPlatformId,
  isLoading,
  isFetching = false,
  isDeleting,
  isRotatingKey,
  lastCreatedKey,
  onDismissCreatedKey,
  onSelectPlatform,
  onOpenCreate,
  onOpenEdit,
  onToggle,
  onDelete,
  onRotateKey,
  onRefresh,
}: PlatformsDirectoryCardProps) {
  const toast = useToast();
  const [platformToDelete, setPlatformToDelete] =
    useState<PlatformPipelineRecord | null>(null);
  const [rotatingPlatformId, setRotatingPlatformId] = useState<string | null>(
    null,
  );
  const canManage = isAdmin && canMutate;

  const handleRotate = async (id: string) => {
    setRotatingPlatformId(id);
    try {
      await onRotateKey(id);
    } finally {
      setRotatingPlatformId(null);
    }
  };

  const copyText = async (text: string, msg: string) => {
    if (!navigator.clipboard?.writeText) {
      toast.error("Portapapeles no disponible.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(msg);
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  return (
    <BentoTile
      headingLevel="h2"
      aria-label="Plataformas conectadas"
      title={`Plataformas externas conectadas (${platforms.length})`}
      subtitle="Cada plataforma ingresa su API o WebSocket en crudo, usa todo Analyzer en paralelo a /repositorio y expone un endpoint único ya categorizado."
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
          <IconServer size={12} />
          Multi-plataforma aislada
        </span>
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              leftIcon={<IconRefresh size={13} />}
              isLoading={isFetching}
              onClick={onRefresh}
            >
              Actualizar
            </Button>
          )}
          {canManage && (
            <Button
              type="button"
              size="sm"
              variant="solid"
              leftIcon={<IconPlus size={14} />}
              onClick={onOpenCreate}
            >
              Registrar plataforma
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {lastCreatedKey && (
          <Alert variant="warning">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="block font-semibold">
                  API Key dedicada para {lastCreatedKey.platformName} (cópiala ahora, no volverá a mostrarse):
                </span>
                <code className="mt-1 inline-block break-all rounded bg-foreground px-2 py-1 font-mono text-xs text-primary">
                  {lastCreatedKey.key.key}
                </code>
              </span>
              <span className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<IconCopy size={13} />}
                  onClick={() =>
                    void copyText(
                      lastCreatedKey.key.key,
                      "API Key copiada al portapapeles",
                    )
                  }
                >
                  Copiar llave
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Cerrar aviso de API Key"
                  onClick={onDismissCreatedKey}
                >
                  <IconX size={14} />
                </Button>
              </span>
            </span>
          </Alert>
        )}

        {isLoading ? (
          <p className="text-xs text-secondary">
            Cargando plataformas registradas…
          </p>
        ) : platforms.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-border bg-background/60 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold text-primary">
                Aún no hay plataformas externas registradas
              </p>
              <p className="mt-0.5 text-xs text-secondary">
                Registra una plataforma para recibir su API o WebSocket en crudo, categorizar sus tracks con el motor Analyzer y entregarle su propio endpoint aislado. Tus conexiones BD en /repositorio siguen funcionando en paralelo.
              </p>
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconPlus size={14} />}
                onClick={onOpenCreate}
              >
                Registrar primera plataforma
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {platforms.map((plat) => {
              const selected = plat.id === selectedPlatformId;
              const statusKey =
                plat.input_kind === "http_push" && plat.enabled
                  ? "connected"
                  : plat.runtime?.status || "stopped";
              const badge =
                plat.input_kind === "http_push" && plat.enabled
                  ? {
                      label: "Push listo",
                      cls: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                    }
                  : (STATUS_BADGES[statusKey] ?? STATUS_BADGES.stopped);

              return (
                <div
                  key={plat.id}
                  className={cn(
                    "flex flex-col justify-between gap-2.5 rounded-2xl border p-3 transition-all",
                    selected
                      ? "border-sky-500/80 bg-background shadow-sm ring-1 ring-sky-500/25"
                      : "border-border bg-background/65 hover:border-sky-500/40",
                  )}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        aria-label={`Seleccionar ${plat.name}`}
                        aria-pressed={selected}
                        onClick={() => onSelectPlatform(plat.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-primary">
                            {plat.name}
                          </span>
                          <span className="rounded border border-border bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                            {plat.slug}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-border bg-foreground px-2 py-0.5 text-[10px] font-medium text-secondary">
                            {KIND_LABELS[plat.input_kind]}
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              badge.cls,
                            )}
                          >
                            {badge.label}
                          </span>
                          <span className="font-mono text-[11px] text-secondary">
                            {plat.tracks_count} tracks
                          </span>
                        </div>
                      </button>
                    </div>

                    {plat.input_url_masked && (
                      <p className="truncate font-mono text-[11px] text-secondary">
                        Origen: {plat.input_url_masked}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-foreground/80 px-2.5 py-1.5">
                      <code className="truncate font-mono text-[11px] text-primary">
                        GET {plat.output_endpoint}
                      </code>
                      <button
                        type="button"
                        aria-label={`Copiar endpoint salida ${plat.name}`}
                        onClick={() =>
                          void copyText(
                            plat.output_endpoint,
                            "Endpoint de salida copiado",
                          )
                        }
                        className="shrink-0 rounded p-1 text-secondary hover:bg-background hover:text-primary"
                      >
                        <IconCopy size={13} />
                      </button>
                    </div>

                    {plat.runtime?.last_error && (
                      <p className="text-[11px] text-rose-700 dark:text-rose-300">
                        {plat.runtime.last_error}
                      </p>
                    )}
                    {plat.runtime?.last_webhook_error && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Webhook: {plat.runtime.last_webhook_error}
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/70 pt-2">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={
                            plat.enabled
                              ? `Pausar ${plat.name}`
                              : `Activar ${plat.name}`
                          }
                          leftIcon={
                            plat.enabled ? (
                              <IconPlayerPause size={12} />
                            ) : (
                              <IconPlayerPlay size={12} />
                            )
                          }
                          onClick={() => void onToggle(plat.id, !plat.enabled)}
                        >
                          {plat.enabled ? "Pausar" : "Activar"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Editar ${plat.name}`}
                          onClick={() => onOpenEdit(plat)}
                        >
                          <IconEdit size={13} />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Nueva llave ${plat.name}`}
                          isLoading={isRotatingKey && rotatingPlatformId === plat.id}
                          onClick={() => void handleRotate(plat.id)}
                        >
                          <IconKey size={13} />
                        </Button>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Eliminar ${plat.name}`}
                        onClick={() => setPlatformToDelete(plat)}
                      >
                        <IconTrash size={13} />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(platformToDelete)}
        title="Eliminar plataforma externa"
        description={
          platformToDelete
            ? `Se eliminará "${platformToDelete.name}", sus claves API dedicadas y su índice de aislamiento. Los tracks históricos ya analizados permanecen en el historial general.`
            : ""
        }
        confirmLabel="Sí, eliminar plataforma"
        variant="danger"
        isConfirming={isDeleting}
        onCancel={() => setPlatformToDelete(null)}
        onConfirm={async () => {
          if (!platformToDelete) return;
          const targetId = platformToDelete.id;
          await onDelete(targetId);
          setPlatformToDelete(null);
        }}
      />
    </BentoTile>
  );
}
