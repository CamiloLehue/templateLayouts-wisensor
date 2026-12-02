import { IconBell, IconCheck } from "@tabler/icons-react";
import { Button } from "@/components/ui";
import { fmtNum } from "@/utils/format";
import { useAckAllAlerts } from "../hooks/useLive";
import { beepAlert } from "../libs/liveHelpers";
import type { AlertEngineState, AlertEvent } from "../types/live.types";
import { AlertCard } from "./AlertCard";

/** Props for `AlertsTab`. */
export interface AlertsTabProps {
  events: AlertEvent[];
  newCount: number;
  engine?: AlertEngineState;
  filter: "nueva" | "todas";
  onFilterChange: (next: "nueva" | "todas") => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  onLocate: (event: AlertEvent) => void;
  canMutate: boolean;
}

/**
 * Behavioral alerts feed sidebar tab supporting `Sin revisar` / `Últimas 6 h` filters,
 * sound alerts toggle, batch acknowledgement, and per-event locate/review actions.
 */
export function AlertsTab({
  events,
  newCount,
  engine,
  filter,
  onFilterChange,
  soundEnabled,
  onToggleSound,
  onLocate,
  canMutate,
}: AlertsTabProps) {
  const ackAllMutation = useAckAllAlerts();

  const handleAckAll = async () => {
    if (!canMutate || newCount === 0 || ackAllMutation.isPending) {
      return;
    }
    try {
      await ackAllMutation.mutateAsync({ status: "reconocida" });
    } catch {
      // Handled by useAckAllAlerts onError toast
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-3 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filtro de alertas"
          className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs"
        >
          <button
            type="button"
            aria-pressed={filter === "nueva"}
            onClick={() => onFilterChange("nueva")}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              filter === "nueva"
                ? "bg-contrast text-contrast-100"
                : "text-secondary hover:text-primary"
            }`}
          >
            Sin revisar ({fmtNum(newCount)})
          </button>
          <button
            type="button"
            aria-pressed={filter === "todas"}
            onClick={() => onFilterChange("todas")}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              filter === "todas"
                ? "bg-contrast text-contrast-100"
                : "text-secondary hover:text-primary"
            }`}
          >
            Últimas 6 h
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-secondary select-none"
            title="Reproducir aviso sonoro al llegar alertas nuevas"
          >
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(event) => {
                const checked = event.target.checked;
                onToggleSound(checked);
                if (checked) {
                  beepAlert("media");
                }
              }}
              className="rounded border-border accent-brand-400"
            />
            <IconBell size={14} />
            <span>Sonido</span>
          </label>

          <Button
            size="sm"
            variant="outline"
            disabled={!canMutate || newCount === 0 || ackAllMutation.isPending}
            title={!canMutate ? "Solo lectura" : "Reconocer todas las alertas nuevas"}
            onClick={() => void handleAckAll()}
          >
            <IconCheck size={13} />
            Reconocer todas
          </Button>
        </div>
      </div>

      <div className="flex max-h-[540px] flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {events.map((ev) => (
          <AlertCard
            key={ev.id}
            event={ev}
            onLocate={onLocate}
            canMutate={canMutate}
          />
        ))}

        {events.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/40 px-4 py-8 text-center">
            <p className="text-sm font-medium text-primary">
              {filter === "nueva"
                ? "Sin alertas pendientes."
                : "Sin alertas en las últimas 6 horas."}
            </p>
            <p className="mt-1 text-xs text-secondary">
              {fmtNum(engine?.rules_active ?? 0)} reglas activas evaluando cada{" "}
              {engine?.tick_s ?? 15} s.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
