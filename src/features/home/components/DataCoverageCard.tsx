import { IconCheck, IconRefresh } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { useCoverageActions, useRepoCoverage } from "../hooks/useHome";
import type { CoverageCollectionRow, CoverageDayStatus, CoverageResponse } from "../types/home.types";

const DAY_COLORS: Record<CoverageDayStatus, { color: string; label: string }> = {
  completo: { color: "#10b981", label: "completo" },
  parcial: { color: "#f59e0b", label: "parcial" },
  faltante: { color: "#ef4444", label: "falta en la réplica" },
  sin_verificar: { color: "#64748b", label: "sin verificar" },
  fuera_retencion: { color: "#334155", label: "fuera de retención" },
};

function fmtDayShort(epoch?: number | null): string {
  if (!epoch) return "—";
  return new Date(epoch * 1000).toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
  });
}

function fmtPctRatio(ratio?: number | null): string {
  if (ratio == null) return "—";
  return `${fmtNum(ratio * 100, ratio >= 0.995 ? 0 : 1)}%`;
}

function computeVerdict(cov: CoverageResponse): { ok: boolean; text: string } {
  const det = cov.collections.find((c) => c.key === "detalle");
  const rest = cov.collections.filter(
    (c) => c.key !== "detalle" && c.source_rows != null,
  );
  const restOk = rest.every((c) => (c.ratio ?? 0) >= 0.995);
  const missing =
    (det?.missing_days?.length ?? 0) + (det?.outside_retention?.length ?? 0);

  if ((det?.ratio ?? 0) >= 0.995 && restOk && missing === 0) {
    return {
      ok: true,
      text: "Sí. La réplica tiene todo lo disponible en MongoDB para el rango activo.",
    };
  }

  const parts: string[] = [];
  if (det && (det.ratio ?? 0) < 0.995) {
    parts.push(
      `el detalle punto a punto cubre ${fmtPctRatio(det.ratio)} (${missing} día${missing === 1 ? "" : "s"} incompleto${missing === 1 ? "" : "s"})`,
    );
  }
  for (const col of rest) {
    if ((col.ratio ?? 0) < 0.995) {
      parts.push(`${col.label.toLowerCase()} ${fmtPctRatio(col.ratio)}`);
    }
  }
  const old = det?.outside_retention?.length ?? 0;
  const note =
    old > 0 && cov.retention_days
      ? ` ${old} día(s) son anteriores a la retención (${cov.retention_days} d).`
      : "";

  return {
    ok: false,
    text: parts.length
      ? `Parcial: ${parts.join("; ")}.${note}`
      : "Pendiente de verificación contra la fuente.",
  };
}

/** Props for `DataCoverageCard`. */
export interface DataCoverageCardProps {
  admin?: boolean;
  compact?: boolean;
}

/**
 * Compact source-vs-replica coverage monitor backed by `/repo/coverage`,
 * gracefully reporting unconfigured MongoDB environments until Fase 7 (`sources`).
 */
