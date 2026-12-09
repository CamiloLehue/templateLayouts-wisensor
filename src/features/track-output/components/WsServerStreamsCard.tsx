import { useId, useState } from "react";
import {
  IconBroadcast,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlugConnected,
  IconPlus,
  IconRefresh,
  IconTrash,
} from "@tabler/icons-react";
import { Link } from "react-router";
import { Alert, BentoTile, Button, Checkbox, ConfirmDialog } from "@/components/ui";
import { cn } from "@/libs/clsx";
import { WS_RADAR_CHANNELS } from "../services/wsRadarAdapter";
import type {
  WsRadarChannel,
  WsServerStreamInput,
  WsServerStreamRecord,
  WsServerStreamTestResult,
} from "../types/trackOutput.types";

export interface WsServerStreamsCardProps {
  isAdmin: boolean;
  canMutate: boolean;
  streams: WsServerStreamRecord[];
  isLoading: boolean;
  isFetching?: boolean;
  isCreating: boolean;
  isDeleting: boolean;
  isTesting: boolean;
  onRefresh?: () => void;
  onCreate: (payload: WsServerStreamInput) => Promise<unknown>;
  onToggle: (id: string, enabled: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  onTest: (
    payload: Partial<WsServerStreamInput> & { id?: string },
  ) => Promise<WsServerStreamTestResult>;
}

const STATUS_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  connected: {
    label: "Conectado",
    cls: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  },
  connecting: {
    label: "Conectando…",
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

/**
 * Panel de Streams WebSocket 24/7 gestionados desde el backend (`wsRadar` persistente).
 */
export function WsServerStreamsCard({
  isAdmin,
  canMutate,
  streams,
  isLoading,
  isFetching = false,
  isCreating,
  isDeleting,
  isTesting,
  onRefresh,
  onCreate,
  onToggle,
  onDelete,
  onTest,
}: WsServerStreamsCardProps) {
  const baseId = useId();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [siteIdText, setSiteIdText] = useState("265");
  const [channels, setChannels] = useState<WsRadarChannel[]>([...WS_RADAR_CHANNELS]);
  const [streamToDelete, setStreamToDelete] =
    useState<WsServerStreamRecord | null>(null);

  const canManage = isAdmin && canMutate;

  const toggleChannel = (ch: WsRadarChannel) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage || !name.trim() || !url.trim()) return;
    try {
      await onCreate({
        name: name.trim(),
        url: url.trim(),
        default_site_id: Number(siteIdText) || null,
        channels,
        enabled: true,
        auto_predict: true,
      });
      setName("");
      setUrl("");
    } catch {
      // Error surfaced cleanly by mutation onError toast
    }
  };

  const handleProbe = async () => {
    if (!canManage || !url.trim()) return;
    try {
      await onTest({
        url: url.trim(),
        default_site_id: Number(siteIdText) || null,
        channels,
      });
    } catch {
      // Error surfaced cleanly by mutation onError toast
    }
  };

