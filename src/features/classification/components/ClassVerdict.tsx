import { fmtNum } from "@/utils/format";
import {
  GROUP_COLORS,
  classBandColor,
  classColor,
  classLabel,
  classLowerLabel,
  classPlural,
  fmtFeatureValue,
  fmtRatioPct,
} from "../libs/classCheckConstants";
import type {
  FeatureStat,
  TrackAssessmentResponse,
  TrackVerdictStatus,
  TrackVerdictSuccess,
} from "../types/classification.types";

/** Props for `ClassVerdict`. */
export interface ClassVerdictProps {
  assessment: TrackAssessmentResponse;
  compact?: boolean;
}

interface VerdictDisplayMeta {
  label: string;
  color: string;
  describe: (v: TrackVerdictSuccess, classes: string[]) => string;
}

const VERDICT_STATUS_META: Record<TrackVerdictStatus, VerdictDisplayMeta> = {
  consistente: {
    label: "CONSISTENTE",
    color: "#34d399",
    describe: (v) =>
      `Se comporta como ${classLowerLabel(v.behaves_like)}, tal como lo clasificó la fuente.`,
  },
  inconsistente: {
    label: "INCONSISTENTE",
    color: "#f87171",
    describe: (v) =>
      `La fuente dice ${classLowerLabel(v.claimed)}, pero su comportamiento corresponde a ${classLowerLabel(v.behaves_like)}.`,
  },
  ambiguo: {
    label: "AMBIGUO",
    color: "#94a3b8",
    describe: (_v, classes) =>
      `Su comportamiento queda entre los perfiles de ${classes.map(classLowerLabel).join(", ")}; no hay evidencia suficiente para confirmar ni contradecir la clase.`,
  },
  fuera: {
    label: "OTRA CLASE",
    color: "#60a5fa",
    describe: (v, classes) =>
      `La fuente no lo clasificó como ${classes.map(classLowerLabel).join(" ni ")}; entre esas clases, se parece más a ${v.behaves_like === "ambiguo" ? "ninguna en particular" : classLowerLabel(v.behaves_like)}.`,
  },
};

const MAX_ABS_LLR = 1.5;

function formatStatRange(stat: FeatureStat | undefined, unit: string): string {
  if (!stat || stat.q25 === null || stat.q25 === undefined) {
    return "—";
  }
  return `${fmtFeatureValue(stat.q25)}–${fmtFeatureValue(stat.q75, unit)}`;
}

