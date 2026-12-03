import { useEffect, useRef } from "react";
import type { useBiometricCapture } from "../hooks/useBiometricCapture";

export function FaceView({
  bio,
  match,
  label,
}: {
  bio: ReturnType<typeof useBiometricCapture>;
  match?: number | null;
  label?: string | null;
}) {
  const { videoRef, face } = bio;
  const box = face?.box;
  const color = match == null ? "#22d3ee" : match >= 0.47 ? "#10b981" : "#f59e0b";

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-black">
      <video
        ref={videoRef}
        playsInline
        muted
        className="h-full w-full -scale-x-100 object-cover"
      />
      {box && (
        <div
          className="pointer-events-none absolute rounded border-2"
          style={{
            left: `${(1 - box.x - box.w) * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
            borderColor: color,
          }}
        >
          {label && (
            <span
              className="absolute -top-5 left-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-black"
              style={{ background: color }}
            >
              {label}
            </span>
          )}
        </div>
      )}
      {bio.status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/65 text-xs text-white">
          Cargando modelos y cámara…
        </div>
      )}
      {bio.status === "idle" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/65 text-xs text-slate-300">
          Cámara apagada
        </div>
      )}
      {bio.status === "error" && (
        <div className="absolute inset-0 flex items-center justify-center bg-rose-950/85 p-4 text-center text-xs text-rose-200">
          {bio.error}
        </div>
      )}
    </div>
  );
}

export function VoiceScope({
  bio,
  height = 90,
}: {
  bio: ReturnType<typeof useBiometricCapture>;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const w = (canvas.width = canvas.clientWidth * dpr);
      const h = (canvas.height = height * dpr);
      const g = canvas.getContext("2d");
      if (!g) return;
      g.clearRect(0, 0, w, h);

      const live = bio.liveRef.current;
      const n = live.bands.length || 32;
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = live.bands[i] ?? 0;
        const grad = g.createLinearGradient(0, h, 0, h - v * h);
        grad.addColorStop(0, "rgba(59,130,246,0.55)");
        grad.addColorStop(1, "rgba(34,211,238,0.9)");
        g.fillStyle = grad;
        g.fillRect(i * bw + 1, h - v * h * 0.95, Math.max(1, bw - 2), v * h * 0.95);
      }

      const hist = live.history;
      g.strokeStyle = "#fbbf24";
      g.lineWidth = 2 * dpr;
      g.beginPath();
      let pen = false;
      hist.forEach((p, idx) => {
        const x = (idx / 179) * w;
        if (p == null) {
          pen = false;
          return;
        }
        const y = h - ((Math.min(400, Math.max(60, p)) - 60) / 340) * h;
        if (pen) g.lineTo(x, y);
        else g.moveTo(x, y);
        pen = true;
      });
      g.stroke();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [bio.liveRef, height]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full rounded-lg border border-border bg-black/80"
      style={{ height }}
    />
  );
}

export function BiometricMeter({
  label,
  value,
  display,
  ok,
}: {
  label: string;
  value?: number | null;
  display: string;
  ok?: boolean | null;
}) {
  const pct = Math.max(0, Math.min(1, value ?? 0)) * 100;
  const tone =
    ok == null ? "#06b6d4" : ok ? "#10b981" : "#f59e0b";

  return (
    <div className="space-y-1 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-secondary">{label}</span>
        <strong style={{ color: tone }}>{display}</strong>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: tone }}
        />
      </div>
    </div>
  );
}
