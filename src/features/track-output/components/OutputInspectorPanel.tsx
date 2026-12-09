import { useId, useState } from "react";
import {
  IconBolt,
  IconBraces,
  IconBroadcast,
  IconChevronRight,
  IconCode,
  IconCopy,
  IconDownload,
  IconEyeOff,
  IconKey,
  IconPlayerPlay,
  IconShieldCheck,
  IconSparkles,
  IconTrash,
} from "@tabler/icons-react";
import { Link } from "react-router";
import { Alert, BentoTile, Button, Checkbox } from "@/components/ui";
import { cn } from "@/libs/clsx";
import { useToast } from "@/libs/sonner";
import type { useTrackOutputFlow } from "../hooks/useTrackOutputFlow";
import { WS_RADAR_CHANNELS, maskWsUrlToken } from "../services/wsRadarAdapter";
import type { TrackOutputFormatMode } from "../types/trackOutput.types";

const CATEGORY_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "persona", label: "persona" },
  { id: "embarcacion", label: "embarcacion" },
  { id: "boya", label: "boya" },
];

export interface OutputInspectorPanelProps {
  flow: ReturnType<typeof useTrackOutputFlow>;
}

/**
 * Mesa operativa unificada en 2 columnas:
 * Izquierda (Entrada simple + opciones avanzadas en <details>) ↔ Derecha (Cómo se ve la salida en vivo + Toggle JSON).
 */
