import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import {
  IconActivity,
  IconAlertTriangle,
  IconApi,
  IconBrain,
  IconBroadcast,
  IconChartDots3,
  IconCheck,
  IconHistory,
  IconScale,
  IconShip,
  IconUser,
} from "@tabler/icons-react";
import { Alert, BentoTile, Button } from "@/components/ui";
import {
  AnalyzerSessionBridge,
  useAuthSession,
  usePermissions,
} from "@/features/auth";
import { ALERT_SEVERITY_META } from "@/features/live";
import { ServicesDotBar } from "@/features/services-status";
import { RepoStatusPill } from "@/features/sources/components/RepoStatusPill";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { DataCoverageCard } from "../components/DataCoverageCard";
import { HomeActivityChart } from "../components/HomeActivityChart";
import { useHomeOverview, useMlModelsHealth } from "../hooks/useHome";

interface QuickAction {
  title: string;
  text: string;
  to: string;
  icon: ReactNode;
}

const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    title: "Ver radares en vivo",
    text: "Mapa 3D con los tracks moviéndose en tiempo real y las zonas de cada centro.",
    to: "/live",
    icon: <IconBroadcast size={18} />,
  },
  {
    title: "Revisar alertas",
    text: "Alertas por comportamiento: reconocer, descartar o ubicar en el mapa.",
    to: "/live?tab=alertas",
    icon: <IconAlertTriangle size={18} />,
  },
  {
    title: "Analizar un centro",
    text: "Todo sobre un centro: actividad, horarios, zonas, comportamiento y video.",
    to: "/360",
    icon: <IconChartDots3 size={18} />,
  },
  {
    title: "Panorama general",
    text: "Tendencias, comparación entre centros y anomalías del período.",
    to: "/panorama",
    icon: <IconActivity size={18} />,
  },
  {
    title: "¿Persona, barco o boya?",
    text: "Verifica si lo que el radar llamó persona, embarcación o boya se comporta como tal.",
    to: "/verificacion-categorias",
    icon: <IconScale size={18} />,
  },
  {
    title: "Salida de tracks API",
    text: "Flujo visual de entrada JSON, verificación Analyzer y formato de salida anti-robo.",
    to: "/salida-tracks",
    icon: <IconApi size={18} />,
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "Buenas noches";
  if (hour < 13) return "Buenos días";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function fmtCalendarDay(epoch?: number | null): string {
  if (!epoch) return "—";
  return new Date(epoch * 1000).toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function DeltaLabel({
  current,
  previous,
}: {
  current: number;
  previous: number | null;
}) {
  if (!previous) return null;
  const ratio = ((current - previous) / previous) * 100;
  const up = ratio >= 0;
  return (
    <span className={up ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}>
      {up ? "▲" : "▼"} {fmtNum(Math.abs(ratio), 0)}% vs ayer a esta hora
    </span>
  );
}

/**
 * Operational landing page (`/`) presenting daily radar KPIs, hourly
 * persona/embarcación distribution, top active centers, history retention,
 * live alerts feed, quick links, and replica coverage.
 */
export function HomePage() {
  const navigate = useNavigate();
  const { betterUser, analyzerUser } = useAuthSession();
  const { isAdmin } = usePermissions();
  const overviewQuery = useHomeOverview();
  const modelsQuery = useMlModelsHealth(Boolean(analyzerUser));

  const d = overviewQuery.data;
  const displayUser = analyzerUser ?? betterUser;
  const rawName = (displayUser?.name || displayUser?.email || "").trim();
  const firstToken = rawName.split(/[\s@]/)[0] ?? "";
  const firstName = firstToken.endsWith(".")
    ? rawName.replace(/\.$/, "")
    : firstToken;
  const todayLabel = new Date().toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (overviewQuery.isError && !d) {
    return (
      <div className="p-4 lg:p-6">
        <AnalyzerSessionBridge />
        <Alert variant="error">
          {getErrorMessage(
            overviewQuery.error,
            "No se pudo cargar el resumen operativo de inicio.",
          )}
        </Alert>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="p-4 lg:p-6">
        <AnalyzerSessionBridge />
        <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary">
          Preparando tu resumen del día…
        </div>
      </div>
    );
  }

  const rep = d.replica;
  const repAgeSeconds = rep?.last_ok && d.now ? d.now - rep.last_ok : Infinity;
  const repOk = !rep?.error && repAgeSeconds < 300;
  const alertsNew = d.alerts?.new ?? 0;
  const cls = d.classes ?? {};
  const topMax = Math.max(1, ...(d.top_sites ?? []).map((s) => s.tracks));
  const recentAlerts = d.alerts_today?.recent ?? [];

  const modelsList = modelsQuery.data?.models ?? [];
  const activeModelId = modelsQuery.data?.active ?? null;
  const activeModel =
    modelsList.find((m) => m.id === activeModelId || Boolean(m.active)) ?? null;
  const modelReady = Boolean(activeModelId || activeModel);
  const accuracyPct =
    activeModel?.accuracy != null ? Math.round(activeModel.accuracy * 100) : null;

  interface GuidedStep {
    title: string;
    detail: string;
    cta: string;
    to: string;
    tone: "warn" | "ok" | "neutral";
  }

  const guidedSteps: GuidedStep[] = [
    ...(!repOk
      ? [
        {
          title: "Revisar sincronización con la fuente",
          detail:
            "La réplica presenta retraso o error. Verifica el estado en el Repositorio en vivo.",
          cta: "Revisar repositorio",
          to: "/repositorio",
          tone: "warn" as const,
        },
      ]
      : []),
    ...(alertsNew > 0
      ? [
        {
          title: `Validar ${fmtNum(alertsNew)} alertas pendientes`,
          detail:
            "Confirma si corresponden a personas o embarcaciones en zona protegida para mejorar el modelo.",
          cta: "Ir a Revisión",
          to: "/revision",
          tone: "warn" as const,
        },
      ]
      : []),
    ...(analyzerUser && !modelsQuery.isLoading && !modelReady
      ? [
        {
          title: "Activar clasificador para la API",
          detail:
            "No hay un modelo ML activo. Entrena o activa uno para que /api/v1/classify categorice tracks.",
          cta: "Activar o entrenar modelo",
          to: "/modelo-ml",
          tone: "warn" as const,
        },
      ]
      : isAdmin
        ? [
          {
            title: "Probar categorización vía API",
            detail:
              "Envía un JSON de tracks al sandbox /api/v1/classify y revisa la categoría devuelta.",
            cta: "Probar API /v1/classify",
            to: "/integraciones",
            tone: modelReady ? ("ok" as const) : ("neutral" as const),
          },
        ]
        : [
          {
            title: "Explorar salida de tracks API",
            detail:
              "Visualiza cómo entra, verifica y sale cada track clasificado en JSON (con simulación incluida).",
            cta: "Abrir Salidas API",
            to: "/salida-tracks",
            tone: modelReady ? ("ok" as const) : ("neutral" as const),
          },
        ]),
    {
      title: "Etiquetar y verificar categorías",
      detail:
        "Corrige tracks dudosos (persona, embarcación o boya) antes del próximo entrenamiento.",
      cta: "Abrir Verificación",
      to: "/verificacion-categorias",
      tone: "neutral",
    },
  ];

  return (
    <div className="flex flex-col gap-3 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      {/* Fila 1 Bento: 8 cols Hero Spotlight + 4 cols Últimas alertas */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <BentoTile
          variant="spotlight"
          aria-label="Resumen operativo del día"
          className="justify-between lg:col-span-8"
        >
          <div className="flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-200">
                {todayLabel}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {analyzerUser && !modelsQuery.isLoading && (
                  <button
                    type="button"
                    onClick={() => navigate("/modelo-ml")}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:border-accent ${modelReady
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      }`}
                  >
                    {modelReady ? <IconCheck size={14} /> : <IconBrain size={14} />}
                    <span>
                      {modelReady
                        ? `API lista · Modelo activo${accuracyPct !== null ? ` (${accuracyPct}%)` : ""}`
                        : "API sin modelo activo"}
                    </span>
                  </button>
                )}
                <ServicesDotBar />
                <RepoStatusPill />
              </div>
            </div>

            <div className="max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-5xl">
                {getGreeting()}
                {firstName ? `, ${firstName}` : ""}.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-secondary">
                {repOk ? (
                  <>
                    Todo está funcionando: los datos se copian desde la fuente cada
                    pocos segundos (retraso actual{" "}
                    <strong className="text-primary">
                      {fmtNum(rep?.lag_s ?? 0)} s
                    </strong>
                    ).{" "}
                  </>
                ) : (
                  <>
                    Atención: la réplica no se actualiza hace{" "}
                    {Number.isFinite(repAgeSeconds)
                      ? `${fmtNum(repAgeSeconds / 60)} min`
                      : "—"}
                    {rep?.error ? ` (${rep.error})` : ""}.{" "}
                  </>
                )}
                Hoy van{" "}
                <strong className="text-primary">{fmtNum(d.tracks)}</strong> tracks
                en <strong className="text-primary">{fmtNum(d.sites_active)}</strong>{" "}
                centros
                {alertsNew > 0 ? (
                  <>
                    , y hay{" "}
                    <strong className="text-rose-600 dark:text-rose-400">{fmtNum(alertsNew)}</strong>{" "}
                    alerta{alertsNew === 1 ? "" : "s"} esperando revisión.
                  </>
                ) : (
                  ", sin alertas pendientes."
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-10">
              <Button
                variant="solid"
                size="md"
                leftIcon={<IconBroadcast size={16} />}
                onClick={() => navigate("/live")}
              >
                Abrir en vivo
              </Button>
              {alertsNew > 0 && (
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<IconAlertTriangle size={16} />}
                  onClick={() => navigate("/live?tab=alertas")}
                >
                  Revisar {fmtNum(alertsNew)} alertas
                </Button>
              )}
            </div>
          </div>
        </BentoTile>

        <BentoTile
          aria-label="Últimas alertas de hoy"
          title="Últimas alertas de hoy"
          subtitle="Acceso directo a validación en vivo"
          headingLevel="h2"
          action={
            <button
              type="button"
              onClick={() => navigate("/live?tab=alertas")}
              className="text-xs font-medium text-brand-200 hover:underline"
            >
              ir a alertas →
            </button>
          }
          className="lg:col-span-4"
        >
          {recentAlerts.length > 0 ? (
            <div className="flex flex-col gap-2">
              {recentAlerts.map((ev) => {
                const sevColor =
                  ALERT_SEVERITY_META[ev.severity]?.color ?? "#64748b";
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => navigate("/live?tab=alertas")}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2.5 text-left text-xs transition hover:border-accent"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: sevColor }}
                      />
                      <span className="min-w-0">
                        <strong className="block truncate text-primary">
                          {ev.rule_name}
                        </strong>
                        <span className="block truncate text-[11px] text-secondary">
                          {ev.site_name || `Centro ${ev.site_id}`} ·{" "}
                          {ev.clase || "—"}
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-secondary">
                      {new Date(ev.t * 1000).toLocaleTimeString("es-CL", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/70 bg-background/40 p-6 text-center text-xs text-secondary">
              No hubo alertas hoy.
            </div>
          )}
        </BentoTile>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <BentoTile
          aria-label="Indicadores del día"
          title="Pulso operativo de hoy"
          subtitle="Clic en cada indicador para profundizar"
          headingLevel="h2"
          className="lg:col-span-5"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => navigate("/panorama")}
              className={`flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent ${d.history ? "" : "sm:col-span-2"
                }`}
            >
              <span className="flex items-center gap-1.5 text-xs text-sky-400">
                <IconActivity size={15} />
                <span className="font-medium text-secondary">
                  Tracks detectados hoy
                </span>
              </span>
              <span className="text-2xl font-bold text-primary">
                {fmtNum(d.tracks)}
              </span>
              <span className="text-[11px] text-secondary">
                <DeltaLabel current={d.tracks} previous={d.tracks_prev} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/verificacion-categorias")}
              className="flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent"
            >
              <span className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                <IconUser size={15} />
                <span className="font-medium text-secondary">Personas</span>
              </span>
              <span className="text-2xl font-bold text-rose-700 dark:text-rose-400">
                {fmtNum(cls.persona ?? 0)}
              </span>
              <span className="text-[11px] text-secondary">
                {fmtNum(d.tracks ? ((cls.persona ?? 0) / d.tracks) * 100 : 0, 1)}%
                de los tracks
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/panorama")}
              className="flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent"
            >
              <span className="flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400">
                <IconShip size={15} />
                <span className="font-medium text-secondary">Embarcaciones</span>
              </span>
              <span className="text-2xl font-bold text-cyan-700 dark:text-cyan-400">
                {fmtNum(cls.embarcacion ?? 0)}
              </span>
              <span className="text-[11px] text-secondary">
                {fmtNum(
                  d.tracks ? ((cls.embarcacion ?? 0) / d.tracks) * 100 : 0,
                  1,
                )}
                % de los tracks
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/live?tab=alertas")}
              className="flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent"
            >
              <span
                className={`flex items-center gap-1.5 text-xs ${alertsNew > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}
              >
                <IconAlertTriangle size={15} />
                <span className="font-medium text-secondary">
                  Alertas sin revisar
                </span>
              </span>
              <span className="text-2xl font-bold text-primary">
                {fmtNum(alertsNew)}
              </span>
              <span className="text-[11px] text-secondary">
                {fmtNum(d.alerts_today?.total ?? 0)} generadas hoy
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/live")}
              className="flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent"
            >
              <span className="flex items-center gap-1.5 text-xs text-violet-400">
                <IconBroadcast size={15} />
                <span className="font-medium text-secondary">Tracks vivos ahora</span>
              </span>
              <span className="text-2xl font-bold text-primary">
                {d.live ? fmtNum(d.live.tracks) : "—"}
              </span>
              <span className="text-[11px] text-secondary">
                {d.live
                  ? `${fmtNum(d.live.persona)} pers. · ${fmtNum(d.live.embarcacion)} emb.`
                  : "esperando el primer ciclo"}
              </span>
            </button>

            {d.history && (
              <button
                type="button"
                onClick={() => navigate("/360?period=vida")}
                className="flex flex-col items-start gap-1 rounded-xl border border-border/80 bg-background/60 p-3.5 text-left transition hover:border-accent"
              >
                <span className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <IconHistory size={15} />
                  <span className="font-medium text-secondary">
                    Historia guardada
                  </span>
                </span>
                <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                  {fmtNum(d.history.days, 0)} días
                </span>
                <span className="text-[11px] text-secondary">
                  {fmtNum(d.history.tracks)} tracks desde{" "}
                  {fmtCalendarDay(d.history.from)}
                </span>
              </button>
            )}
          </div>
        </BentoTile>

        <BentoTile
          aria-label="Actividad horaria de hoy"
          title="Actividad de hoy, hora a hora"
          subtitle="Distribución por categoría detectada"
          headingLevel="h2"
          badge={
            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-secondary">
              {fmtNum(d.tracks_last_hour)} tracks última h
            </span>
          }
          className="justify-between lg:col-span-7"
        >
          <HomeActivityChart buckets={d.by_hour} height={360} />
        </BentoTile>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <BentoTile
          variant="subtle"
          aria-label="Siguientes pasos recomendados"
          title="Siguientes pasos recomendados"
          subtitle="Flujo anti-robo: monitorear → validar → modelo → API"
          headingLevel="h2"
          badge={<IconApi size={16} className="text-brand-200" />}
          className={d.history ? "xl:col-span-4" : "xl:col-span-6"}
        >
          <div className="flex flex-1 flex-col gap-2">
            {guidedSteps.slice(0, 3).map((step) => (
              <div
                key={step.title}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-foreground p-3"
              >
                <div>
                  <p className="text-xs font-semibold text-primary">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-secondary">
                    {step.detail}
                  </p>
                </div>
                <div>
                  <Button
                    size="sm"
                    variant={step.tone === "warn" ? "solid" : "outline"}
                    onClick={() => navigate(step.to)}
                  >
                    {step.cta}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </BentoTile>

        <BentoTile
          aria-label="Centros con más movimiento"
          title="Centros con más movimiento"
          subtitle="Ranking diario por volumen de tracks"
          headingLevel="h2"
          action={
            <button
              type="button"
              onClick={() => navigate("/360")}
              className="text-xs font-medium text-brand-200 hover:underline"
            >
              ver todos →
            </button>
          }
          className={d.history ? "xl:col-span-4" : "xl:col-span-6"}
        >
          <div className="flex flex-col gap-2">
            {(d.top_sites ?? []).map((site) => (
              <button
                key={site.site_id}
                type="button"
                onClick={() => navigate(`/360?site=${site.site_id}`)}
                className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-background/60 p-3 text-left transition hover:border-accent"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-primary">
                    {site.name}
                  </span>
                  <span className="font-mono text-xs font-semibold text-primary">
                    {fmtNum(site.tracks)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full bg-cyan-400"
                    style={{ width: `${(site.tracks / topMax) * 100}%` }}
                  />
                </div>
                <span className="text-[11px] text-secondary">
                  {fmtNum(site.persona)} pers. · {fmtNum(site.embarcacion)} emb.
                </span>
              </button>
            ))}
            {(d.top_sites ?? []).length === 0 && (
              <p className="py-6 text-center text-xs text-secondary">
                Sin actividad registrada hoy.
              </p>
            )}
          </div>
        </BentoTile>

        {d.history && (
          <BentoTile
            aria-label="Todo lo guardado en este equipo"
            title="Todo lo guardado en este equipo"
            headingLevel="h2"
            badge={
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${repOk
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:text-red-300"
                  }`}
              >
                {repOk
                  ? `copiando · ${fmtNum(rep?.lag_s ?? 0)} s`
                  : "réplica detenida"}
              </span>
            }
            className="justify-between xl:col-span-4"
          >
            <div>
              <p className="text-xs text-secondary">
                Desde el{" "}
                <strong className="text-primary">
                  {fmtCalendarDay(d.history.from)}
                </strong>{" "}
                ({fmtNum(d.history.days, 0)} días). Se copia cada 30 s en
                segundo plano.
              </p>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { val: fmtNum(d.history.tracks), lbl: "tracks" },
                  { val: fmtNum(d.history.points ?? 0), lbl: "posiciones" },
                  {
                    val: fmtNum(d.history.correlaciones ?? 0),
                    lbl: "correlaciones",
                  },
                  { val: fmtNum(d.history.sites), lbl: "centros" },
                  {
                    val: fmtNum(d.history.persona),
                    lbl: "personas",
                    cls: "text-rose-700 dark:text-rose-400",
                  },
                  {
                    val: fmtNum(d.history.embarcacion),
                    lbl: "embarcaciones",
                    cls: "text-cyan-700 dark:text-cyan-400",
                  },
                ].map((stat) => (
                  <div
                    key={stat.lbl}
                    className="rounded-xl border border-border/60 bg-background/60 p-2.5"
                  >
                    <p
                      className={`font-mono text-sm font-bold text-primary ${stat.cls ?? ""}`}
                    >
                      {stat.val}
                    </p>
                    <p className="text-[10px] text-secondary">{stat.lbl}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-secondary">
                Se conservan {fmtNum(d.history.track_retention_days ?? 90)} días
                de tracks y alertas, y {fmtNum(d.history.retention_days ?? 30)}{" "}
                días de posiciones.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="solid"
                  onClick={() => navigate("/360?period=vida")}
                >
                  Ver vida completa de un centro
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate("/sitios")}
                >
                  Ver centros y proveniencia
                </Button>
              </div>
            </div>
          </BentoTile>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <BentoTile
          aria-label="Accesos rápidos"
          title="¿Qué quieres hacer?"
          subtitle="Atajos operativos del sistema"
          headingLevel="h2"
          className="xl:col-span-5"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.title}
                type="button"
                onClick={() => navigate(action.to)}
                className="flex items-start gap-3 rounded-xl border border-border/80 bg-background/60 p-3 text-left transition hover:border-accent"
              >
                <span className="shrink-0 rounded-lg border border-border bg-foreground p-2 text-brand-200">
                  {action.icon}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <strong className="text-xs font-semibold text-primary">
                    {action.title}
                  </strong>
                  <span className="text-xs leading-snug text-secondary">
                    {action.text}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </BentoTile>

        <div className="min-w-0 xl:col-span-7">
          <DataCoverageCard compact admin={isAdmin} />
        </div>
      </div>
    </div>
  );
}

export default HomePage;
