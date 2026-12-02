import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  IconFolderPlus,
  IconPlayerPause,
  IconPlayerPlay,
  IconSearch,
} from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { TrackClassCheck } from "@/features/classification";
import { SiteProvenanceModal } from "@/features/sites";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtDur, fmtNum } from "@/utils/format";
import {
  useBatchLabelTracks,
  useReviewTrackDetail,
  useSimilarReviewTracks,
} from "../hooks/useReview";
import type {
  ReviewSimilarTrackItem,
  ReviewTrackDetail,
  ReviewTrackPoint,
  TaxonomyLabel,
} from "../types/review.types";
import { LabelBar } from "./LabelBar";
import { ReviewMap3D } from "./ReviewMap3D";

const SPEED_THRESHOLD_MS = 1.5;

function fmtPct(v?: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) {
    return "—";
  }
  return `${Math.round(v * 100)}%`;
}

function fmtClock(t?: number | null): string {
  if (!t) {
    return "—";
  }
  return new Date(t * 1000).toLocaleTimeString("es-CL");
}

function parseProbs(
  raw?: Record<string, number> | string | null,
): Array<[string, number]> {
  if (!raw) {
    return [];
  }
  try {
    const parsed =
      typeof raw === "string"
        ? (JSON.parse(raw) as Record<string, number>)
        : raw;
    return Object.entries(parsed)
      .filter(([, val]) => Number.isFinite(val))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  } catch {
    return [];
  }
}

/** Props for `SpeedProfile`. */
export interface SpeedProfileProps {
  points: ReviewTrackPoint[];
  currentIndex?: number | null;
  thresholdMs?: number;
}

/**
 * SVG speed profile with time axis in seconds/minutes, dashed visual threshold,
 * and interactive playback cursor indicator.
 */
export function SpeedProfile({
  points,
  currentIndex = null,
  thresholdMs = SPEED_THRESHOLD_MS,
}: SpeedProfileProps) {
  if (points.length < 2) {
    return null;
  }

  const width = 420;
  const height = 84;
  const padTop = 8;
  const padBottom = 18;
  const plotHeight = height - padTop - padBottom;

  const speeds = points.map((p) =>
    p.velocidad !== null && p.velocidad !== undefined && Number.isFinite(p.velocidad)
      ? Math.max(0, p.velocidad)
      : 0,
  );
  const vmax = Math.max(thresholdMs * 1.2, 0.5, ...speeds);
  const t0 = points[0].t;
  const tEnd = points[points.length - 1].t;
  const spanSec = Math.max(1, tEnd - t0);

  const step = Math.max(1, Math.floor(points.length / 240));
  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < points.length; i += step) {
    const x = (i / (points.length - 1)) * width;
    const y = padTop + plotHeight - (speeds[i] / vmax) * plotHeight;
    coords.push({ x, y });
  }
  const lastIdx = points.length - 1;
  if (lastIdx % step !== 0) {
    coords.push({
      x: width,
      y: padTop + plotHeight - (speeds[lastIdx] / vmax) * plotHeight,
    });
  }

  const polylinePoints = coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const baselineY = padTop + plotHeight;
  const polygonPoints = `0,${baselineY} ${polylinePoints} ${width},${baselineY}`;
  const thresholdY =
    padTop + plotHeight - Math.min(1, thresholdMs / vmax) * plotHeight;

  const cursorX =
    currentIndex !== null &&
    currentIndex >= 0 &&
    currentIndex < points.length
      ? (currentIndex / (points.length - 1)) * width
      : null;

  return (
    <svg
      data-testid="review-speed-profile"
      viewBox={`0 0 ${width} ${height}`}
      className="h-20 w-full overflow-visible"
      role="img"
      aria-label="Perfil de velocidad del track"
    >
      <polygon points={polygonPoints} fill="rgba(34, 211, 238, 0.16)" />
      <polyline
        points={polylinePoints}
        fill="none"
        stroke="#22d3ee"
        strokeWidth="2"
      />
      <line
        x1={0}
        x2={width}
        y1={thresholdY}
        y2={thresholdY}
        stroke="#f59e0b"
        strokeWidth="1"
        strokeDasharray="4 3"
      />
      <text
        x={width - 2}
        y={Math.max(10, thresholdY - 3)}
        textAnchor="end"
        fill="#f59e0b"
        fontSize="9"
      >
        umbral {fmtNum(thresholdMs, 1)} m/s
      </text>

      {cursorX !== null && (
        <line
          x1={cursorX}
          x2={cursorX}
          y1={padTop}
          y2={baselineY}
          stroke="#fde047"
          strokeWidth="1.5"
        />
      )}

      <line
        x1={0}
        x2={width}
        y1={baselineY}
        y2={baselineY}
        stroke="currentColor"
        strokeOpacity="0.2"
      />
      <text x={2} y={height - 4} fill="currentColor" fillOpacity="0.65" fontSize="9">
        0s
      </text>
      <text
        x={width / 2}
        y={height - 4}
        textAnchor="middle"
        fill="currentColor"
        fillOpacity="0.65"
        fontSize="9"
      >
        {fmtDur(spanSec / 2)}
      </text>
      <text
        x={width - 2}
        y={height - 4}
        textAnchor="end"
        fill="currentColor"
        fillOpacity="0.65"
        fontSize="9"
      >
        {fmtDur(spanSec)}
      </text>
    </svg>
  );
}