export function DataCoverageCard({
  admin = false,
  compact = true,
}: DataCoverageCardProps) {
  const coverageQuery = useRepoCoverage();
  const { audit, complete, cancel } = useCoverageActions();

  if (coverageQuery.isError) {
    return (
      <section
        aria-label="Datos replicados y cobertura"
        className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
      >
        <h3 className="text-sm font-semibold text-primary">Datos replicados</h3>
        <Alert variant="warning" className="mt-2">
          {getErrorMessage(
            coverageQuery.error,
            "Cobertura con la fuente no disponible todavía.",
          )}
        </Alert>
      </section>
    );
  }

  const cov = coverageQuery.data;
  if (!cov) {
    return (
      <section
        aria-label="Datos replicados y cobertura"
        className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
      >
        <h3 className="text-sm font-semibold text-primary">Datos replicados</h3>
        <p className="mt-2 text-xs text-secondary">
          Comparando la réplica con la fuente…
        </p>
      </section>
    );
  }

  const verdict = computeVerdict(cov);
  const imp = cov.import;
  const det = cov.collections.find((c) => c.key === "detalle");
  const hasMissing =
    (det?.missing_days?.length ?? 0) > 0 ||
    (det?.outside_retention?.length ?? 0) > 0;
  const busy = audit.isPending || complete.isPending || cancel.isPending;

  const handleAudit = async () => {
    try {
      await audit.mutateAsync();
    } catch {
      // Handled by hook toast
    }
  };

  const handleComplete = async () => {
    try {
      await complete.mutateAsync();
    } catch {
      // Handled by hook toast
    }
  };

  const handleCancel = async () => {
    try {
      await cancel.mutateAsync();
    } catch {
      // Handled by hook toast
    }
  };

  return (
    <section
      aria-label="Datos replicados y cobertura"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-primary">
            ¿Están todos los datos de la fuente?
          </h3>
          <p
            className={`mt-1 flex items-center gap-1.5 text-xs ${
              verdict.ok ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            {verdict.ok && <IconCheck size={14} />}
            <span>{verdict.text}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {admin && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || Boolean(cov.audit?.running) || Boolean(cov.source_error)}
              title={cov.source_error || undefined}
              onClick={() => void handleAudit()}
              leftIcon={<IconRefresh size={13} />}
            >
              {cov.audit?.running
                ? `Verificando ${cov.audit.progress?.day ?? ""}…`
                : "Verificar con la fuente"}
            </Button>
          )}
          {admin && !verdict.ok && !imp?.running && hasMissing && (
            <Button
              size="sm"
              variant="solid"
              disabled={busy}
              onClick={() => void handleComplete()}
            >
              Completar historia
            </Button>
          )}
        </div>
      </div>

      {(cov.source_error || cov.audit?.error || imp?.error) && (
        <Alert variant="warning">
          {cov.source_error || cov.audit?.error || imp?.error}
        </Alert>
      )}

      {imp?.running && (
        <div className="rounded-lg border border-border bg-background/60 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-primary">
              <strong>Importando:</strong> {imp.label || "período histórico"} ·{" "}
              {fmtDate(imp.since)} → {fmtDate(imp.progress?.until ?? imp.since)}
            </span>
            {admin && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void handleCancel()}
              >
                Cancelar
              </Button>
            )}
          </div>
          <p className="mt-1 font-mono text-[11px] text-secondary">
            bloque {imp.progress?.chunk ?? 0}/{imp.progress?.chunks ?? "…"} ·{" "}
            {fmtNum(imp.read ?? 0)} leídos · {fmtNum(imp.inserted ?? 0)} nuevos
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {cov.collections.map((col: CoverageCollectionRow) => (
          <div
            key={col.key}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/50 px-3 py-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <strong className="font-medium text-primary">{col.label}</strong>
              <span className="rounded border border-border/60 bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary">
                {col.table}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, (col.ratio ?? 0) * 100)}%`,
                    backgroundColor:
                      (col.ratio ?? 0) >= 0.995 ? "#10b981" : "#f59e0b",
                  }}
                />
              </div>
              <span className="font-mono text-primary">
                {fmtPctRatio(col.ratio)}
              </span>
              <span className="font-mono text-[11px] text-secondary">
                {fmtNum(col.local_rows)} /{" "}
                {col.source_rows == null ? "—" : fmtNum(col.source_rows)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {cov.days && cov.days.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-secondary">
            Detalle punto a punto por día (fuente vs réplica)
          </span>
          <div className="flex gap-0.5 overflow-hidden rounded">
            {cov.days.map((day) => {
              const st = DAY_COLORS[day.status] ?? DAY_COLORS.sin_verificar;
              return (
                <span
                  key={day.day}
                  title={`${day.day}: ${st.label} (${fmtNum(day.local)} locales)`}
                  className="h-2.5 flex-1"
                  style={{ backgroundColor: st.color }}
                />
              );
            })}
          </div>
          {!compact && (
            <div className="flex justify-between text-[10px] text-secondary">
              <span>{fmtDayShort(Date.parse(`${cov.days[0].day}T12:00:00Z`) / 1000)}</span>
              <span>hoy</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
