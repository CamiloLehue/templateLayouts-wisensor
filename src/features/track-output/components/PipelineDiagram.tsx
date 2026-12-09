import type { ReactNode } from "react";
import {
  IconAlertTriangle,
  IconApi,
  IconBolt,
  IconBrain,
  IconBroadcast,
  IconCheck,
  IconCube,
  IconFileCode,
  IconLoader2,
  IconRadar2,
  IconRoute,
  IconShieldCheck,
} from "@tabler/icons-react";
import { BentoTile } from "@/components/ui";
import type { MlModelSummary } from "@/features/classification";
import { cn } from "@/libs/clsx";
import type {
  NormalizedTrackOutputEnvelope,
  PlatformPipelineRecord,
  TrackFlowPhase,
  TrackOutputFormatMode,
  TrackOutputInputMode,
  TrackOutputIntakeChannel,
  TrackOutputLiveSource,
} from "../types/trackOutput.types";

interface InputNodeMeta {
  id: TrackOutputInputMode;
  title: string;
  subtitle: string;
  endpoint: string;
  icon: ReactNode;
}

const HTTP_INPUT_NODES: readonly InputNodeMeta[] = [
  {
    id: "classify_points",
    title: "JSON Puntos crudos",
    subtitle: "Evalúa puntos sin guardar en BD",
    endpoint: "POST /v1/classify",
    icon: <IconCube size={15} />,
  },
  {
    id: "classify_tracks",
    title: "Lista Track ID",
    subtitle: "Reclasifica tracks existentes",
    endpoint: "POST /v1/classify",
    icon: <IconRoute size={15} />,
  },
  {
    id: "detections",
    title: "Ingesta en vivo",
    subtitle: "Guarda en rt_detalle y clasifica",
    endpoint: "POST /v1/detections",
    icon: <IconBolt size={15} />,
  },
  {
    id: "track_get",
    title: "Consulta individual",
    subtitle: "Estado actual de un track",
    endpoint: "GET /v1/tracks/{id}",
    icon: <IconApi size={15} />,
  },
];

interface OutputNodeMeta {
  id: TrackOutputFormatMode;
  title: string;
  subtitle: string;
  icon: ReactNode;
}

const OUTPUT_NODES: readonly OutputNodeMeta[] = [
  {
    id: "alerta_normalizada",
    title: "Payload Alerta Anti-Robo",
    subtitle: "Listo para sistemas de vigilancia",
    icon: <IconShieldCheck size={16} />,
  },
  {
    id: "nativo_v1",
    title: "Contrato Nativo JSON v1",
    subtitle: "Respuesta directa /api/v1/*",
    icon: <IconFileCode size={16} />,
  },
];

export interface PipelineDiagramProps {
  inputMode: TrackOutputInputMode;
  intakeChannel: TrackOutputIntakeChannel;
  outputFormat: TrackOutputFormatMode;
  phase: TrackFlowPhase;
  liveSource: TrackOutputLiveSource | null;
  connectedWsCount: number;
  activeModel: MlModelSummary | null;
  lastOutput: NormalizedTrackOutputEnvelope | null;
  selectedPlatform?: PlatformPipelineRecord | null;
  onSelectChannel: (channel: TrackOutputIntakeChannel) => void;
  onSelectInput: (mode: TrackOutputInputMode) => void;
  onSelectOutput: (format: TrackOutputFormatMode) => void;
}

/**
 * Representación visual simplificada en 3 pasos:
 * 1. Recepción (API HTTP vs WebSocket 24/7) → 2. Plataforma Analyzer → 3. Salida categorizada.
 */
