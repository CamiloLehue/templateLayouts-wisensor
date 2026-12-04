import { useId, useRef, useState, type KeyboardEvent } from "react";
import {
  IconBolt,
  IconBroadcast,
  IconCode,
  IconCopy,
  IconDownload,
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

type InspectorTabId = "input" | "verification" | "output" | "code";

const TABS: ReadonlyArray<{ id: InspectorTabId; label: string }> = [
  { id: "input", label: "Entrada y API Key" },
  { id: "verification", label: "Verificación Analyzer" },
  { id: "output", label: "Output JSON" },
  { id: "code", label: "Código de integración" },
];

const CATEGORY_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "persona", label: "persona" },
  { id: "embarcacion", label: "embarcacion" },
  { id: "boya", label: "boya" },
];

export interface OutputInspectorPanelProps {
  flow: ReturnType<typeof useTrackOutputFlow>;
}

/**
 * Panel técnico accesible de 4 pestañas para probar entradas, auditar verificación ML,
 * inspeccionar el JSON de salida formateado y copiar snippets de integración.
 */
export function OutputInspectorPanel({ flow }: OutputInspectorPanelProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<InspectorTabId>("input");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = useId();
  const keyInputId = useId();
  const payloadId = useId();
  const siteInputId = useId();
  const trackInputId = useId();
  const wsSiteInputId = useId();
  const wsUrlInputId = useId();
  const wsFrameInputId = useId();

  const displayedJson = flow.rawResult
    ? flow.outputFormat === "alerta_normalizada"
      ? JSON.stringify(flow.normalizedOutput, null, 2)
      : JSON.stringify(flow.rawResult.raw, null, 2)
    : "";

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

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = TABS.length - 1;
    }
    if (nextIdx === null) return;
    event.preventDefault();
    setActiveTab(TABS[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <BentoTile
      headingLevel="h2"
      aria-label="Inspección y configuración del flujo de salida API"
      title="Configuración de entrada, trazabilidad y formato de salida"
      subtitle="Controla el payload consumido, la regla anti-robo Opción A y el JSON listo para terceros."
      action={
        <div className="flex flex-wrap items-center gap-2">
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={<IconSparkles size={14} />}
            onClick={() => flow.runDemoSimulation()}
          >
            Simular flujo visual (demo)
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {flow.errorMsg && <Alert variant="error">{flow.errorMsg}</Alert>}

        {flow.executionMode === "simulado" && flow.rawResult && (
          <Alert variant="warning">
            <strong>Resultado simulado (demo):</strong> estos valores ilustran el flujo visual sin consultar la base ni consumir el modelo real. Ingresa una X-API-Key arriba y pulsa «Ejecutar contra API real» para probar en vivo.
          </Alert>
        )}

        <div
          role="tablist"
          aria-label="Inspección del flujo de salida API"
          className="flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-border pb-1"
        >
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "relative shrink-0 rounded-t-lg px-3 py-2 text-xs whitespace-nowrap transition-colors",
                  selected
                    ? "font-semibold text-primary after:absolute after:inset-x-1 after:bottom-0 after:border-b-2 after:border-sky-600 dark:after:border-sky-400"
                    : "font-medium text-secondary hover:text-primary",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Panel 1: Entrada y API Key */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-input`}
          hidden={activeTab !== "input"}
        >
          <div className="grid grid-cols-1 gap-4 pt-1 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-7">
              <div className="flex flex-col gap-1.5">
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
                        className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Gestionar en Integraciones →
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
                  placeholder="Pega una llave wsa_... (se mantiene solo en memoria durante esta sesión)"
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
                {flow.isAdmin && flow.registeredKeys.length > 0 && (
                  <p className="text-[11px] text-secondary">
                    Llaves registradas en este servidor:{" "}
                    {flow.registeredKeys
                      .filter((k) => !k.revoked)
                      .slice(0, 4)
                      .map((k) => `${k.name} (${k.prefix}… · ${k.scopes.join(",")})`)
                      .join(" | ") || "solo llaves revocadas"}
                  </p>
                )}
              </div>

              {flow.sampleTracks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-secondary">
                    Cargar track real reciente:
                  </span>
                  {flow.sampleTracks.slice(0, 5).map((row) => (
                    <button
                      key={row.track_key}
                      type="button"
                      onClick={() => flow.applySampleTrack(row.track_key)}
                      className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-primary transition-colors hover:border-sky-500/60"
                    >
                      {row.track_key} ({row.clase_fuente})
                    </button>
                  ))}
                </div>
              )}

              {flow.inputMode === "ws_radar" ? (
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
                        Acción de destino al ejecutar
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
                      Radares activos del stream:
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
                        Estado: {flow.wsStatus}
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
                        className="h-9 min-w-[220px] flex-1 rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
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
                      rows={7}
                      value={flow.wsFrameText}
                      onChange={(e) => flow.setWsFrameText(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-primary"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-secondary">
                      <span>
                        Buffer acumulado:{" "}
                        <strong className="font-mono text-primary">
                          {flow.wsBufferedPoints.length} puntos
                        </strong>{" "}
                        · {flow.wsFramesCount} frames · {flow.wsExcludedCount} excluidos omitidos
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {flow.wsBufferSummary.slice(0, 5).map((item) => (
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
              ) : flow.inputMode === "track_get" ? (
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
              ) : (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={payloadId}
                      className="text-xs font-semibold text-primary"
                    >
                      JSON de entrada ({flow.snippets.endpoint})
                    </label>
                    {flow.inputMode === "detections" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        <IconBolt size={12} />
                        Guarda puntos en rt_detalle tras confirmar
                      </span>
                    )}
                  </div>
                  <textarea
                    id={payloadId}
                    rows={10}
                    value={flow.payloadText}
                    onChange={(e) => flow.setPayloadText(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-primary"
                  />
                </div>
              )}
            </div>

            {/* Regla Anti-Robo Opción A */}
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <IconShieldCheck size={17} className="text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Regla de alerta anti-robo en Output
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-secondary">
                Define cuándo el campo <code className="font-mono">alerta_robo_sugerida</code> sale en <strong className="text-primary">true</strong> para el sistema consumidor externo (por defecto Opción A: persona o embarcación validada/confiable).
              </p>

              <div className="space-y-2 border-t border-border/60 pt-3">
                <p className="text-[11px] font-semibold text-secondary">
                  Categorías que activan alerta:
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
              </div>

              <div className="border-t border-border/60 pt-3">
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

              <div className="mt-auto rounded-xl border border-border bg-foreground p-3 text-[11px] text-secondary">
                <p className="font-semibold text-primary">Esquema de entrada aceptado:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  <li><code>points</code>: arreglo con <code>codigo_centro</code>, <code>track_id</code>, <code>latitud</code>, <code>longitud</code>, <code>velocidad</code>, <code>snr</code>, <code>fechaDate</code>.</li>
                  <li><code>tracks</code>: lista de claves <code>sitio-track</code> ya replicadas.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 2: Verificación Analyzer */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-verification`}
          hidden={activeTab !== "verification"}
        >
          <div className="space-y-3 pt-1">
            {flow.normalizedOutput && flow.normalizedOutput.resultados.length > 0 ? (
              flow.normalizedOutput.resultados.map((item, idx) => (
                <div
                  key={`${item.track_key}-${idx}`}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded bg-foreground px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                        {item.track_key}
                      </code>
                      <span className="text-xs text-secondary">
                        Radar fuente:{" "}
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
                        className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Abrir en Revisión →
                      </Link>
                    </div>
                  </div>

                  {item.probs && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {Object.entries(item.probs).map(([clsName, prob]) => {
                        const pct = Math.round(prob * 100);
                        return (
                          <div
                            key={clsName}
                            className="rounded-xl border border-border/80 bg-foreground p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-primary">{clsName}</span>
                              <span className="font-mono text-secondary">{pct}%</span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-background">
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
                    <span>Modelo: <strong className="font-mono text-primary">{item.model_id ?? "—"}</strong></span>
                    <span>Margen: <strong className="font-mono text-primary">{item.margin ?? "—"}</strong></span>
                    <span>Evidencia video: <strong className="font-mono text-primary">{item.evidencia_video_url ?? "Sin clip NVR"}</strong></span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-secondary">
                {flow.normalizedOutput?.ingesta
                  ? `Ingesta completada (${flow.normalizedOutput.ingesta.insertados} puntos insertados, ${flow.normalizedOutput.ingesta.tracks} tracks), sin modelo activo o classify desactivado.`
                  : "Ejecuta una prueba real o pulsa «Simular flujo visual (demo)» para auditar cómo Analyzer verifica cada track."}
              </div>
            )}
          </div>
        </div>

        {/* Panel 3: Output JSON Formateado */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-output`}
          hidden={activeTab !== "output"}
        >
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ["alerta_normalizada", "Payload Alerta Anti-Robo"],
                    ["nativo_v1", "Contrato Nativo /api/v1"],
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
                className="max-h-96 overflow-auto rounded-2xl border border-border bg-background p-4 font-mono text-xs leading-relaxed text-primary"
              >
                {displayedJson}
              </pre>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-secondary">
                Aún no hay resultado emitido. Ejecuta una petición o corre la simulación visual arriba para obtener el JSON listo para tu sistema externo.
              </div>
            )}
          </div>
        </div>

        {/* Panel 4: Código de integración */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-code`}
          hidden={activeTab !== "code"}
        >
          <div className="grid grid-cols-1 gap-3 pt-1 lg:grid-cols-3">
            {[
              { title: "cURL", code: flow.snippets.curl },
              { title: "TypeScript / fetch", code: flow.snippets.typescript },
              { title: "Python (requests)", code: flow.snippets.python },
            ].map((block) => (
              <div
                key={block.title}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-border bg-background/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <IconCode size={14} />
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
                <pre className="overflow-auto rounded-xl border border-border bg-foreground p-2.5 font-mono text-[11px] text-secondary">
                  {block.code}
                </pre>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-border bg-background/60 p-3 text-xs text-secondary">
            <strong className="text-primary">Códigos de respuesta del contrato HTTP:</strong>{" "}
            <span className="font-mono">200</span> Clasificado ·{" "}
            <span className="font-mono">400</span> JSON o campos inválidos ·{" "}
            <span className="font-mono">401</span> X-API-Key ausente/inválida ·{" "}
            <span className="font-mono">403</span> Falta scope ({flow.snippets.requiredScope}) ·{" "}
            <span className="font-mono">409</span> Sin modelo ML activo en el servidor.
          </div>
        </div>
      </div>
    </BentoTile>
  );
}
