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
  TrackFlowPhase,
  TrackOutputExecutionMode,
  TrackOutputFormatMode,
  TrackOutputInputMode,
} from "../types/trackOutput.types";

interface InputNodeMeta {
  id: TrackOutputInputMode;
  title: string;
  endpoint: string;
  scope: "read" | "ingest" | "live";
  icon: ReactNode;
}

const INPUT_NODES: readonly InputNodeMeta[] = [
  {
    id: "classify_points",
    title: "JSON Puntos crudos",
    endpoint: "POST /v1/classify",
    scope: "read",
    icon: <IconCube size={16} />,
  },
  {
    id: "classify_tracks",
    title: "Lista Track ID",
    endpoint: "POST /v1/classify",
    scope: "read",
    icon: <IconRoute size={16} />,
  },
  {
    id: "detections",
    title: "Ingesta en vivo",
    endpoint: "POST /v1/detections",
    scope: "ingest",
    icon: <IconBolt size={16} />,
  },
  {
    id: "track_get",
    title: "Consulta individual",
    endpoint: "GET /v1/tracks/{id}",
    scope: "read",
    icon: <IconApi size={16} />,
  },
  {
    id: "ws_radar",
    title: "Stream WS (wsRadar)",
    endpoint: "wsRadar → /v1/*",
    scope: "live",
    icon: <IconBroadcast size={16} />,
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
    subtitle: "Normalizado para sistemas externos",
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
  outputFormat: TrackOutputFormatMode;
  phase: TrackFlowPhase;
  executionMode: TrackOutputExecutionMode | null;
  activeModel: MlModelSummary | null;
  lastOutput: NormalizedTrackOutputEnvelope | null;
  onSelectInput: (mode: TrackOutputInputMode) => void;
  onSelectOutput: (format: TrackOutputFormatMode) => void;
}

/**
 * Representación visual interactiva Input → Plataforma Analyzer → Output clasificado.
 * Inspirada en arquitectura de nodos conectados con rutas discontinuas animadas.
 */
export function PipelineDiagram({
  inputMode,
  outputFormat,
  phase,
  executionMode,
  activeModel,
  lastOutput,
  onSelectInput,
  onSelectOutput,
}: PipelineDiagramProps) {
  const accuracyPct =
    activeModel?.accuracy != null
      ? Math.round(activeModel.accuracy * 100)
      : null;

  const alertsCount =
    lastOutput?.resultados.filter((r) => r.alerta_robo_sugerida).length ?? 0;

  const isFlowActive = phase === "running" || phase === "success";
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
      title="Flujo visual: Entrada → Plataforma Analyzer → Output clasificado"
      subtitle="Selecciona un canal de entrada y un formato de salida; al ejecutar verás cómo Analyzer verifica y emite los tracks."
      badge={
        executionMode === "simulado" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <IconAlertTriangle size={12} />
            Resultado simulado (demo)
          </span>
        ) : phase === "success" && executionMode === "api_real" ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <IconCheck size={12} />
            API real verificada
          </span>
        ) : null
      }
      action={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 px-2.5 py-1 text-[11px] font-medium text-secondary">
          {phase === "running" && (
            <>
              <IconLoader2 size={13} className="motion-safe:animate-spin text-sky-500" />
              Procesando flujo…
            </>
          )}
          {phase === "idle" && "Listo para recibir entrada"}
          {phase === "success" &&
            `${lastOutput?.total ?? 0} ${(lastOutput?.total ?? 0) === 1 ? "track emitido" : "tracks emitidos"}`}
          {phase === "error" && "Error en el flujo"}
        </span>
      }
    >
      <div className="grid grid-cols-1 items-center gap-4 pt-1 lg:grid-cols-[minmax(0,1fr)_56px_minmax(0,1.1fr)_56px_minmax(0,1fr)]">
        {/* Columna 1: Entradas API */}
        <div
          role="group"
          aria-label="Entradas de tracks hacia Analyzer"
          className="flex min-w-0 flex-col gap-2"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            1. Entrada (Input)
          </p>
          {INPUT_NODES.map((node) => {
            const active = inputMode === node.id;
            return (
              <button
                key={node.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectInput(node.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-all",
                  active
                    ? "border-sky-500/80 bg-background shadow-sm ring-1 ring-sky-500/30"
                    : "border-dashed border-border/90 bg-background/40 opacity-80 hover:border-border hover:opacity-100",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                      active
                        ? "border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                        : "border-border bg-foreground text-secondary",
                    )}
                  >
                    {node.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-primary">
                      {node.title}
                    </span>
                    <span className="block truncate font-mono text-[10px] text-secondary">
                      {node.endpoint}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 rounded border border-border bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                  {node.scope}
                </span>
              </button>
            );
          })}
        </div>

        {/* Conector Entrada -> Analyzer */}
        <div
          aria-hidden="true"
          className={cn("hidden h-44 items-center justify-center lg:flex", lineTone)}
        >
          <svg
            viewBox="0 0 60 160"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            <path
              d="M 0 24 L 28 24 L 28 80 L 60 80"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="5 5"
              className={cn(isFlowActive && "motion-safe:animate-pulse")}
            />
            <path
              d="M 0 136 L 28 136 L 28 80"
              stroke="currentColor"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 5"
            />
            <circle
              cx="56"
              cy="80"
              r="3.5"
              fill="currentColor"
              className={cn(phase === "running" && "motion-safe:animate-ping")}
            />
          </svg>
        </div>

        {/* Columna Central: Plataforma Analyzer */}
        <div className="min-w-0 rounded-3xl border-2 border-sky-500/35 bg-background/70 p-2 shadow-sm">
          <div className="flex flex-col gap-3 rounded-2xl border border-sky-500/20 bg-foreground p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400">
                  <IconRadar2 size={20} />
                </span>
                <div>
                  <p className="text-sm font-bold text-primary">
                    Plataforma Analyzer
                  </p>
                  <p className="text-[11px] text-secondary">
                    Verificación y clasificación automática
                  </p>
                </div>
              </div>
              <IconBrain size={17} className="shrink-0 text-sky-600 dark:text-sky-400" />
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-background/70 p-2.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-secondary">1. Rasgos cinemáticos</span>
                <span className="font-mono text-primary">trackfeatures</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-secondary">2. Modelo / Taxonomía</span>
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
                <span className="text-secondary">3. Regla anti-robo</span>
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-2.5 py-2 text-[11px]">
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
          className={cn(
            "hidden h-40 items-center justify-center lg:flex",
            phase === "success" ? "text-emerald-500" : lineTone,
          )}
        >
          <svg
            viewBox="0 0 60 150"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            <path
              d="M 0 75 L 30 75 L 30 32 L 60 32"
              stroke="currentColor"
              strokeWidth={outputFormat === "alerta_normalizada" ? "2" : "1.5"}
              strokeOpacity={outputFormat === "alerta_normalizada" ? "1" : "0.4"}
              strokeDasharray="5 5"
              className={cn(
                phase === "success" &&
                  outputFormat === "alerta_normalizada" &&
                  "motion-safe:animate-pulse",
              )}
            />
            <path
              d="M 30 75 L 30 118 L 60 118"
              stroke="currentColor"
              strokeWidth={outputFormat === "nativo_v1" ? "2" : "1.5"}
              strokeOpacity={outputFormat === "nativo_v1" ? "1" : "0.4"}
              strokeDasharray="5 5"
              className={cn(
                phase === "success" &&
                  outputFormat === "nativo_v1" &&
                  "motion-safe:animate-pulse",
              )}
            />
          </svg>
        </div>

        {/* Columna 3: Salidas formateadas (Output) */}
        <div
          role="group"
          aria-label="Destinos y formato de salida JSON"
          className="flex min-w-0 flex-col gap-2.5"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            3. Salida lista (Output)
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
                  "flex flex-col gap-1.5 rounded-2xl border px-3.5 py-3 text-left transition-all",
                  active
                    ? "border-emerald-500/70 bg-background shadow-sm ring-1 ring-emerald-500/25"
                    : "border-dashed border-border/90 bg-background/40 opacity-80 hover:border-border hover:opacity-100",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
                        active
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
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
              </button>
            );
          })}
        </div>
      </div>
    </BentoTile>
  );
}