export function OutputInspectorPanel({ flow }: OutputInspectorPanelProps) {
  const toast = useToast();
  const [showJson, setShowJson] = useState(false);

  const baseId = useId();
  const keyInputId = useId();
  const payloadId = useId();
  const siteInputId = useId();
  const trackInputId = useId();
  const wsSiteInputId = useId();
  const wsUrlInputId = useId();
  const wsFrameInputId = useId();

  const jsonObject = flow.liveOutput
    ? flow.outputFormat === "alerta_normalizada"
      ? flow.liveOutput
      : flow.liveRawPayload
    : null;

  const displayedJson = jsonObject ? JSON.stringify(jsonObject, null, 2) : "";

  const alertsCount =
    flow.liveOutput?.resultados.filter((r) => r.alerta_robo_sugerida).length ?? 0;

  const handleCopyText = async (content: string, successLabel: string) => {
    if (!content) return;
    if (!navigator.clipboard?.writeText) {
      toast.error("Portapapeles no disponible en este navegador.");
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      toast.success(successLabel);
    } catch {
      toast.error("No se pudo copiar al portapapeles.");
    }
  };

  const handleDownloadJson = () => {
    if (!displayedJson || typeof URL.createObjectURL !== "function") return;
    const blob = new Blob([displayedJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `analyzer-output-${flow.outputFormat}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Columna Izquierda: Entrada y prueba guiada */}
      <BentoTile
        headingLevel="h2"
        className="xl:col-span-5"
        aria-label="Configuración de entrada y prueba API"
        title="Lo que entra al sistema"
        subtitle={
          flow.intakeChannel === "ws"
            ? "Convierte frames multi-radar wsRadar y acumula ticks por track."
            : `Envía tracks o puntos hacia ${flow.snippets.endpoint}.`
        }
      >
        <div className="flex flex-col gap-3">
          {flow.errorMsg && <Alert variant="error">{flow.errorMsg}</Alert>}

          {/* Botones principales de acción */}
          <div className="flex flex-wrap items-center gap-2">
            {flow.selectedPlatform ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="solid"
                  isLoading={flow.phase === "running"}
                  loadingText="Consultando…"
                  leftIcon={<IconPlayerPlay size={14} />}
                  onClick={() => void flow.executeSelectedPlatformOutput()}
                >
                  Consultar salida ({flow.selectedPlatform.slug})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  isLoading={flow.phase === "running"}
                  onClick={() => void flow.executeSelectedPlatformIngest()}
                >
                  Enviar a /ingest ({flow.selectedPlatform.slug})
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="solid"
                isLoading={flow.phase === "running"}
                loadingText="Clasificando…"
                leftIcon={<IconPlayerPlay size={14} />}
                onClick={() => flow.triggerRealExecution()}
              >
                Ejecutar contra API real
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconSparkles size={14} />}
              onClick={() => flow.runDemoSimulation()}
            >
              Simular flujo visual (demo)
            </Button>
            {flow.rawResult && flow.recentPreviewOutput && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => flow.resetToRecentPreview()}
              >
                Volver a recientes
              </Button>
            )}
          </div>

          {/* Entrada rápida según modo */}
          {flow.inputMode !== "ws_radar" && flow.sampleTracks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/80 bg-background/60 p-2.5">
              <span className="text-[11px] font-medium text-secondary">
                Cargar track real reciente:
              </span>
              {flow.sampleTracks.slice(0, 4).map((row) => (
                <button
                  key={row.track_key}
                  type="button"
                  onClick={() => flow.applySampleTrack(row.track_key)}
                  className="rounded-md border border-border bg-foreground px-2 py-0.5 font-mono text-[11px] text-primary transition-colors hover:border-sky-500/60"
                >
                  {row.track_key} ({row.clase_fuente ?? row.clasificacion ?? "sin clase"})
                </button>
              ))}
            </div>
          )}

          {/* Controles específicos si elige Consulta individual (GET) */}
          {flow.inputMode === "track_get" && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background/60 p-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={siteInputId}
                  className="mb-1 block text-xs font-medium text-primary"
                >
                  ID de centro (site_id)
                </label>
                <input
                  id={siteInputId}
                  type="text"
                  value={flow.siteIdInput}
                  onChange={(e) => flow.setSiteIdInput(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>
              <div>
                <label
                  htmlFor={trackInputId}
                  className="mb-1 block text-xs font-medium text-primary"
                >
                  Track ID (track_id)
                </label>
                <input
                  id={trackInputId}
                  type="text"
                  value={flow.trackIdInput}
                  onChange={(e) => flow.setTrackIdInput(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>
            </div>
          )}

          {/* Controles específicos si elige Stream WebSocket (wsRadar) */}
          {flow.inputMode === "ws_radar" && (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={wsSiteInputId}
                    className="mb-1 block text-xs font-medium text-primary"
                  >
                    ID de centro destino (codigo_centro)
                  </label>
                  <input
                    id={wsSiteInputId}
                    type="text"
                    value={flow.wsSiteId}
                    onChange={(e) => flow.setWsSiteId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                  />
                </div>
                <div>
                  <p className="mb-1 text-xs font-medium text-primary">
                    Acción de destino
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={flow.wsTargetAction === "classify" ? "solid" : "outline"}
                      onClick={() => flow.setWsTargetAction("classify")}
                    >
                      Clasificar (/v1/classify)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={flow.wsTargetAction === "detections" ? "solid" : "outline"}
                      onClick={() => flow.setWsTargetAction("detections")}
                    >
                      Ingestar en /v1/detections
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-2">
                <span className="text-[11px] font-semibold text-secondary">
                  Radares del stream:
                </span>
                {WS_RADAR_CHANNELS.map((ch) => (
                  <Checkbox
                    key={ch}
                    id={`${baseId}-ws-ch-${ch}`}
                    checked={flow.wsChannels.includes(ch)}
                    onChange={() => flow.toggleWsChannel(ch)}
                    label={ch}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={wsUrlInputId}
                    className="text-xs font-medium text-primary"
                  >
                    URL WebSocket (wsRadar) en memoria
                  </label>
                  <span className="font-mono text-[11px] text-secondary">
                    {flow.wsStatus}
                    {flow.wsUrlInput ? ` · ${maskWsUrlToken(flow.wsUrlInput)}` : ""}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id={wsUrlInputId}
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={flow.wsUrlInput}
                    onChange={(e) => flow.setWsUrlInput(e.target.value)}
                    placeholder="ws://192.10.254.111/api-system/wsRadar?token=..."
                    className="h-9 min-w-[180px] flex-1 rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                  />
                  {flow.wsStatus === "connected" || flow.wsStatus === "connecting" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => flow.disconnectLiveWs()}
                    >
                      Desconectar WS
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={<IconBroadcast size={14} />}
                      onClick={() => flow.connectLiveWs()}
                    >
                      Conectar WS
                    </Button>
                  )}
                </div>
                {flow.wsStatusMsg && (
                  <p className="text-[11px] text-secondary">{flow.wsStatusMsg}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={wsFrameInputId}
                    className="text-xs font-semibold text-primary"
                  >
                    Frame JSON wsRadar (multi-radar)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => flow.ingestWsFrameText()}
                    >
                      Acumular frame en buffer
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={flow.wsBufferedPoints.length === 0}
                      leftIcon={<IconTrash size={13} />}
                      onClick={() => flow.clearWsBuffer()}
                    >
                      Limpiar
                    </Button>
                  </div>
                </div>
                <textarea
                  id={wsFrameInputId}
                  rows={5}
                  value={flow.wsFrameText}
                  onChange={(e) => flow.setWsFrameText(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 font-mono text-xs text-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-secondary">
                  <span>
                    Buffer:{" "}
                    <strong className="font-mono text-primary">
                      {flow.wsBufferedPoints.length} pts
                    </strong>{" "}
                    · {flow.wsFramesCount} frames · {flow.wsExcludedCount} excluidos
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {flow.wsBufferSummary.slice(0, 4).map((item) => (
                      <span
                        key={item.trackId}
                        className="rounded-md border border-border bg-foreground px-2 py-0.5 font-mono text-[11px] text-primary"
                      >
                        {item.trackId} · {item.pointCount}pt
                        {item.lastSourceClass ? ` (${item.lastSourceClass})` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Credencial X-API-Key limpia */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={keyInputId}
                className="text-xs font-semibold text-primary"
              >
                X-API-Key de acceso (
                {flow.inputMode === "detections" ||
                (flow.inputMode === "ws_radar" &&
                  flow.wsTargetAction === "detections")
                  ? "requiere ingest"
                  : "requiere read"}
                )
              </label>
              <div className="flex items-center gap-2">
                {flow.isAdmin && flow.canMutate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<IconKey size={13} />}
                    isLoading={flow.isGeneratingKey}
                    onClick={() => void flow.generateQuickApiKey()}
                  >
                    Generar llave rápida
                  </Button>
                )}
                {flow.isAdmin && (
                  <Link
                    to="/integraciones"
                    className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
                  >
                    Integraciones →
                  </Link>
                )}
              </div>
            </div>
            <input
              id={keyInputId}
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={flow.apiKey}
              onChange={(e) => flow.setApiKey(e.target.value)}
              placeholder="Solo necesaria para 'Ejecutar contra API real' (queda solo en memoria)"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
            />
            {flow.isAdmin && flow.registeredKeys.length > 0 && (
              <p className="text-[11px] text-secondary">
                Llaves activas:{" "}
                {flow.registeredKeys
                  .filter((k) => !k.revoked)
                  .slice(0, 3)
                  .map((k) => `${k.name} (${k.prefix}…)`)
                  .join(" · ") || "ninguna"}
              </p>
            )}
          </div>

          {/* Divulgación progresiva 1: Regla anti-robo Opción A */}
          <details className="group rounded-xl border border-border bg-background/50 p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-primary [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <IconChevronRight
                  size={14}
                  className="shrink-0 text-secondary transition-transform group-open:rotate-90"
                />
                <IconShieldCheck
                  size={15}
                  className="text-emerald-600 dark:text-emerald-400"
                />
                Regla anti-robo en la salida (Opción A)
              </span>
              <span className="font-mono text-[11px] font-normal text-secondary">
                {flow.alertRule.categorias.join(", ") || "ninguna"}
              </span>
            </summary>
            <div className="mt-3 space-y-2.5 border-t border-border/60 pt-2.5">
              <p className="text-[11px] leading-relaxed text-secondary">
                Define cuándo el campo <code className="font-mono">alerta_robo_sugerida</code> sale en <strong className="text-primary">true</strong> para el sistema consumidor externo.
              </p>
              <div className="flex flex-wrap gap-3">
                {CATEGORY_OPTIONS.map((opt) => (
                  <Checkbox
                    key={opt.id}
                    id={`${baseId}-rule-cat-${opt.id}`}
                    aria-label={`Alertar categoría ${opt.id}`}
                    checked={flow.alertRule.categorias.includes(opt.id)}
                    onChange={() => flow.toggleRuleCategory(opt.id)}
                    label={opt.label}
                  />
                ))}
              </div>
              <Checkbox
                id={`${baseId}-rule-trusted`}
                checked={flow.alertRule.solo_confiables_o_validados}
                onChange={(e) =>
                  flow.setAlertRule((prev) => ({
                    ...prev,
                    solo_confiables_o_validados: e.target.checked,
                  }))
                }
                label="Exigir estado validado o confiable (evita falsos avisos)"
              />
            </div>
          </details>

          {/* Divulgación progresiva 2: Payload JSON HTTP manual */}
          {flow.inputMode !== "track_get" && flow.inputMode !== "ws_radar" && (
            <details className="group rounded-xl border border-border bg-background/50 p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-primary [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-1.5">
                  <IconChevronRight
                    size={14}
                    className="shrink-0 text-secondary transition-transform group-open:rotate-90"
                  />
                  <span>Editar payload JSON de entrada ({flow.snippets.endpoint})</span>
                </span>
                {flow.inputMode === "detections" && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    <IconBolt size={12} />
                    Guarda en rt_detalle
                  </span>
                )}
              </summary>
              <div className="mt-2.5 flex flex-col gap-2 border-t border-border/60 pt-2.5">
                <label htmlFor={payloadId} className="text-[11px] text-secondary">
                  Cuerpo JSON enviado al endpoint:
                </label>
                <textarea
                  id={payloadId}
                  rows={7}
                  value={flow.payloadText}
                  onChange={(e) => flow.setPayloadText(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 font-mono text-xs text-primary"
                />
              </div>
            </details>
          )}

          {/* Divulgación progresiva 3: Código de integración */}
          <details className="group rounded-xl border border-border bg-background/50 p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-primary [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <IconChevronRight
                  size={14}
                  className="shrink-0 text-secondary transition-transform group-open:rotate-90"
                />
                <IconCode size={15} className="text-sky-600 dark:text-sky-400" />
                Código de integración (cURL / TypeScript / Python)
              </span>
              <span className="font-mono text-[11px] font-normal text-secondary">
                {flow.snippets.method} · {flow.snippets.requiredScope}
              </span>
            </summary>
            <div className="mt-3 space-y-2.5 border-t border-border/60 pt-2.5">
              {[
                ...(flow.selectedPlatformSnippets
                  ? [
                      {
                        title: `Salida dedicada (${flow.selectedPlatform?.slug}) · cURL`,
                        code: flow.selectedPlatformSnippets.outputCurl,
                      },
                      {
                        title: `Ingesta Push (${flow.selectedPlatform?.slug}) · cURL`,
                        code: flow.selectedPlatformSnippets.ingestCurl,
                      },
                      {
                        title: `Salida dedicada (${flow.selectedPlatform?.slug}) · Python`,
                        code: flow.selectedPlatformSnippets.outputPython,
                      },
                    ]
                  : []),
                { title: "cURL", code: flow.snippets.curl },
                { title: "TypeScript / fetch", code: flow.snippets.typescript },
                { title: "Python (requests)", code: flow.snippets.python },
              ].map((block) => (
                <div
                  key={block.title}
                  className="rounded-xl border border-border bg-foreground p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-primary">
                      {block.title}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      leftIcon={<IconCopy size={12} />}
                      onClick={() =>
                        void handleCopyText(block.code, `${block.title} copiado`)
                      }
                    >
                      Copiar
                    </Button>
                  </div>
                  <pre className="overflow-auto rounded-lg border border-border bg-background p-2 font-mono text-[11px] text-secondary">
                    {block.code}
                  </pre>
                </div>
              ))}
            </div>
          </details>
        </div>
      </BentoTile>

      {/* Columna Derecha: Cómo se ve la salida en vivo + Botón Mostrar/Ocultar JSON */}
      <BentoTile
        headingLevel="h2"
        className="xl:col-span-7"
        aria-label="Salida en vivo para sistemas externos"
        title="Cómo se ve la salida en vivo"
        subtitle="Vista clara de los tracks ya clasificados por Analyzer, lista para ser consumida por el sistema externo."
        badge={
          flow.liveSource === "simulado" ? (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Resultado simulado (demo)
            </span>
          ) : flow.liveSource === "api_real" ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              API real verificada
            </span>
          ) : flow.liveSource === "plataforma_aislada" && flow.selectedPlatform ? (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              Plataforma · {flow.selectedPlatform.slug}
            </span>
          ) : flow.liveSource === "recientes_servidor" ? (
            <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
              En vivo · Recientes del centro
            </span>
          ) : null
        }
        action={
          <Button
            type="button"
            size="sm"
            variant={showJson ? "solid" : "outline"}
            aria-expanded={showJson}
            leftIcon={
              showJson ? <IconEyeOff size={14} /> : <IconBraces size={14} />
            }
            onClick={() => setShowJson((prev) => !prev)}
          >
            {showJson ? "Ocultar JSON" : "Mostrar JSON"}
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          {flow.liveSource === "simulado" && (
            <Alert variant="warning">
              <strong>Resultado simulado (demo):</strong> estos valores ilustran el flujo visual sin consultar la base ni consumir el modelo real. Ingresa una X-API-Key a la izquierda y pulsa «Ejecutar contra API real» para probar en vivo.
            </Alert>
          )}

          {/* Barra de resumen vivo accesible siempre montada */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs"
          >
            {flow.liveOutput ? (
              <>
                <span className="text-secondary">
                  Mostrando{" "}
                  <strong className="font-mono text-primary">
                    {flow.liveOutput.total}
                  </strong>{" "}
                  {flow.liveOutput.total === 1 ? "track clasificado" : "tracks clasificados"}{" "}
                  ·{" "}
                  <strong
                    className={cn(
                      "font-mono",
                      alertsCount > 0
                        ? "text-rose-800 dark:text-rose-300"
                        : "text-emerald-800 dark:text-emerald-300",
                    )}
                  >
                    {alertsCount} {alertsCount === 1 ? "alerta sugerida" : "alertas sugeridas"}
                  </strong>
                </span>
                <span className="font-mono text-[11px] text-secondary">
                  {flow.liveOutput.fuente_endpoint}
                </span>
              </>
            ) : (
              <span className="text-secondary">
                Esperando tracks para mostrar la salida categorizada en vivo.
              </span>
            )}
          </div>

          {/* Tarjetas visuales de la salida categorizada en vivo */}
          {flow.liveOutput && flow.liveOutput.resultados.length > 0 ? (
            <div className="space-y-2.5">
              {flow.liveOutput.resultados.map((item, idx) => (
                <div
                  key={`${item.track_key}-${idx}`}
                  className="flex flex-col gap-2.5 rounded-2xl border border-border bg-background/70 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded-md bg-foreground px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                        {item.track_key}
                      </code>
                      {item.centro_id !== null && (
                        <span className="rounded border border-border bg-foreground px-2 py-0.5 font-mono text-[11px] text-secondary">
                          Centro {item.centro_id}
                        </span>
                      )}
                      <span className="text-xs text-secondary">
                        Radar:{" "}
                        <strong className="text-primary">
                          {item.clase_fuente ?? "no informada"}
                        </strong>
                      </span>
                      <span className="text-secondary">→</span>
                      <span className="rounded-full bg-contrast px-2.5 py-0.5 text-xs font-semibold text-contrast-100">
                        {item.categoria_final ?? "sin_modelo"}
                      </span>
                      <span className="rounded-full border border-border bg-foreground px-2 py-0.5 text-[11px] text-secondary">
                        {item.estado_verificacion}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          item.alerta_robo_sugerida
                            ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
                            : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
                        )}
                      >
                        {item.alerta_robo_sugerida
                          ? "Alerta de robo sugerida"
                          : "Sin alerta"}
                      </span>
                      <Link
                        to={`/revision?track=${encodeURIComponent(item.track_key)}`}
                        className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
                      >
                        Abrir en Revisión →
                      </Link>
                    </div>
                  </div>

                  {item.probs && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {Object.entries(item.probs)
                        .slice(0, 3)
                        .map(([clsName, prob]) => {
                          const pct = Math.round(prob * 100);
                          return (
                            <div
                              key={clsName}
                              className="rounded-xl border border-border/80 bg-foreground p-2 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-primary">
                                  {clsName}
                                </span>
                                <span className="font-mono text-secondary">
                                  {pct}%
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-background">
                                <div
                                  className="h-full rounded-full bg-sky-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-secondary">
                    <span>
                      Confianza:{" "}
                      <strong className="font-mono text-primary">
                        {item.confianza_pct !== null ? `${item.confianza_pct}%` : "—"}
                      </strong>
                    </span>
                    <span>
                      Modelo:{" "}
                      <strong className="font-mono text-primary">
                        {item.model_id ?? "—"}
                      </strong>
                    </span>
                    <span>
                      Evidencia video:{" "}
                      <strong className="font-mono text-primary">
                        {item.evidencia_video_url ?? "Sin clip NVR"}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-secondary">
              {flow.liveOutput?.ingesta ? (
                <p>
                  Ingesta completada ({flow.liveOutput.ingesta.insertados} puntos insertados,{" "}
                  {flow.liveOutput.ingesta.tracks} tracks), sin modelo activo o classify desactivado.
                </p>
              ) : (
                <>
                  <p>
                    No hay tracks recientes cargados aún. Pulsa el botón para ver al instante cómo Analyzer clasifica y formatea un track en vivo.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<IconSparkles size={14} />}
                    onClick={() => flow.runDemoSimulation()}
                  >
                    Ver ejemplo simulado
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Panel JSON desplegable con Mostrar/Ocultar JSON */}
          {showJson && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-sky-500/35 bg-background/80 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ["alerta_normalizada", "Payload Alerta Anti-Robo"],
                      ["nativo_v1", "Contrato Nativo JSON v1"],
                    ] as Array<[TrackOutputFormatMode, string]>
                  ).map(([fmtId, fmtLabel]) => (
                    <Button
                      key={fmtId}
                      type="button"
                      size="sm"
                      variant={flow.outputFormat === fmtId ? "solid" : "outline"}
                      onClick={() => flow.setOutputFormat(fmtId)}
                    >
                      {fmtLabel}
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!displayedJson}
                    leftIcon={<IconCopy size={13} />}
                    onClick={() =>
                      void handleCopyText(displayedJson, "JSON de salida copiado")
                    }
                  >
                    Copiar JSON
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!displayedJson}
                    leftIcon={<IconDownload size={13} />}
                    onClick={handleDownloadJson}
                  >
                    Descargar .json
                  </Button>
                </div>
              </div>

              {displayedJson ? (
                <pre
                  data-testid="track-output-json-preview"
                  className="max-h-96 overflow-auto rounded-xl border border-border bg-foreground p-3.5 font-mono text-xs leading-relaxed text-primary"
                >
                  {displayedJson}
                </pre>
              ) : (
                <p className="text-xs text-secondary">
                  Ejecuta o simula un track para inspeccionar el JSON de salida.
                </p>
              )}
            </div>
          )}
        </div>
      </BentoTile>
    </div>
  );
}
