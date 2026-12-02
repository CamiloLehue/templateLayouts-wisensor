import { useNavigate } from "react-router";
import { ALERT_SEVERITY_META } from "@/features/live";
import { fmtEpoch, fmtNum } from "@/utils/format";
import type { BehaviorSummaryData } from "../types/panorama.types";

interface BehaviorSummaryPanelProps {
  behavior?: BehaviorSummaryData | null;
  hideSites?: boolean;
}

/** Shared summary panel for automatic behavior alert engine statistics (`/insights` & `/360`). */
export function BehaviorSummaryPanel({
  behavior,
  hideSites = false,
}: BehaviorSummaryPanelProps) {
  const navigate = useNavigate();
  if (!behavior) return null;

  const sev = behavior.by_severity ?? {};
  const rules = behavior.by_rule ?? [];
  const sites = behavior.by_site ?? [];
  const recent = behavior.recent ?? [];

  return (
    <section
      aria-label="Alertas por comportamiento"
      className="rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            Alertas por comportamiento
          </h2>
          <p className="text-xs text-secondary">
            {behavior.rules_active ?? 0} reglas activas
            {behavior.engine_since
              ? ` · historial desde ${fmtEpoch(behavior.engine_since)}`
              : " · motor de reglas aún sin activaciones"}
          </p>
        </div>
        <button
          type="button"
          className="text-xs font-medium text-sky-400 hover:underline"
          onClick={() => navigate("/live?tab=alertas")}
        >
          Gestionar reglas →
        </button>
      </div>

      {behavior.total === 0 ? (
        <p className="mt-3 text-xs text-secondary">
          Ninguna alerta por comportamiento disparada en este período. Configura o activa reglas en{" "}
          <button
            type="button"
            className="font-medium text-sky-400 hover:underline"
            onClick={() => navigate("/live?tab=alertas")}
          >
            En vivo → Alertas
          </button>
          .
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-6">
            <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
              <div className="text-[11px] text-secondary">Total período</div>
              <div className="text-lg font-bold text-primary">{fmtNum(behavior.total)}</div>
            </div>
            {(["critica", "alta", "media"] as const).map((key) => {
              const meta = ALERT_SEVERITY_META[key];
              return (
                <div
                  key={key}
                  className="rounded-lg border border-border/70 bg-background/50 p-2.5"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-secondary">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </div>
                  <div className="text-lg font-bold text-primary">
                    {fmtNum(sev[key] ?? 0)}
                  </div>
                </div>
              );
            })}
            <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
              <div className="text-[11px] text-secondary">Revisadas</div>
              <div className="text-lg font-bold text-primary">
                {behavior.review_rate !== null
                  ? `${Math.round(behavior.review_rate * 100)}%`
                  : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/50 p-2.5">
              <div className="text-[11px] text-secondary">Descartadas</div>
              <div className="text-lg font-bold text-primary">
                {behavior.discard_rate !== null
                  ? `${Math.round(behavior.discard_rate * 100)}%`
                  : "—"}
              </div>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${hideSites ? "md:grid-cols-2" : "md:grid-cols-3"}`}
          >
            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <div className="mb-2 text-xs font-semibold text-secondary">Reglas disparadas</div>
              <div className="flex flex-col gap-1.5">
                {rules.map((rule) => {
                  const meta =
                    ALERT_SEVERITY_META[
                      (rule.severity as keyof typeof ALERT_SEVERITY_META) ?? "media"
                    ] ?? ALERT_SEVERITY_META.media;
                  return (
                    <div
                      key={rule.rule_id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-primary">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="truncate">{rule.rule_name ?? rule.rule_id}</span>
                      </span>
                      <span className="font-mono font-semibold text-secondary">
                        {fmtNum(rule.n)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {!hideSites && (
              <div className="rounded-lg border border-border/70 bg-background/40 p-3">
                <div className="mb-2 text-xs font-semibold text-secondary">
                  Centros con alertas
                </div>
                <div className="flex flex-col gap-1.5">
                  {sites.map((site) => (
                    <button
                      key={site.site_id}
                      type="button"
                      className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs transition hover:bg-foreground"
                      onClick={() => navigate(`/360?site=${site.site_id}`)}
                    >
                      <span className="truncate text-primary">
                        {site.site_name ?? `Centro ${site.site_id}`}
                      </span>
                      <span className="font-mono font-semibold text-secondary">
                        {fmtNum(site.n)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-border/70 bg-background/40 p-3">
              <div className="mb-2 text-xs font-semibold text-secondary">Últimas alertas</div>
              <div className="flex flex-col gap-1.5">
                {recent.slice(0, 6).map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs transition hover:bg-foreground"
                    onClick={() =>
                      navigate(
                        evt.track_key
                          ? `/revision?track=${encodeURIComponent(evt.track_key)}`
                          : "/live?tab=alertas",
                      )
                    }
                  >
                    <span className="truncate text-primary">
                      {evt.rule_name ?? "Alerta"} · {evt.site_name ?? evt.site_id}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-secondary">
                      {fmtEpoch(evt.t)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