export function PipelineDiagram({
  inputMode,
  intakeChannel,
  outputFormat,
  phase,
  liveSource,
  connectedWsCount,
  activeModel,
  lastOutput,
  selectedPlatform = null,
  onSelectChannel,
  onSelectInput,
  onSelectOutput,
}: PipelineDiagramProps) {
  const accuracyPct =
    activeModel?.accuracy != null
      ? Math.round(activeModel.accuracy * 100)
      : null;

  const alertsCount =
    lastOutput?.resultados.filter((r) => r.alerta_robo_sugerida).length ?? 0;

  const isFlowActive = phase === "running" || phase === "success" || Boolean(lastOutput);
  const lineTone =
    phase === "error"
      ? "text-rose-500/80"
      : isFlowActive
        ? "text-sky-500"
        : "text-sky-500/50";

  return (
    <BentoTile
      variant="spotlight"
      headingLevel="h2"
      aria-label="Diagrama visual de flujo API de tracks"
      title="Cómo funciona: Entrada de tracks → Plataforma Analyzer → Salida en vivo"
      subtitle="Elige si recibes tracks por API HTTP o por Radar WebSocket 24/7; Analyzer los categoriza y los deja listos abajo en vista visual o JSON."
      badge={
        liveSource === "simulado" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <IconAlertTriangle size={12} />
            Resultado simulado (demo)
          </span>
        ) : liveSource === "api_real" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <IconCheck size={12} />
            API real verificada
          </span>
        ) : liveSource === "plataforma_aislada" && selectedPlatform ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <IconShieldCheck size={12} />
            Salida aislada · {selectedPlatform.slug}
          </span>
        ) : liveSource === "recientes_servidor" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
            <IconBroadcast size={12} />
            En vivo · Recientes del centro
          </span>
        ) : null
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          {connectedWsCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {connectedWsCount} {connectedWsCount === 1 ? "stream 24/7 conectado" : "streams 24/7 conectados"}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 px-2.5 py-1 text-[11px] font-medium text-secondary">
            {phase === "running" && (
              <>
                <IconLoader2 size={13} className="motion-safe:animate-spin text-sky-500" />
                Procesando flujo…
              </>
            )}
            {phase === "idle" &&
              (lastOutput
                ? `${lastOutput.total} ${lastOutput.total === 1 ? "track en vivo" : "tracks en vivo"}`
                : "Listo para recibir entrada")}
            {phase === "success" &&
              `${lastOutput?.total ?? 0} ${(lastOutput?.total ?? 0) === 1 ? "track emitido" : "tracks emitidos"}`}
            {phase === "error" && "Error en el flujo"}
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-1 items-center gap-4 pt-1 lg:grid-cols-[minmax(0,1.05fr)_48px_minmax(0,1.05fr)_48px_minmax(0,1fr)]">
        {/* Columna 1: Recepción de tracks (2 canales simples) */}
        <div
          role="group"
          aria-label="Canal de recepción de tracks"
          className="flex min-w-0 flex-col gap-2.5"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            1. Cómo llegan los tracks
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={intakeChannel === "http"}
              onClick={() => onSelectChannel("http")}
              className={cn(
                "flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all",
                intakeChannel === "http"
                  ? "border-sky-500/80 bg-background shadow-sm ring-1 ring-sky-500/30"
                  : "border-border/80 bg-background/50 opacity-85 hover:opacity-100",
              )}
            >
              <IconApi
                size={16}
                className={cn(
                  "shrink-0",
                  intakeChannel === "http"
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-secondary",
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-primary">
                  Vía API HTTP
                </span>
                <span className="block truncate font-mono text-[10px] text-secondary">
                  /api/v1/*
                </span>
              </span>
            </button>

            <button
              type="button"
              aria-pressed={intakeChannel === "ws"}
              onClick={() => onSelectChannel("ws")}
              className={cn(
                "flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all",
                intakeChannel === "ws"
                  ? "border-sky-500/80 bg-background shadow-sm ring-1 ring-sky-500/30"
                  : "border-border/80 bg-background/50 opacity-85 hover:opacity-100",
              )}
            >
              <IconBroadcast
                size={16}
                className={cn(
                  "shrink-0",
                  intakeChannel === "ws"
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-secondary",
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-primary">
                  Radar WebSocket 24/7
                </span>
                <span className="block truncate font-mono text-[10px] text-secondary">
                  wsRadar multi-radar
                </span>
              </span>
            </button>
          </div>

          {intakeChannel === "http" ? (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {HTTP_INPUT_NODES.map((node) => {
                const active = inputMode === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectInput(node.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors",
                      active
                        ? "border-sky-500/70 bg-foreground ring-1 ring-sky-500/20"
                        : "border-border/70 bg-background/50 hover:border-border",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                        active
                          ? "border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                          : "border-border bg-foreground text-secondary",
                      )}
                    >
                      {node.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-semibold text-primary">
                        {node.title}
                      </span>
                      <span className="block truncate font-mono text-[10px] text-secondary">
                        {node.endpoint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-sky-500/40 bg-background/80 p-3 text-xs">
              <p className="font-semibold text-primary">
                Stream WebSocket multi-radar (<code className="font-mono">wsRadar</code>)
              </p>
              <p className="mt-0.5 text-[11px] text-secondary">
                Convierte <code className="font-mono">magosRadar</code>,{" "}
                <code className="font-mono">nanoRadar</code> y{" "}
                <code className="font-mono">spotter</code> (omitiendo excluidos y mapeando{" "}
                <code className="font-mono">bolla → boya</code>), acumula ticks y gestiona conexiones 24/7 del servidor abajo.
              </p>
            </div>
          )}
        </div>

        {/* Conector Entrada -> Analyzer */}
        <div
          aria-hidden="true"
          className={cn("hidden h-36 items-center justify-center lg:flex", lineTone)}
        >
          <svg
            viewBox="0 0 48 140"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            <path
              d="M 0 44 L 22 44 L 22 70 L 48 70"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="5 5"
              className={cn(isFlowActive && "motion-safe:animate-pulse")}
            />
            <path
              d="M 0 104 L 22 104 L 22 70"
              stroke="currentColor"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 5"
            />
            <circle
              cx="44"
              cy="70"
              r="3.5"
              fill="currentColor"
              className={cn(phase === "running" && "motion-safe:animate-ping")}
            />
          </svg>
        </div>

        {/* Columna Central: Plataforma Analyzer */}
        <div className="min-w-0 rounded-3xl border-2 border-sky-500/35 bg-background/70 p-2 shadow-sm">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-sky-500/20 bg-foreground p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <IconRadar2 size={18} />
                </span>
                <div>
                  <p className="text-sm font-bold text-primary">
                    Plataforma Analyzer
                  </p>
                  <p className="text-[11px] text-secondary">
                    2. Categorización automática
                  </p>
                </div>
              </div>
              <IconBrain size={16} className="shrink-0 text-sky-600 dark:text-sky-400" />
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-background/70 p-2.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-secondary">Cinemática + Taxonomía</span>
                <span className="font-mono text-primary">bolla → boya</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-secondary">Modelo activo</span>
                {activeModel ? (
                  <span className="truncate font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                    {activeModel.id}
                    {accuracyPct !== null ? ` (${accuracyPct}%)` : ""}
                  </span>
                ) : (
                  <span className="font-medium text-amber-800 dark:text-amber-300">
                    Sin modelo ML activo
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-secondary">Regla anti-robo</span>
                <span className="font-mono text-primary">
                  {lastOutput
                    ? lastOutput.regla_alerta.categorias.length > 0
                      ? `${lastOutput.regla_alerta.categorias.join("+")}${lastOutput.regla_alerta.solo_confiables_o_validados ? " · estricta" : ""}`
                      : "Sin categorías"
                    : "Opción A activa"}
                </span>
              </div>
            </div>

            {lastOutput && lastOutput.resultados.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-2.5 py-1.5 text-[11px]">
                <span className="font-medium text-primary">
                  Último veredicto:{" "}
                  <strong className="uppercase">
                    {lastOutput.resultados[0].categoria_final ?? "sin_modelo"}
                  </strong>
                </span>
                <span className="font-mono text-secondary">
                  {lastOutput.resultados[0].estado_verificacion}
                  {lastOutput.resultados[0].confianza_pct !== null
                    ? ` · ${lastOutput.resultados[0].confianza_pct}%`
                    : ""}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Conector Analyzer -> Salida */}
        <div
          aria-hidden="true"
          className={cn("hidden h-36 items-center justify-center lg:flex", lineTone)}
        >
          <svg
            viewBox="0 0 48 140"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            <path
              d="M 0 70 L 24 70 L 24 38 L 48 38"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="5 5"
              className={cn(isFlowActive && "motion-safe:animate-pulse")}
            />
            <path
              d="M 24 70 L 24 102 L 48 102"
              stroke="currentColor"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeDasharray="4 5"
            />
            <circle
              cx="4"
              cy="70"
              r="3.5"
              fill="currentColor"
              className={cn(phase === "running" && "motion-safe:animate-ping")}
            />
          </svg>
        </div>

        {/* Columna 3: Formatos de Salida */}
        <div
          role="group"
          aria-label="Destinos y formato de salida JSON"
          className="flex min-w-0 flex-col gap-2"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            3. Salida categorizada
          </p>
          {OUTPUT_NODES.map((node) => {
            const active = outputFormat === node.id;
            return (
              <button
                key={node.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectOutput(node.id)}
                className={cn(
                  "flex flex-col gap-1 rounded-2xl border px-3 py-2.5 text-left transition-all",
                  active
                    ? "border-sky-500/80 bg-background shadow-sm ring-1 ring-sky-500/30"
                    : "border-dashed border-border/90 bg-background/40 opacity-85 hover:border-border hover:opacity-100",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                        active
                          ? "border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                          : "border-border bg-foreground text-secondary",
                      )}
                    >
                      {node.icon}
                    </span>
                    <span className="truncate text-xs font-semibold text-primary">
                      {node.title}
                    </span>
                  </span>
                  {active && lastOutput && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        alertsCount > 0
                          ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
                          : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                      )}
                    >
                      {alertsCount > 0
                        ? `${alertsCount} alerta${alertsCount === 1 ? "" : "s"} sugerida${alertsCount === 1 ? "" : "s"}`
                        : "Sin alertas"}
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-secondary">
                  {node.subtitle}
                </span>
                {active && selectedPlatform && (
                  <code className="mt-0.5 truncate rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300">
                    GET {selectedPlatform.output_endpoint}
                  </code>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </BentoTile>
  );
}
