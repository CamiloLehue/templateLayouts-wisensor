import { colorFor, fmtNum } from "@/utils/format";
import type { DiscoverRelationsResponse } from "../types/workspace.types";

/** Theme-aware circular SVG relationship graph highlighting cross-engine links and edge scores. */
export function RelationsGraphSvg({
  graph,
}: {
  graph: DiscoverRelationsResponse["graph"];
}) {
  if (!graph || !graph.nodes.length) return null;

  const W = 760;
  const H = 420;
  const R = Math.min(W, H) / 2 - 70;
  const pos: Record<string, [number, number]> = {};
  graph.nodes.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / graph.nodes.length - Math.PI / 2;
    pos[n.id] = [W / 2 + R * Math.cos(angle), H / 2 + R * Math.sin(angle)];
  });

  const linked = new Set(graph.edges.flatMap((e) => [e.source, e.target]));

  return (
    <div className="overflow-auto rounded-lg border border-border bg-background/60 p-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto h-auto max-h-[420px] w-full max-w-[760px] text-primary"
        role="img"
        aria-label="Grafo de relaciones entre datasets"
      >
        {graph.edges.map((e, i) => {
          const src = pos[e.source];
          const dst = pos[e.target];
          if (!src || !dst) return null;
          const [x1, y1] = src;
          const [x2, y2] = dst;
          return (
            <g key={i}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#3b82f6"
                strokeOpacity={0.35 + 0.65 * e.score}
                strokeWidth={1.2 + 3.5 * e.score}
              />
              <text
                x={(x1 + x2) / 2}
                y={(y1 + y2) / 2 - 4}
                textAnchor="middle"
                className="fill-sky-600 text-[10px] font-medium dark:fill-sky-300"
              >
                {e.label} ({e.kind})
              </text>
            </g>
          );
        })}

        {graph.nodes.map((n) => {
          const pt = pos[n.id];
          if (!pt) return null;
          return (
            <g key={n.id} opacity={linked.has(n.id) ? 1 : 0.45}>
              <circle
                cx={pt[0]}
                cy={pt[1]}
                r={18}
                fill={colorFor(n.source || n.id)}
                fillOpacity={0.85}
                stroke="currentColor"
                strokeWidth={1.2}
              />
              <text
                x={pt[0]}
                y={pt[1] + 32}
                textAnchor="middle"
                fill="currentColor"
                className="text-[11px] font-semibold"
              >
                {n.id}
              </text>
              <text
                x={pt[0]}
                y={pt[1] + 45}
                textAnchor="middle"
                fill="currentColor"
                opacity={0.65}
                className="text-[10px]"
              >
                {n.source || ""}
                {n.rows ? ` · ${fmtNum(n.rows)}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
