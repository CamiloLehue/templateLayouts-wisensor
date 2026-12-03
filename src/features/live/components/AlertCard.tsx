import { memo } from "react";
import {
  IconCheck,
  IconCrosshair,
  IconEye,
  IconX,
} from "@tabler/icons-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui";
import { fmtDate } from "@/utils/format";
import { useAckAlertEvent } from "../hooks/useLive";
import {
  ALERT_SEVERITY_META,
  formatDetailChips,
} from "../libs/liveHelpers";
import type { AlertEvent, AlertStatus } from "../types/live.types";
import { LiveRelativeAgo } from "./LiveClockText";

/** Props for `AlertCard`. */
export interface AlertCardProps {
  event: AlertEvent;
  onLocate?: (event: AlertEvent) => void;
  compact?: boolean;
  canMutate?: boolean;
}

/**
 * Behavioral alert card displaying severity, triggered telemetry metrics,
 * map locate trigger, deep-link into `/revision?track=...`, and acknowledge actions.
 */
export const AlertCard = memo(function AlertCard({
  event,
  onLocate,
  compact = false,
  canMutate = true,
}: AlertCardProps) {
  const navigate = useNavigate();
  const ackMutation = useAckAlertEvent();

  const sev = ALERT_SEVERITY_META[event.severity] ?? ALERT_SEVERITY_META.media;
  const chips = compact ? [] : formatDetailChips(event.details);
  const isNew = event.status === "nueva";

  const handleAck = async (status: AlertStatus) => {
    if (!canMutate || ackMutation.isPending) {
      return;
    }
    try {
      await ackMutation.mutateAsync({ eventId: event.id, status });
    } catch {
      // Handled by useAckAlertEvent onError toast
    }
  };

  return (
    <article
      className="flex flex-col gap-2 rounded-lg border border-border bg-foreground p-3 shadow-xs transition-colors"
      style={{ borderLeftWidth: "3px", borderLeftColor: sev.color }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${sev.badgeClass}`}
          >
            {sev.label}
          </span>
          <span className="truncate text-xs font-semibold text-primary">
            {event.rule_name}
          </span>
        </div>
        <span
          className="shrink-0 font-mono text-[11px] text-secondary"
          title={fmtDate(event.t)}
        >
          <LiveRelativeAgo epoch={event.t} prefix="hace " intervalMs={15_000} />
        </span>
      </div>

      <div className="truncate text-xs text-secondary">
        <strong className="font-medium text-primary">{event.site_name}</strong>
        {" · "}
        {event.clase || "—"}
        {event.zone ? ` · ${event.zone}` : ""}
        {" · "}
        <code className="rounded bg-background/70 px-1 py-0.5 text-[11px]">
          {event.track_key}
        </code>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded border border-border bg-background/60 px-2 py-0.5 text-[11px] text-secondary"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {onLocate && event.lat != null && event.lon != null && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onLocate(event)}
            title="Centrar mapa en esta alerta"
          >
            <IconCrosshair size={13} />
            Ver ubicación
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            navigate(`/revision?track=${encodeURIComponent(event.track_key)}`)
          }
        >
          <IconEye size={13} />
          Revisar
        </Button>

        {isNew ? (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={!canMutate || ackMutation.isPending}
              title={!canMutate ? "Solo lectura" : "Marcar alerta como reconocida"}
              onClick={() => void handleAck("reconocida")}
            >
              <IconCheck size={13} />
              Reconocer
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!canMutate || ackMutation.isPending}
              title={!canMutate ? "Solo lectura" : "Descartar alerta"}
              onClick={() => void handleAck("descartada")}
            >
              <IconX size={13} />
              Descartar
            </Button>
          </>
        ) : (
          <span className="ml-auto text-[11px] text-secondary">
            {event.status}
            {event.ack_by ? ` · ${event.ack_by}` : ""}
          </span>
        )}
      </div>
    </article>
  );
});