function MeterRows({
  entries,
  barColor,
}: {
  entries: Array<[string, number]>;
  barColor: string;
}) {
  return (
    <div className="space-y-1.5">
      {entries.map(([name, value]) => (
        <div
          key={name}
          className="grid grid-cols-[minmax(0,110px)_1fr_44px] items-center gap-2 text-xs"
        >
          <span className="truncate text-secondary">{name}</span>
          <div className="h-2 overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, Math.min(100, value * 100))}%`,
                backgroundColor: barColor,
              }}
            />
          </div>
          <span className="text-right font-mono font-medium text-primary">
            {fmtPct(value)}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Props for `TrackDetail`. */
export interface TrackDetailProps {
  trackKey: string;
  labels: TaxonomyLabel[];
  canMutate: boolean;
  isLabeling?: boolean;
  onLabel: (labelId: string) => void;
  onRemoveLabel?: () => void;
  onSelectTrack: (trackKey: string) => void;
  renderEvidenceSlot?: (track: ReviewTrackDetail) => ReactNode;
  onOpenAddToCase?: (trackKey: string) => void;
}

/**
 * Complete track inspection panel: metadata header, 3D Mapbox view, speed profile
 * playback, summary KPIs, label bar, `TrackClassCheck`, similar-tracks batch labeling,
 * and extensible Fase 6 evidence/case slots.
 */
export function TrackDetail({
  trackKey,
  labels,
  canMutate,
  isLabeling = false,
  onLabel,
  onRemoveLabel,
  onSelectTrack,
  renderEvidenceSlot,
  onOpenAddToCase,
}: TrackDetailProps) {
  const detailQuery = useReviewTrackDetail(trackKey);
  const similarMutation = useSimilarReviewTracks();
  const batchLabelMutation = useBatchLabelTracks();

  const [scrubState, setScrubState] = useState<{
    key: string;
    index: number | null;
    playing: boolean;
  }>({ key: trackKey, index: null, playing: false });

  const [similarState, setSimilarState] = useState<{
    key: string;
    rows: ReviewSimilarTrackItem[] | null;
    picked: string[];
  }>({ key: trackKey, rows: null, picked: [] });

  const scrubIndex = scrubState.key === trackKey ? scrubState.index : null;
  const playing = scrubState.key === trackKey ? scrubState.playing : false;
  const similarRows = similarState.key === trackKey ? similarState.rows : null;
  const pickedSimilar =
    similarState.key === trackKey ? similarState.picked : [];

  const detail = detailQuery.data;
  const points = useMemo(() => detail?.points ?? [], [detail?.points]);

  useEffect(() => {
    if (!playing || points.length < 2) {
      return undefined;
    }
    const step = Math.max(1, Math.round(points.length / 200));
    const timer = window.setInterval(() => {
      setScrubState((prev) => {
        const baseIdx = prev.key === trackKey ? prev.index : null;
        const next = (baseIdx ?? -1) + step;
        if (next >= points.length - 1) {
          return { key: trackKey, index: points.length - 1, playing: false };
        }
        return { key: trackKey, index: next, playing: true };
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [playing, points.length, trackKey]);

  const colorMap = useMemo(
    () => Object.fromEntries(labels.map((item) => [item.id, item.color])),
    [labels],
  );

  if (detailQuery.isLoading && !detail) {
    return (
      <section
        aria-label={`Cargando detalle de ${trackKey}`}
        className="rounded-xl border border-border bg-foreground p-6 text-center text-sm text-secondary"
      >
        Reconstruyendo track <code className="font-mono">{trackKey}</code>…
      </section>
    );
  }

  if (detailQuery.isError) {
    return (
      <Alert variant="error">
        {getErrorMessage(
          detailQuery.error,
          `No se pudo cargar el detalle del track ${trackKey}.`,
        )}
      </Alert>
    );
  }

  if (!detail) {
    return null;
  }

  const f = detail.features ?? {};
  const h = detail.header ?? {};
  const siteName = h.centro || detail.site?.name || "Sitio sin nombre";
  const sourceClass = f.clase_fuente ?? h.clasificacion ?? null;
  const trackColor =
    (sourceClass && colorMap[String(sourceClass)]) || "#22d3ee";

  const radarEntries = Object.entries(detail.radar_mean ?? {})
    .filter((entry): entry is [string, number] =>
      entry[1] !== null && entry[1] !== undefined && entry[1] > 0.005,
    )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const probEntries = parseProbs(detail.prediction?.probs);
  const currentPoint =
    scrubIndex !== null && scrubIndex >= 0 && scrubIndex < points.length
      ? points[scrubIndex]
      : null;

  const handleFindSimilar = async () => {
    try {
      const res = await similarMutation.mutateAsync({
        trackKey: detail.track_key,
        params: { k: 30, hours: 72, unlabeled_only: true },
      });
      setSimilarState({
        key: trackKey,
        rows: res.results,
        picked: [],
      });
    } catch {
      // Handled by useSimilarReviewTracks onError toast
    }
  };

  const handleBatchSimilar = async (labelId: string) => {
    if (!canMutate || pickedSimilar.length === 0) {
      return;
    }
    const targetKeys = [...pickedSimilar];
    try {
      await batchLabelMutation.mutateAsync({
        trackKeys: targetKeys,
        label: labelId,
      });
      setSimilarState((prev) => ({
        key: trackKey,
        rows:
          prev.key === trackKey && prev.rows
            ? prev.rows.filter((item) => !targetKeys.includes(item.track_key))
            : prev.rows,
        picked: [],
      }));
    } catch {
      // Handled by useBatchLabelTracks onError toast
    }
  };

  const togglePickSimilar = (key: string) => {
    setSimilarState((prev) => {
      const currentPicked = prev.key === trackKey ? prev.picked : [];
      const currentRows = prev.key === trackKey ? prev.rows : null;
      return {
        key: trackKey,
        rows: currentRows,
        picked: currentPicked.includes(key)
          ? currentPicked.filter((item) => item !== key)
          : [...currentPicked, key],
      };
    });
  };

  const kpiItems: Array<[string, string]> = [
    ["Puntos", fmtNum(detail.points_total ?? points.length)],
    ["Duración", fmtDur(f.duration_s)],
    ["Recorrido", `${fmtNum(f.path_m, 0)} m`],
    ["Desplaz.", `${fmtNum(f.displacement_m, 0)} m`],
    ["Rectitud", fmtNum(f.straightness, 2)],
    ["Vel. media", `${fmtNum(f.speed_mean, 1)} m/s`],
    ["Vel. máx.", `${fmtNum(f.speed_max, 1)} m/s`],
    [
      "Giro medio",
      f.heading_change_mean != null
        ? `${fmtNum(f.heading_change_mean, 0)}°`
        : "—",
    ],
    ["SNR medio", fmtNum(f.snr_mean, 1)],
    ["RCS medio", fmtNum(f.rcs_mean, 3)],
    ["Muestreo", f.point_rate_hz ? `${fmtNum(f.point_rate_hz, 1)} Hz` : "—"],
    ["En módulo", fmtPct(f.frac_modulo)],
  ];

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={`Detalle del track ${detail.track_key}`}
        className="flex flex-col gap-4 rounded-xl border border-border bg-foreground p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-primary">
                {siteName} ·{" "}
                <span className="font-mono">
                  #{h.track_id || detail.track_key}
                </span>
              </h2>
              <code className="rounded border border-border bg-background px-2 py-0.5 font-mono text-xs text-secondary">
                {detail.track_key}
              </code>
              {f.clase_fuente && (
                <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-medium text-blue-400">
                  fuente: {f.clase_fuente}
                </span>
              )}
              {h.clasificacion && (
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-secondary">
                  radar: {h.clasificacion}
                </span>
              )}
              {detail.prediction && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    detail.prediction.reliable
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-amber-500/15 text-amber-400"
                  }`}
                >
                  modelo: {detail.prediction.pred}{" "}
                  {fmtPct(detail.prediction.conf)}
                </span>
              )}
              {detail.label && (
                <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-xs font-semibold text-purple-300">
                  etiqueta: {detail.label.label}
                </span>
              )}
            </div>
            <p className="text-xs text-secondary">
              {fmtDate(f.t_start)} → {fmtClock(f.t_end)} · Sensor:{" "}
              {h.model || "—"} {h.serial || ""} · Artefacto:{" "}
              {h.artefacto_naval || "—"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {detail.site_id != null && (
              <SiteProvenanceModal
                siteId={detail.site_id}
                siteName={siteName}
              />
            )}
            {onOpenAddToCase && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconFolderPlus size={15} />}
                onClick={() => onOpenAddToCase(detail.track_key)}
              >
                Agregar a caso
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <ReviewMap3D
              trackKey={detail.track_key}
              points={points}
              zones={detail.site?.zones}
              currentIndex={scrubIndex}
              trackColor={trackColor}
            />

            {points.length > 1 && (
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={playing ? "Pausar recorrido" : "Reproducir recorrido"}
                    leftIcon={
                      playing ? (
                        <IconPlayerPause size={14} />
                      ) : (
                        <IconPlayerPlay size={14} />
                      )
                    }
                    onClick={() => {
                      const shouldReset =
                        !playing &&
                        (scrubIndex === null || scrubIndex >= points.length - 1);
                      setScrubState({
                        key: trackKey,
                        index: shouldReset ? 0 : scrubIndex,
                        playing: !playing,
                      });
                    }}
                  >
                    {playing ? "Pausar" : "Reproducir"}
                  </Button>
                  <span className="font-mono text-xs text-primary">
                    {currentPoint
                      ? `${fmtClock(currentPoint.t)} · ${fmtNum(currentPoint.velocidad, 1)} m/s${currentPoint.zona ? ` · ${currentPoint.zona}` : ""}`
                      : `${fmtClock(points[0]?.t)} · ${fmtNum(points.length)} muestras`}
                  </span>
                </div>

                <SpeedProfile points={points} currentIndex={scrubIndex} />

                <input
                  type="range"
                  aria-label="Línea de tiempo del track"
                  min={0}
                  max={points.length - 1}
                  value={scrubIndex ?? 0}
                  onChange={(event) => {
                    setScrubState({
                      key: trackKey,
                      index: Number(event.target.value),
                      playing: false,
                    });
                  }}
                  className="w-full cursor-pointer accent-blue-500"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <div className="rounded-lg border border-border bg-background/50 p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
                Clasificar / Etiquetar
              </h3>
              <LabelBar
                labels={labels}
                currentLabel={detail.label?.label}
                onLabel={onLabel}
                onRemoveLabel={onRemoveLabel}
                canMutate={canMutate}
                disabled={isLabeling}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {kpiItems.map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-lg border border-border bg-background/50 px-2.5 py-2"
                >
                  <div className="text-[11px] text-secondary">{label}</div>
                  <div className="font-mono text-sm font-semibold text-primary">
                    {val}
                  </div>
                </div>
              ))}
            </div>

            {(detail.zones?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-border bg-background/50 p-3">
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-secondary">
                  Zonas cruzadas ({detail.zones?.length})
                </h3>
                <div className="space-y-1">
                  {detail.zones?.map((z) => (
                    <div
                      key={z.zone_id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-primary">{z.zone}</span>
                      <span className="font-mono text-secondary">
                        {fmtNum(z.points)} pts · {fmtDur(z.dwell_s)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background/50 p-3">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
                  Confianzas del radar
                </h3>
                {radarEntries.length > 0 ? (
                  <MeterRows entries={radarEntries} barColor="#38bdf8" />
                ) : (
                  <p className="text-xs text-secondary">
                    Este sensor no reporta confianzas por clase.
                  </p>
                )}
              </div>

              {probEntries.length > 0 && (
                <div className="rounded-lg border border-border bg-background/50 p-3">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
                    Probabilidades ML
                  </h3>
                  <MeterRows entries={probEntries} barColor="#a78bfa" />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <TrackClassCheck trackKey={detail.track_key} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-label="Tracks similares sin etiquetar"
          className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-primary">
                Tracks similares sin etiquetar
              </h3>
              <p className="text-xs text-secondary">
                Busca comportamientos parecidos en las últimas 72 h para validar
                en bloque o saltar al track.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconSearch size={14} />}
              isLoading={similarMutation.isPending}
              onClick={() => void handleFindSimilar()}
            >
              Buscar similares
            </Button>
          </div>

          {similarRows && similarRows.length === 0 && (
            <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-secondary">
              No se encontraron tracks similares sin etiquetar en las últimas 72 h.
            </p>
          )}

          {similarRows && similarRows.length > 0 && (
            <div className="space-y-3">
              {pickedSimilar.length > 0 && (
                <div className="rounded-lg border border-border bg-background/60 p-2.5">
                  <div className="mb-2 text-xs font-medium text-primary">
                    Etiquetar {pickedSimilar.length} similares seleccionados:
                  </div>
                  <LabelBar
                    labels={labels}
                    onLabel={(labelId) => void handleBatchSimilar(labelId)}
                    canMutate={canMutate}
                    disabled={batchLabelMutation.isPending}
                  />
                </div>
              )}

              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {similarRows.map((row) => {
                  const checked = pickedSimilar.includes(row.track_key);
                  return (
                    <div
                      key={row.track_key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/50 px-3 py-2 text-xs"
                    >
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar similar ${row.track_key}`}
                          checked={checked}
                          onChange={() => togglePickSimilar(row.track_key)}
                          className="h-4 w-4 rounded border-border"
                        />
                        <code className="font-mono text-primary">
                          {row.track_key}
                        </code>
                        <span className="text-secondary">
                          {row.clase_fuente || "—"} · {fmtNum(row.n_points)} pts ·
                          dist {fmtNum(row.distance, 2)} · {fmtDate(row.t_start)}
                        </span>
                      </label>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onSelectTrack(row.track_key)}
                      >
                        Abrir {row.track_key}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {renderEvidenceSlot ? (
          <div className="flex flex-col">{renderEvidenceSlot(detail)}</div>
        ) : null}
      </div>
    </div>
  );
}
