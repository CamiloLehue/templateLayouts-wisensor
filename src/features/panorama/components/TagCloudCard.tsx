import { useNavigate } from "react-router";
import type { PanoramaCloudTag } from "../types/panorama.types";

const TAG_BADGES: Record<string, string> = {
  centro: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  radar: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
  zona: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  clase: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  caso: "border-amber-500/30 bg-amber-500/10 text-amber-300",
};

interface TagCloudCardProps {
  items: PanoramaCloudTag[];
}

/** Interactive weighted term cloud linking centers, radars, zones, classes, and cases. */
export function TagCloudCard({ items }: TagCloudCardProps) {
  const navigate = useNavigate();
  const maxW = Math.max(1, ...items.map((item) => item.weight || 1));

  const openTag = (item: PanoramaCloudTag) => {
    if (item.type === "centro") {
      navigate(`/360?site=${encodeURIComponent(String(item.ref))}`);
      return;
    }
    if (item.type === "caso") {
      navigate(`/revision?case=${encodeURIComponent(String(item.ref))}`);
      return;
    }
    navigate(`/revision?q=${encodeURIComponent(item.text)}`);
  };

  return (
    <section
      aria-label="Mapa de términos del período"
      className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-primary">
          Centros, radares, zonas, clases y casos del período
        </h2>
        <span className="text-xs text-secondary">{items.length} elementos</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const ratio = Math.sqrt((item.weight || 1) / maxW);
          const fontSize = `${Math.round(12 + ratio * 7)}px`;
          const tone = TAG_BADGES[item.type] ?? "border-border bg-background text-primary";
          return (
            <button
              key={`${item.type}-${item.ref}-${item.text}`}
              type="button"
              onClick={() => openTag(item)}
              style={{ fontSize }}
              className={`rounded-full border px-2.5 py-0.5 font-medium transition hover:scale-[1.02] ${tone}`}
              title={`${item.type} · peso ${item.weight}`}
            >
              {item.text}
            </button>
          );
        })}
      </div>
    </section>
  );
}
