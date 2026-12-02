import { useEffect, useRef, useState } from "react";
import { useVisionDetections } from "../hooks/useVision";

const BOX_COLORS: Record<string, string> = {
  persona: "#facc15",
  embarcacion: "#22d3ee",
};

interface DetectionPlayerProps {
  src: string;
  analysisId?: string | null;
  autoPlay?: boolean;
}

/**
 * HTML5 video player paired with a synced canvas overlay rendering YOLO bounding boxes.
 */
export function DetectionPlayer({
  src,
  analysisId,
  autoPlay = false,
}: DetectionPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);

  const detectionsQuery = useVisionDetections(analysisId);
  const dets = detectionsQuery.data?.detections;

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.videoWidth > 0 && video.videoHeight > 0) {
        const w = video.clientWidth || video.videoWidth;
        const h = video.clientHeight || video.videoHeight;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          if (showBoxes && dets && dets.length > 0) {
            const scale = Math.min(w / video.videoWidth, h / video.videoHeight);
            const dw = video.videoWidth * scale;
            const dh = video.videoHeight * scale;
            const ox = (w - dw) / 2;
            const oy = (h - dh) / 2;
            const t = video.currentTime;

            let best = Infinity;
            for (const box of dets) {
              best = Math.min(best, Math.abs(box[0] - t));
            }
            if (best <= 0.6) {
              ctx.lineWidth = 2;
              ctx.font = "12px system-ui, sans-serif";
              for (const [dt, cls, conf, x1, y1, x2, y2] of dets) {
                if (Math.abs(Math.abs(dt - t) - best) > 1e-6) continue;
                const color = BOX_COLORS[cls] ?? "#ffffff";
                const rx = ox + x1 * dw;
                const ry = oy + y1 * dh;
                const rw = (x2 - x1) * dw;
                const rh = (y2 - y1) * dh;
                ctx.strokeStyle = color;
                ctx.strokeRect(rx, ry, rw, rh);
                const label = `${cls} ${(conf * 100).toFixed(0)}%`;
                const tw = ctx.measureText(label).width + 8;
                ctx.fillStyle = color;
                ctx.fillRect(rx, Math.max(0, ry - 16), tw, 16);
                ctx.fillStyle = "#000000";
                ctx.fillText(label, rx + 4, Math.max(12, ry - 4));
              }
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [dets, showBoxes]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative w-full overflow-hidden rounded-lg border border-border bg-black">
        <video
          ref={videoRef}
          src={src}
          controls
          autoPlay={autoPlay}
          muted
          playsInline
          className="block max-h-[420px] w-full object-contain"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      </div>

      {analysisId && (
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-secondary">
          <input
            type="checkbox"
            checked={showBoxes}
            onChange={(e) => setShowBoxes(e.target.checked)}
          />
          <span>Mostrar detecciones YOLO</span>
          {dets && <span className="font-mono text-secondary">· {dets.length} cajas</span>}
        </label>
      )}
    </div>
  );
}
