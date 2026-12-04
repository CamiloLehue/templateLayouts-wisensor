import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Alert, Button, HelpHint, Modal } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { AnalysisSummaryBadge } from "../components/VerdictBadge";
import { VERDICT_META } from "../libs/visionMeta";
import { VideoAnalysisPanel } from "../components/VideoAnalysisPanel";
import {
  useSaveVisionConfig,
  useVisionAnalyses,
  useVisionOverview,
} from "../hooks/useVision";
import type { VisionAnalysis, VisionConfig } from "../types/vision.types";

function buildVideoSrc(analysis: VisionAnalysis): string {
  if (analysis.source_type === "evidence") {
    return `/api/evidence/${encodeURIComponent(analysis.source_id)}/video`;
  }
  return `/api/cases/${encodeURIComponent(analysis.case_id ?? "")}/items/${encodeURIComponent(
    analysis.source_id,
  )}/file?variant=web`;
}

/**
 * YOLO Video Analytics workspace (`/videoanalitica`, backed by `/vision*`).
 */
export default function VisionPage() {
  const navigate = useNavigate();
  const { isAdmin } = usePermissions();

  const statusQuery = useVisionOverview();
  const analysesQuery = useVisionAnalyses();
  const saveConfigMutation = useSaveVisionConfig();

  const [draftOverride, setDraftOverride] = useState<VisionConfig | null>(null);
  const [openedAnalysisId, setOpenedAnalysisId] = useState<string | null>(null);

  const openedAnalysis = useMemo(
    () =>
      openedAnalysisId
        ? (analysesQuery.data ?? []).find((a) => a.id === openedAnalysisId) ?? null
        : null,
    [analysesQuery.data, openedAnalysisId],
  );

  const s = statusQuery.data;
  const cfg = draftOverride ?? s?.config ?? null;
  const model = s?.model;
  const fps = cfg?.fps || 2;
  const throughput = s?.ms_per_frame ? 1000 / s.ms_per_frame : null;

  const updateCfg = <K extends keyof VisionConfig>(key: K, value: VisionConfig[K]) => {
    if (!cfg) return;
    setDraftOverride({ ...cfg, [key]: value });
  };

  const handleSaveConfig = async () => {
    if (!isAdmin || !cfg) return;
    try {
      const saved = await saveConfigMutation.mutateAsync(cfg);
      setDraftOverride(saved);
    } catch {
      // Handled by useSaveVisionConfig
    }
  };

  const verdictEntries = useMemo(() => {
    const map = s?.by_verdict ?? {};
    const total = Math.max(1, ...Object.values(map));
    return Object.entries(map).map(([key, count]) => ({
      key,
      count,
      pct: Math.round((count / total) * 100),
      meta: VERDICT_META[key] ?? {
        label: key,
        color: "#94a3b8",
        pillClass: "",
      },
    }));
  }, [s?.by_verdict]);

  const analysisColumns = useMemo<TableColumn<VisionAnalysis>[]>(
    () => [
      {
        key: "created_at",
        header: "Fecha",
        sortable: true,
        render: (val) => <span className="font-mono text-xs">{fmtDate(val as number | null)}</span>,
      },
      {
        key: "source_type",
        header: "Origen",
        sortable: true,
        render: (val) => (
          <span>{val === "evidence" ? "Video NVR" : "Elemento de caso"}</span>
        ),
      },
      {
        key: "track_key",
        header: "Track",
        sortable: true,
        render: (val) =>
          val ? (
            <button
              type="button"
              className="font-mono text-xs font-semibold text-sky-400 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/revision?track=${encodeURIComponent(String(val))}`);
              }}
            >
              {String(val)}
            </button>
          ) : (
            <span className="text-secondary">—</span>
          ),
      },
      {
        key: "result",
        header: "Resultado",
        render: (_, row) => <AnalysisSummaryBadge analysis={row} />,
      },
      {
        key: "id",
        header: "Cuadros",
        render: (_, row) =>
          row.result ? (
            <span className="font-mono text-xs text-secondary">
              {row.result.frames ?? 0} · {row.result.ms_per_frame ?? "—"} ms
            </span>
          ) : (
            <span className="text-secondary">—</span>
          ),
      },
      {
        key: "case_id",
        header: "Caso",
        render: (val) =>
          val ? (
            <button
              type="button"
              className="text-xs font-medium text-sky-400 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/casos?id=${encodeURIComponent(String(val))}`);
              }}
            >
              Abrir caso
            </button>
          ) : (
            <span className="text-secondary">—</span>
          ),
      },
    ],
    [navigate],
  );

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <section
        aria-label="Cabecera de videoanalítica YOLO"
        className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
      >
        <h1 className="text-xl font-bold text-primary">Videoanalítica YOLO</h1>
        <p className="mt-1 text-xs text-secondary">
          Detección automática de personas y embarcaciones en clips rescatados del NVR y videos de casos, contrastada con la clasificación del radar.
        </p>
        <div className="mt-2">
          <HelpHint
            label="¿Cómo apoya la videoanalítica al modelo API?"
            description="Permite corroborar visualmente con keyframes YOLO si un track sospechoso era realmente una embarcación o persona para luego etiquetarlo en Revisión."
          />
        </div>
      </section>

      {statusQuery.isError && (
        <Alert variant="error">
          <strong>Error cargando estado YOLO:</strong> {getErrorMessage(statusQuery.error)}
        </Alert>
      )}

      {statusQuery.isLoading && !s ? (
        <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
          Cargando estado del modelo YOLO…
        </div>
      ) : (
        s && (
          <>
            <section
              aria-label="Indicadores de videoanalítica"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            >
              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Videos analizados</div>
                <div className="mt-1 text-2xl font-bold text-primary">{fmtNum(s.ok)}</div>
                <div className="mt-0.5 text-[11px] text-secondary">
                  {s.pending
                    ? `${s.pending} en cola`
                    : s.errors
                      ? `${s.errors} con error`
                      : "Sin errores"}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Tracks verificados</div>
                <div className="mt-1 text-2xl font-bold text-primary">
                  {fmtNum(s.tracks_verified)}
                </div>
                <div className="mt-0.5 text-[11px] text-secondary">
                  {fmtNum(s.checkable)} con clase verificable
                </div>
              </div>

              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Confirmación del radar</div>
                <div className="mt-1 text-2xl font-bold text-emerald-300">
                  {s.confirmation_rate === null
                    ? "—"
                    : `${Math.round(s.confirmation_rate * 100)}%`}
                </div>
                <div className="mt-0.5 text-[11px] text-secondary">
                  {fmtNum(s.confirmed)} de {fmtNum(s.checkable)}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Con persona</div>
                <div className="mt-1 text-2xl font-bold text-amber-300">
                  {fmtNum(s.with_object?.persona ?? 0)}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Con embarcación</div>
                <div className="mt-1 text-2xl font-bold text-cyan-300">
                  {fmtNum(s.with_object?.embarcacion ?? 0)}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-foreground p-3.5 shadow-xs">
                <div className="text-xs text-secondary">Velocidad (CPU)</div>
                <div className="mt-1 text-xl font-bold text-primary">
                  {s.ms_per_frame ? `${s.ms_per_frame} ms/cuadro` : "—"}
                </div>
                <div className="mt-0.5 text-[11px] text-secondary">
                  {throughput
                    ? `≈ ${(throughput / fps).toFixed(1)} s video/s a ${fps} fps`
                    : `${fmtNum(s.frames)} cuadros`}
                </div>
              </div>
            </section>

            <section
              aria-label="Veredictos y configuración del modelo"
              className="grid grid-cols-1 gap-4 lg:grid-cols-2"
            >
              <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
                <h2 className="mb-3 text-sm font-semibold text-primary">
                  Veredictos frente al radar
                </h2>
                {verdictEntries.length === 0 ? (
                  <p className="text-xs text-secondary">
                    Aún no hay análisis. Rescata video en Revisión o sube clips a un caso.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {verdictEntries.map((item) => (
                      <div key={item.key} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-primary">{item.meta.label}</span>
                          <span className="font-mono text-secondary">{fmtNum(item.count)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-background">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, item.pct)}%`,
                              backgroundColor: item.meta.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-primary">Modelo y parámetros</h2>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      model?.available
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {model?.available ? "Disponible" : "No encontrado"}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-2 rounded-lg border border-border/70 bg-background/50 p-3 text-xs">
                  <div>
                    <dt className="text-secondary">Archivo</dt>
                    <dd className="font-mono text-primary">
                      {model?.path?.split("/").pop() ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-secondary">Versión / Tamaño</dt>
                    <dd className="text-primary">
                      {model?.version ?? "—"} ·{" "}
                      {model?.size ? `${(model.size / 1048576).toFixed(1)} MB` : "—"}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-secondary">Clases activas</dt>
                    <dd className="text-primary">
                      {(model?.classes ?? []).join(", ") || "—"} · {model?.license ?? "AGPL-3.0"}
                    </dd>
                  </div>
                </dl>

                {cfg && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    <label className="flex flex-col gap-1 text-secondary">
                      Cuadros por segundo
                      <input
                        type="number"
                        step="0.5"
                        min={0.2}
                        max={10}
                        value={cfg.fps}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("fps", Number(e.target.value))}
                        className="h-8 rounded border border-border bg-background px-2 text-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-secondary">
                      Resolución
                      <select
                        value={cfg.imgsz}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("imgsz", Number(e.target.value))}
                        className="h-8 rounded border border-border bg-background px-2 text-primary"
                      >
                        {[480, 640, 960, 1280].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-secondary">
                      Confianza mínima
                      <input
                        type="number"
                        step="0.05"
                        min={0.05}
                        max={0.95}
                        value={cfg.conf}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("conf", Number(e.target.value))}
                        className="h-8 rounded border border-border bg-background px-2 text-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-secondary">
                      Máx. cuadros/video
                      <input
                        type="number"
                        min={60}
                        max={10000}
                        value={cfg.max_frames}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("max_frames", Number(e.target.value))}
                        className="h-8 rounded border border-border bg-background px-2 text-primary"
                      />
                    </label>
                    <label className="col-span-2 flex items-center gap-2 text-primary">
                      <input
                        type="checkbox"
                        checked={cfg.auto_evidence}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("auto_evidence", e.target.checked)}
                      />
                      Analizar automáticamente el video rescatado del NVR
                    </label>
                    <label className="col-span-2 flex items-center gap-2 text-primary">
                      <input
                        type="checkbox"
                        checked={cfg.auto_case_videos}
                        disabled={!isAdmin}
                        onChange={(e) => updateCfg("auto_case_videos", e.target.checked)}
                      />
                      Analizar automáticamente los videos subidos a casos
                    </label>

                    {isAdmin && (
                      <div className="col-span-2 flex justify-end pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="solid"
                          isLoading={saveConfigMutation.isPending}
                          onClick={() => void handleSaveConfig()}
                        >
                          Guardar
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section aria-label="Historial de análisis YOLO">
              <DataTableWidget
                title="Análisis ejecutados"
                subtitle="Haz clic en una fila completada para reproducir video con cajas YOLO"
                data={analysesQuery.data ?? []}
                columns={analysisColumns}
                pageSize={10}
                rowKey={(row) => row.id}
                onRowClick={(row) => {
                  if (row.status === "ok") {
                    setOpenedAnalysisId(row.id);
                  }
                }}
              />
            </section>
          </>
        )
      )}

      {openedAnalysis && (
        <Modal
          open
          onClose={() => setOpenedAnalysisId(null)}
          size="xl"
          title={`Análisis YOLO${
            openedAnalysis.track_key ? ` · track ${openedAnalysis.track_key}` : ""
          }`}
        >
          <VideoAnalysisPanel
            sourceType={
              openedAnalysis.source_type === "case_item" ? "case_item" : "evidence"
            }
            sourceId={openedAnalysis.source_id}
            src={buildVideoSrc(openedAnalysis)}
            analysis={openedAnalysis}
            onChange={() => {
              void statusQuery.refetch();
              void analysesQuery.refetch();
            }}
          />
        </Modal>
      )}
    </div>
  );
}
