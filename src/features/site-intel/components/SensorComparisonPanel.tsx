import { useState } from "react";
import { Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { useSensorComparison } from "../hooks/useSite360";
import type { Site360Comparison, Site360Peer } from "../types/siteIntel.types";

interface SensorComparisonPanelProps {
  siteId: number;
  period: string;
  since?: number;
  until?: number;
  peers?: Site360Peer[];
  initialComparison?: Site360Comparison;
}

/** Co-located radar matching matrix (automatic peers + manual compare trigger). */
export function SensorComparisonPanel({
  siteId,
  period,
  since,
  until,
  peers = [],
  initialComparison,
}: SensorComparisonPanelProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    peers.slice(0, 2).map((p) => p.id),
  );
  const compareMutation = useSensorComparison();
  const comparison = compareMutation.data ?? initialComparison;

  if (!peers.length && !comparison) return null;

  const togglePeer = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <section
      aria-label="Comparativa de sensores co-ubicados"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-primary">Sensores co-ubicados</h2>
          <p className="text-xs text-secondary">
            Coincidencia espacio-temporal entre radares instalados en el mismo artefacto naval o a menos de 3 km.
          </p>
        </div>

        {peers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {peers.map((peer) => {
              const checked = selectedIds.includes(peer.id);
              return (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => togglePeer(peer.id)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                    checked
                      ? "border-sky-500 bg-sky-500/15 text-primary"
                      : "border-border bg-background text-secondary"
                  }`}
                >
                  {peer.name} ({peer.models.join("/") || "—"})
                </button>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={compareMutation.isPending}
              disabled={!selectedIds.length}
              onClick={() =>
                compareMutation.mutate({
                  siteIds: [siteId, ...selectedIds],
                  period,
                  since,
                  until,
                })
              }
            >
              Recalcular comparativa
            </Button>
          </div>
        )}
      </div>

      {compareMutation.isError && (
        <p className="text-xs text-rose-400">
          {getErrorMessage(compareMutation.error)}
        </p>
      )}

      {comparison?.error ? (
        <p className="text-xs text-secondary">{comparison.error}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(comparison?.matches ?? []).map((match) => (
            <div
              key={`${match.a}-${match.b}`}
              className="rounded-lg border border-border/70 bg-background/50 p-3 text-xs"
            >
              <div className="font-semibold text-primary">
                {match.a_name} ↔ {match.b_name}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2 text-secondary">
                <div>
                  {match.a_name} cubre:{" "}
                  <strong className="text-primary">
                    {match.pct_b_in_a !== null
                      ? `${Math.round(match.pct_b_in_a * 100)}%`
                      : "—"}
                  </strong>
                </div>
                <div>
                  {match.b_name} cubre:{" "}
                  <strong className="text-primary">
                    {match.pct_a_in_b !== null
                      ? `${Math.round(match.pct_a_in_b * 100)}%`
                      : "—"}
                  </strong>
                </div>
                <div>
                  Acuerdo de clase:{" "}
                  <strong className="text-cyan-300">
                    {match.class_agreement_known !== null
                      ? `${Math.round(match.class_agreement_known * 100)}% (${match.pairs_known} pares)`
                      : "—"}
                  </strong>
                </div>
                <div>
                  Offset medio:{" "}
                  <strong className="text-primary">
                    {match.mean_offset_m !== null ? `${fmtNum(match.mean_offset_m, 1)} m` : "—"}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
