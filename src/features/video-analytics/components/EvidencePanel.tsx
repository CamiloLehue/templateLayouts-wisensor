import { useMemo, useState } from "react";
import { IconDownload, IconPlayerPlay, IconRefresh, IconVideo } from "@tabler/icons-react";
import { Button, Modal } from "@/components/ui";
import { usePermissions } from "@/features/auth";
import type { ReviewTrackDetail } from "@/features/review";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtDur, fmtNum } from "@/utils/format";
import { useEvidenceActions, useVisionAnalyses } from "../hooks/useVision";
import { visionService } from "../services/vision.service";
import type { VisionAnalysis } from "../types/vision.types";
import { VideoAnalysisPanel } from "./VideoAnalysisPanel";
import { AnalysisSummaryBadge } from "./VerdictBadge";

interface EvidencePanelProps {
  detail: ReviewTrackDetail;
  onReloadTrack?: () => void;
}

/**
 * NVR evidence rescue and YOLO inspection panel wired into ReviewPage's `renderEvidenceSlot`.
 */
export function EvidencePanel({ detail, onReloadTrack }: EvidencePanelProps) {
  const { canMutate } = usePermissions();
  const toast = useToast();
  const site = detail.site;
  const evs = detail.evidence ?? [];

  const [preInput, setPreInput] = useState<string>(() =>
    String(site?.pre_s ?? 10),
  );
  const [postInput, setPostInput] = useState<string>(() =>
    String(site?.post_s ?? 10),
  );
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const analysesQuery = useVisionAnalyses({ track_key: detail.track_key });
  const { request, retry } = useEvidenceActions();

  const analysisByEvidence = useMemo(() => {
    const map: Record<string, VisionAnalysis> = {};
    for (const a of analysesQuery.data ?? []) {
      if (a.source_type === "evidence" && !map[a.source_id]) {
        map[a.source_id] = a;
      }
    }
    return map;
  }, [analysesQuery.data]);

  const handleRescue = async () => {
    if (!canMutate || !site?.nvr_id) return;
    try {
      await request.mutateAsync({
        track_key: detail.track_key,
        pre_s: Math.max(0, Number(preInput) || 0),
        post_s: Math.max(0, Number(postInput) || 0),
      });
      onReloadTrack?.();
    } catch {
      // Handled by useEvidenceActions
    }
  };

  const handleRetry = async (eid: string) => {
    if (!canMutate) return;
    try {
      await retry.mutateAsync(eid);
      onReloadTrack?.();
    } catch {
      // Handled by useEvidenceActions
    }
  };

  const handleDownload = async (eid: string) => {
    setDownloadingId(eid);
    try {
      await visionService.downloadEvidenceVideo(eid);
    } catch (error) {
      toast.error(getErrorMessage(error, "No se pudo descargar el video NVR."));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <section
      aria-label="Evidencia de video NVR y análisis YOLO"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconVideo size={17} className="text-sky-400" />
          <h3 className="text-sm font-semibold text-primary">
            Evidencia de video (NVR)
          </h3>
        </div>
        {!site?.nvr_id && (
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
            Sitio sin NVR vinculado
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border/70 bg-background/50 p-3 text-xs">
        <label className="flex flex-col gap-1 text-secondary">
          Antes (s)
          <input
            type="number"
            min={0}
            value={preInput}
            disabled={!canMutate}
            onChange={(e) => setPreInput(e.target.value)}
            className="h-8 w-20 rounded border border-border bg-background px-2 font-mono text-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-secondary">
          Después (s)
          <input
            type="number"
            min={0}
            value={postInput}
            disabled={!canMutate}
            onChange={(e) => setPostInput(e.target.value)}
            className="h-8 w-20 rounded border border-border bg-background px-2 font-mono text-primary"
          />
        </label>
        <span className="pb-1 text-secondary">
          Duración del track:{" "}
          <strong className="text-primary">
            {fmtDur(detail.features?.duration_s)}
          </strong>
        </span>
        {canMutate && (
          <div className="ml-auto">
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!site?.nvr_id}
              isLoading={request.isPending}
              onClick={() => void handleRescue()}
            >
              Rescatar video
            </Button>
          </div>
        )}
      </div>

      {evs.length === 0 ? (
        <p className="text-xs text-secondary">
          Sin clips rescatados aún para este track.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {evs.map((ev) => {
            const analysis = analysisByEvidence[ev.id];
            const isOk = ev.status === "ok";
            const isErr = ev.status === "error";
            return (
              <div
                key={ev.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border/70 bg-background/50 p-2.5 text-xs"
              >
                {isOk ? (
                  <button
                    type="button"
                    onClick={() => setPlayingId(ev.id)}
                    className="h-14 w-24 shrink-0 overflow-hidden rounded border border-border bg-black"
                  >
                    <img
                      src={`/api/evidence/${encodeURIComponent(ev.id)}/thumb`}
                      alt={`Canal ${ev.channel ?? "?"}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded border border-border bg-background font-mono text-[11px] text-secondary">
                    {ev.status}
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <strong className="truncate text-primary">
                    Canal {ev.channel ?? "—"} · {fmtDate(ev.start_ts)} →{" "}
                    {ev.end_ts && ev.start_ts
                      ? fmtDur(ev.end_ts - ev.start_ts)
                      : "—"}
                  </strong>
                  <span className="truncate text-[11px] text-secondary">
                    margen {ev.pre_s ?? 0}s / {ev.post_s ?? 0}s
                    {ev.bytes ? ` · ${fmtNum(ev.bytes / 1048576, 1)} MB` : ""}
                    {ev.error ? ` · ${ev.error}` : ""}
                  </span>
                  {analysis && <AnalysisSummaryBadge analysis={analysis} />}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      isOk
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : isErr
                          ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                          : "border-sky-500/40 bg-sky-500/15 text-sky-300"
                    }`}
                  >
                    {isOk ? "listo" : ev.status}
                  </span>
                  {isOk && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={<IconPlayerPlay size={13} />}
                        onClick={() => setPlayingId(ev.id)}
                      >
                        YOLO
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        isLoading={downloadingId === ev.id}
                        leftIcon={<IconDownload size={13} />}
                        onClick={() => void handleDownload(ev.id)}
                      >
                        Descargar
                      </Button>
                    </>
                  )}
                  {isErr && canMutate && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={retry.isPending}
                      leftIcon={<IconRefresh size={13} />}
                      onClick={() => void handleRetry(ev.id)}
                    >
                      Reintentar
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {playingId && (
        <Modal
          open
          onClose={() => {
            setPlayingId(null);
            void analysesQuery.refetch();
          }}
          size="xl"
          title="Evidencia con videoanalítica"
        >
          <VideoAnalysisPanel
            sourceType="evidence"
            sourceId={playingId}
            src={`/api/evidence/${encodeURIComponent(playingId)}/video`}
            analysis={analysisByEvidence[playingId] ?? null}
            onChange={() => void analysesQuery.refetch()}
          />
        </Modal>
      )}
    </section>
  );
}
