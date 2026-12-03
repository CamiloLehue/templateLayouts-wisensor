import { Button } from "@/components/ui";
import { usePermissions } from "@/features/auth";
import { fmtDur } from "@/utils/format";
import {
  useAnalyzeVideo,
  useVisionAnalyses,
  useVisionAnalysis,
} from "../hooks/useVision";
import type { VisionAnalysis } from "../types/vision.types";
import { DetectionPlayer } from "./DetectionPlayer";
import { AnalysisSummaryBadge } from "./VerdictBadge";

interface VideoAnalysisPanelProps {
  sourceType: "evidence" | "case_item";
  sourceId: string;
  src: string;
  analysis?: VisionAnalysis | null;
  onChange?: () => void;
}

/**
 * Embedded YOLO inspection panel shared between VisionPage modal, EvidencePanel, and Case ItemViewer.
 */
export function VideoAnalysisPanel({
  sourceType,
  sourceId,
  src,
  analysis: initialAnalysis,
  onChange,
}: VideoAnalysisPanelProps) {
  const { canMutate } = usePermissions();
  const analyzeMutation = useAnalyzeVideo();

  const listQuery = useVisionAnalyses(
    { source_type: sourceType, source_id: sourceId },
    initialAnalysis === undefined ||
      initialAnalysis === null ||
      initialAnalysis.status === "queued" ||
      initialAnalysis.status === "running",
  );

  const triggeredJobQuery = useVisionAnalysis(analyzeMutation.data?.id ?? null);

  const analysis =
    triggeredJobQuery.data ??
    analyzeMutation.data ??
    listQuery.data?.[0] ??
    initialAnalysis ??
    null;

  const r = analysis?.result;

  const handleRun = async () => {
    try {
      await analyzeMutation.mutateAsync({
        source_type: sourceType,
        source_id: sourceId,
        force: Boolean(analysis),
      });
      onChange?.();
    } catch {
      // Toast handled by useAnalyzeVideo
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <DetectionPlayer
        src={src}
        analysisId={analysis?.status === "ok" ? analysis.id : null}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {analysis ? (
            <AnalysisSummaryBadge analysis={analysis} />
          ) : (
            <span className="text-xs text-secondary">Sin videoanalítica todavía.</span>
          )}
        </div>
        {canMutate && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={analyzeMutation.isPending}
            onClick={() => void handleRun()}
          >
            {analysis ? "Reanalizar con YOLO" : "Analizar con YOLO"}
          </Button>
        )}
      </div>

      {r && (
        <div className="flex flex-col gap-2.5 text-xs text-secondary">
          <div>
            {r.frames ?? 0} cuadros a {r.fps ?? "—"} fps · {r.ms_per_frame ?? "—"} ms/cuadro ·
            video {r.video?.width ?? "?"}×{r.video?.height ?? "?"},{" "}
            {fmtDur(r.video?.duration_s)}
            {r.expected && (
              <>
                {" "}
                · clase esperada <strong className="text-primary">{r.expected}</strong> (
                {r.expected_source ?? "radar"})
              </>
            )}
          </div>

          {r.keyframes && r.keyframes.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {r.keyframes.map((kf) => (
                <figure
                  key={kf.file}
                  className="overflow-hidden rounded-lg border border-border/70 bg-background/60"
                >
                  <img
                    src={`/api/vision/keyframe/${encodeURIComponent(kf.file)}`}
                    alt={kf.class}
                    loading="lazy"
                    className="h-24 w-full object-cover"
                  />
                  <figcaption className="px-2 py-1 font-mono text-[11px] text-primary">
                    {kf.class} · {fmtDur(kf.t)}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