function ClassGauge({
  probs,
  threshold,
  classes,
}: {
  probs: Record<string, number>;
  threshold: number;
  classes: string[];
}) {
  if (classes.length === 2) {
    const [a, b] = classes;
    const pA = probs[a] ?? 0;
    const pB = probs[b] ?? 0;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-3">
          <span
            className="w-24 shrink-0 text-xs font-semibold"
            style={{ color: classColor(b) }}
          >
            {classLabel(b)} {fmtNum(pB * 100, 0)}%
          </span>
          <div className="relative flex h-3 flex-1 overflow-visible rounded-full border border-border bg-background">
            <div
              className="h-full rounded-l-full"
              style={{
                width: "30%",
                backgroundColor: classBandColor(b),
              }}
            />
            <div
              className="h-full bg-slate-400/15"
              style={{ width: "40%" }}
            />
            <div
              className="h-full rounded-r-full"
              style={{
                width: "30%",
                backgroundColor: classBandColor(a),
              }}
            />
            <span
              aria-hidden="true"
              className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow ring-1 ring-slate-900/60"
              style={{ left: `${Math.min(100, Math.max(0, pA * 100))}%` }}
            />
          </div>
          <span
            className="w-24 shrink-0 text-right text-xs font-semibold"
            style={{ color: classColor(a) }}
          >
            {classLabel(a)} {fmtNum(pA * 100, 0)}%
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-secondary">
          <span>se comporta como {classLowerLabel(b)}</span>
          <span>ambiguo</span>
          <span>se comporta como {classLowerLabel(a)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex h-5 w-full overflow-hidden rounded-md border border-border bg-background">
        {classes.map((c) => {
          const share = probs[c] ?? 0;
          return (
            <div
              key={c}
              title={`${classLabel(c)} ${fmtNum(share * 100, 1)}%`}
              className="flex items-center justify-center overflow-hidden text-[10px] font-semibold text-slate-950"
              style={{
                width: `${Math.max(0, share * 100)}%`,
                backgroundColor: classColor(c),
              }}
            >
              {share >= 0.12 && (
                <span className="truncate px-1">
                  {classLabel(c)} {fmtNum(share * 100, 0)}%
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-secondary">
        <span>
          {classes
            .map((c) => `${classLabel(c)} ${fmtNum((probs[c] ?? 0) * 100, 0)}%`)
            .join(" · ")}
        </span>
        <span>se confirma una clase con ≥ {fmtNum(threshold * 100, 0)}%</span>
      </div>
    </div>
  );
}

/**
 * Displays behavioral consistency verdict, probability gauge, LLR variable
 * contributions, spatial recurrence context, and holdout validation footer.
 */
export function ClassVerdict({ assessment, compact = false }: ClassVerdictProps) {
  const verdict = assessment.verdict;
  if (!verdict) {
    return null;
  }

  if (!verdict.ok) {
    return (
      <div className="rounded-lg border border-border bg-background/60 p-4 text-xs text-secondary">
        {verdict.reason}
      </div>
    );
  }

  const classes =
    assessment.classes && assessment.classes.length > 0
      ? assessment.classes
      : ["persona", "boya"];
  const probs: Record<string, number> = verdict.p ?? {
    persona: verdict.p_persona ?? 0,
    boya: verdict.p_boya ?? 0,
  };
  const threshold = verdict.threshold ?? 0.7;
  const [left, right] = verdict.axis ?? [classes[1] ?? "boya", classes[0] ?? "persona"];
  const statusMeta =
    VERDICT_STATUS_META[verdict.status] ?? VERDICT_STATUS_META.ambiguo;
  const recurrence = assessment.recurrence;
  const visibleContributions = verdict.contributions.slice(0, compact ? 7 : 13);
  const gridCols = `minmax(120px, 1.5fr) 76px minmax(64px, 1fr) ${classes.map(() => "96px").join(" ")}`;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold tracking-wide text-slate-950"
          style={{ backgroundColor: statusMeta.color }}
        >
          {statusMeta.label}
        </span>
        <span className="text-xs text-secondary">
          fuente:{" "}
          <strong
            style={{
              color: assessment.clase_fuente
                ? classColor(assessment.clase_fuente)
                : undefined,
            }}
          >
            {assessment.clase_fuente || "—"}
          </strong>{" "}
          · radar {assessment.model} · {fmtNum(assessment.points)} posiciones
        </span>
      </div>

      <p className="text-sm text-primary">{statusMeta.describe(verdict, classes)}</p>

      {verdict.detail_disagrees && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
          La cabecera del track dice «{assessment.clase_fuente}», pero punto a
          punto predomina «{assessment.clase_detalle}».
        </div>
      )}

      <ClassGauge probs={probs} threshold={threshold} classes={classes} />

      <div className="space-y-1.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-secondary">
          Qué variables inclinan la balanza
        </h4>
        <div className="overflow-x-auto">
          <div className="min-w-[460px] space-y-1">
            <div
              className="grid items-center gap-2 border-b border-border pb-1 text-[11px] font-medium text-secondary"
              style={{ gridTemplateColumns: gridCols }}
            >
              <span>Variable</span>
              <span>Este track</span>
              <span className="text-center">
                ← {classLowerLabel(left)} · {classLowerLabel(right)} →
              </span>
              {classes.map((c) => (
                <span key={c}>Típico {classLowerLabel(c)}</span>
              ))}
            </div>

            {visibleContributions.map((contrib) => {
              const leftPct =
                contrib.llr < 0
                  ? Math.min(1, Math.abs(contrib.llr) / MAX_ABS_LLR) * 100
                  : 0;
              const rightPct =
                contrib.llr > 0
                  ? Math.min(1, contrib.llr / MAX_ABS_LLR) * 100
                  : 0;

              return (
                <div
                  key={contrib.key}
                  className="grid items-center gap-2 border-b border-border/40 py-1 text-xs"
                  style={{ gridTemplateColumns: gridCols }}
                >
                  <span
                    className="flex items-center gap-1.5 truncate text-primary"
                    title={contrib.group}
                  >
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-xs"
                      style={{
                        backgroundColor:
                          GROUP_COLORS[contrib.group] ?? "#94a3b8",
                      }}
                    />
                    <span className="truncate">{contrib.label}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-primary">
                    {fmtFeatureValue(contrib.value, contrib.unit)}
                  </span>
                  <div className="grid grid-cols-2 items-center gap-0.5 rounded bg-background px-1 py-1">
                    <div className="flex justify-end">
                      {leftPct > 0 && (
                        <span
                          className="block h-2 rounded-l-xs"
                          style={{
                            width: `${leftPct}%`,
                            backgroundColor: classColor(left),
                          }}
                        />
                      )}
                    </div>
                    <div className="flex justify-start">
                      {rightPct > 0 && (
                        <span
                          className="block h-2 rounded-r-xs"
                          style={{
                            width: `${rightPct}%`,
                            backgroundColor: classColor(right),
                          }}
                        />
                      )}
                    </div>
                  </div>
                  {classes.map((clsKey) => {
                    const stat = contrib[clsKey] as FeatureStat | undefined;
                    return (
                      <span
                        key={clsKey}
                        className="font-mono text-[11px]"
                        style={{ color: classColor(clsKey) }}
                      >
                        {formatStatRange(stat, contrib.unit)}
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {recurrence && recurrence.tracks > 0 && (
        <div className="space-y-1.5 rounded-md border border-border/60 bg-foreground/40 p-3 text-xs">
          <div className="text-primary">
            <strong>Contexto del lugar</strong> · en ±{recurrence.radius_m} m
            durante los {recurrence.days} días previos pasaron{" "}
            <strong>{fmtNum(recurrence.tracks)}</strong> tracks:
          </div>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-background">
            {recurrence.by_class.map((item) => (
              <div
                key={item.clase}
                title={`${item.clase} ${fmtNum(item.share * 100, 0)}%`}
                style={{
                  width: `${item.share * 100}%`,
                  backgroundColor: classColor(item.clase),
                }}
              />
            ))}
          </div>
          <p className="text-[11px] text-secondary">
            {recurrence.by_class
              .slice(0, 4)
              .map((item) => `${item.clase} ${fmtNum(item.share * 100, 0)}%`)
              .join(" · ")}
            . Un punto con muchos tracks repetidos sugiere un objeto fijo o un
            pasillo habitual.
          </p>
        </div>
      )}

      <p className="text-[11px] text-secondary">
        Perfil del radar {assessment.model}:{" "}
        {classes
          .map((c) => `${fmtNum(verdict.counts[c])} ${classPlural(c)}`)
          .join(", ")}{" "}
        de los últimos {assessment.days} días. Validado sobre tracks no usados
        para construirlo: {verdict.validation.kind || "AUC"}{" "}
        {fmtNum(verdict.validation.auc, 3)} · acierto{" "}
        {fmtRatioPct(verdict.validation.accuracy, 1)}. No usa las confianzas
        del radar: solo movimiento y señal.
      </p>
    </div>
  );
}