  return (
    <BentoTile
      headingLevel="h2"
      aria-label="Streams WebSocket 24/7 en servidor"
      title="Ingesta automática 24/7 desde WebSocket multi-radar (Servidor)"
      subtitle="El servidor Python se conecta directo a ws://.../wsRadar (sin bloqueo HTTPS), resuelve centros por geocerca o respaldo, ingesta en rt_detalle y clasifica con el modelo activo."
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-secondary">
          <IconBroadcast size={12} />
          {streams.length} {streams.length === 1 ? "stream" : "streams"}
        </span>
      }
      action={
        onRefresh ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={isFetching}
            leftIcon={<IconRefresh size={13} />}
            onClick={onRefresh}
          >
            Actualizar
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {streams.length === 0 && !isLoading ? (
          <div className="rounded-xl border border-dashed border-border bg-background/50 p-4 text-xs text-secondary">
            Aún no hay streams <code className="font-mono">wsRadar</code> persistentes registrados en este servidor.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {streams.map((stream) => {
              const meta =
                STATUS_BADGE_MAP[stream.runtime?.status ?? "stopped"] ??
                STATUS_BADGE_MAP.stopped;
              return (
                <div
                  key={stream.id}
                  className="flex flex-col gap-2.5 rounded-2xl border border-border bg-background/60 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-primary">
                        {stream.name}
                      </p>
                      <p className="truncate font-mono text-[11px] text-secondary">
                        {stream.url_masked}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        meta.cls,
                      )}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary">
                    <span>
                      Respaldo centro:{" "}
                      <strong className="font-mono text-primary">
                        {stream.default_site_id ?? "solo geocerca"}
                      </strong>
                    </span>
                    <span>
                      Radares:{" "}
                      <strong className="font-mono text-primary">
                        {stream.channels.join(", ")}
                      </strong>
                    </span>
                    <span className="font-mono text-primary">
                      {stream.runtime?.frames_rx ?? 0} frames ·{" "}
                      {stream.runtime?.points_ingested ?? 0} pts
                    </span>
                  </div>

                  {stream.runtime?.last_error && (
                    <Alert variant="error">{stream.runtime.last_error}</Alert>
                  )}

                  {stream.runtime?.last_track_keys?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-secondary">
                        Últimos tracks:
                      </span>
                      {stream.runtime.last_track_keys.slice(0, 4).map((tk) => (
                        <Link
                          key={tk}
                          to={`/revision?track=${encodeURIComponent(tk)}`}
                          className="rounded border border-border bg-foreground px-2 py-0.5 font-mono text-[11px] text-sky-700 hover:underline dark:text-sky-400"
                        >
                          {tk}
                        </Link>
                      ))}
                    </div>
                  )}

                  {canManage && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={
                          stream.enabled ? (
                            <IconPlayerPause size={13} />
                          ) : (
                            <IconPlayerPlay size={13} />
                          )
                        }
                        onClick={() =>
                          void onToggle(stream.id, !stream.enabled).catch(
                            () => undefined,
                          )
                        }
                      >
                        {stream.enabled ? "Pausar" : "Reanudar"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        aria-label={`Eliminar stream ${stream.name}`}
                        leftIcon={<IconTrash size={13} />}
                        onClick={() => setStreamToDelete(stream)}
                      >
                        Eliminar
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {canManage && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <IconPlugConnected size={15} className="text-sky-500" />
              Registrar stream WebSocket multi-radar en el servidor
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-3">
                <label
                  htmlFor={`${baseId}-name`}
                  className="mb-1 block text-xs font-medium text-primary"
                >
                  Nombre del stream WS
                </label>
                <input
                  id={`${baseId}-name`}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Plataforma MultiRadar"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-primary"
                />
              </div>

              <div className="md:col-span-6">
                <label
                  htmlFor={`${baseId}-url`}
                  className="mb-1 block text-xs font-medium text-primary"
                >
                  URL del servidor wsRadar
                </label>
                <input
                  id={`${baseId}-url`}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="ws://192.10.254.111/api-system/wsRadar?token=..."
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor={`${baseId}-site`}
                  className="mb-1 block text-xs font-medium text-primary"
                >
                  Centro respaldo por defecto
                </label>
                <input
                  id={`${baseId}-site`}
                  type="text"
                  value={siteIdText}
                  onChange={(e) => setSiteIdText(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {WS_RADAR_CHANNELS.map((ch) => (
                  <Checkbox
                    key={ch}
                    id={`${baseId}-srv-ch-${ch}`}
                    checked={channels.includes(ch)}
                    onChange={() => toggleChannel(ch)}
                    label={ch}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!url.trim()}
                  isLoading={isTesting}
                  onClick={() => void handleProbe()}
                >
                  Probar conexión
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="solid"
                  disabled={!name.trim() || !url.trim()}
                  isLoading={isCreating}
                  leftIcon={<IconPlus size={14} />}
                >
                  Guardar stream 24/7
                </Button>
              </div>
            </div>
          </form>
        )}

        <ConfirmDialog
          open={Boolean(streamToDelete)}
          title={`Eliminar stream ${streamToDelete?.name ?? ""}`}
          description="El servidor desconectará este WebSocket y dejará de ingerir sus frames en rt_detalle."
          confirmLabel="Sí, eliminar stream"
          variant="danger"
          isConfirming={isDeleting}
          onCancel={() => setStreamToDelete(null)}
          onConfirm={() => {
            if (!streamToDelete) return;
            const targetId = streamToDelete.id;
            void onDelete(targetId)
              .then(() => {
                setStreamToDelete(null);
              })
              .catch(() => undefined);
          }}
        />
      </div>
    </BentoTile>
  );
}
