import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Alert, Button, HelpHint, WorkflowContextBar } from "@/components/ui";
import { AnalyzerSessionBridge } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import {
  AgeCurvesGrid,
  ConsistencyMatrix,
  FeatureDensityGrid,
  FeaturePowerChart,
  ScoreHistogramChart,
} from "../components/ClassCheckCharts";
import { ClassVerdict } from "../components/ClassVerdict";
import { ClassificationKpiCard } from "../components/ClassificationKpiCard";
import { PairPicker } from "../components/PairPicker";
import { TrackSignals } from "../components/TrackSignals";
import {
  useClassCheckModels,
  useClassCheckOverview,
  useTrackAssessment,
} from "../hooks/useClassCheck";
import {
  CLASSCHECK_WINDOWS,
  CLASS_PAIRS,
  CLASS_PLURAL,
  SUSPECT_TEXT,
  capitalize,
  classColor,
  classLabel,
  classLowerLabel,
  classPlural,
  classesOf,
  fmtRatioPct,
} from "../libs/classCheckConstants";
import { classCheckService } from "../services/classCheck.service";
import type {
  ClassCheckWindowDays,
  ClassPairKey,
  SuspectTrackItem,
} from "../types/classification.types";

const MODEL_STORAGE_KEY = "wa.cc.model";
const PAIR_STORAGE_KEY = "wa.cc.pair";

function isValidPair(value: string | null): value is ClassPairKey {
  return Boolean(value && CLASS_PAIRS.some(([key]) => key === value));
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage write errors
  }
}

function TrackInspector({
  trackKey,
  days,
  pair,
  onClose,
}: {
  trackKey: string;
  days: number;
  pair: ClassPairKey;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLElement | null>(null);
  const assessmentQuery = useTrackAssessment(trackKey, days, pair);
  const shown =
    assessmentQuery.data &&
    assessmentQuery.data.track_key === trackKey &&
    assessmentQuery.data.pair === pair
      ? assessmentQuery.data
      : null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (typeof containerRef.current?.scrollIntoView === "function") {
        containerRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 50);
    return () => window.clearTimeout(timer);
  }, [trackKey, days, pair]);

  return (
    <section
      ref={containerRef}
      aria-label={`Inspección del track ${trackKey}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-primary">
          Inspección del track{" "}
          <code className="rounded bg-background px-1.5 py-0.5 font-mono text-xs">
            {trackKey}
          </code>
        </h3>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {shown && (
            <span className="font-mono text-xs text-secondary">
              {fmtNum(shown.ms, 0)} ms{shown.cached ? " · caché" : ""}
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              navigate(`/revision?track=${encodeURIComponent(trackKey)}`)
            }
          >
            ◉ Abrir en Revisión
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Cerrar inspección"
            onClick={onClose}
          >
            ✕
          </Button>
        </div>
      </div>

      {assessmentQuery.isError && (
        <Alert variant="error">
          {getErrorMessage(
            assessmentQuery.error,
            "No se pudo cargar la inspección del track.",
          )}
        </Alert>
      )}

      {!shown && !assessmentQuery.isError && (
        <div className="rounded-lg border border-border bg-background/40 p-6 text-center text-xs text-secondary">
          Comparando con los perfiles del radar…
        </div>
      )}

      {shown && (
        <div
          className={`grid grid-cols-1 gap-4 xl:grid-cols-2 transition-opacity ${
            assessmentQuery.isFetching ? "opacity-60" : ""
          }`}
        >
          <ClassVerdict assessment={shown} />
          <TrackSignals assessment={shown} />
        </div>
      )}
    </section>
  );
}

function SuspectListCard({
  title,
  subtitle,
  rows,
  color,
  picked,
  onPick,
  days,
  pair,
}: {
  title: string | null;
  subtitle: string;
  rows: SuspectTrackItem[];
  color: string;
  picked: string | null;
  onPick: (trackKey: string) => void;
  days: number;
  pair: ClassPairKey;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-foreground p-4 shadow-xs">
      {title && (
        <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">
          <span
            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          {title}
        </h3>
      )}
      <p className="text-xs text-secondary">{subtitle}</p>

      <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
        {rows.map((row) => {
          const isSelected = picked === row.track_key;
          const prob = row.p_behaves ?? row.p_persona ?? 0;

          return (
            <button
              key={row.track_key}
              type="button"
              onClick={() => onPick(row.track_key)}
              onMouseEnter={() => {
                void classCheckService
                  .getTrackAssessment(row.track_key, days, pair)
                  .catch(() => undefined);
              }}
              className={`grid w-full grid-cols-[minmax(0,1fr)_auto_auto_88px] items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                isSelected
                  ? "border-blue-500 bg-background"
                  : "border-border/70 bg-background/40 hover:bg-background"
              }`}
            >
              <span className="truncate">
                <strong className="text-primary">{row.site_name}</strong>{" "}
                <span className="font-mono text-[11px] text-secondary">
                  {row.track_key}
                </span>
              </span>
              <span className="font-mono text-[11px] text-secondary">
                {fmtDate(row.t)}
              </span>
              <span className="font-mono text-[11px] text-primary">
                {row.n} pts
              </span>
              <span
                className="relative flex h-5 items-center overflow-hidden rounded bg-slate-900/80 px-1.5 font-mono text-[11px] font-semibold text-slate-50"
                title={`probabilidad de ${classLowerLabel(row.behaves)}`}
              >
                <span
                  className="absolute inset-y-0 left-0 opacity-35"
                  style={{
                    width: `${Math.min(100, Math.max(0, prob * 100))}%`,
                    backgroundColor: color,
                  }}
                />
                <span className="relative z-10 ml-auto">
                  {fmtNum(prob * 100, 0)}%
                </span>
              </span>
            </button>
          );
        })}

        {rows.length === 0 && (
          <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-secondary">
            Sin casos en la muestra.
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * ClassCheck verification page (`/verificacion-categorias`) comparing source
 * radar labels against behavioral and signal profiles (`persona`, `boya`, `embarcacion`).
 */
export function ClassCheckPage() {
  const [searchParams] = useSearchParams();

  const [selectedModel, setSelectedModel] = useState<string>(
    () => searchParams.get("model") || readStorage(MODEL_STORAGE_KEY) || "",
  );
  const [pair, setPair] = useState<ClassPairKey>(() => {
    const paramPair = searchParams.get("pair");
    if (isValidPair(paramPair)) {
      return paramPair;
    }
    const storedPair = readStorage(PAIR_STORAGE_KEY);
    if (isValidPair(storedPair)) {
      return storedPair;
    }
    return "persona-boya";
  });
  const [days, setDays] = useState<ClassCheckWindowDays>(3);
  const [pickedTrack, setPickedTrack] = useState<string | null>(
    () => searchParams.get("track") || null,
  );
  const [suspectTab, setSuspectTab] = useState<string | null>(null);

  const currentSearchKey = searchParams.toString();
  const [syncedSearchKey, setSyncedSearchKey] = useState(currentSearchKey);
  if (currentSearchKey !== syncedSearchKey) {
    const prevParams = new URLSearchParams(syncedSearchKey);
    setSyncedSearchKey(currentSearchKey);
    const nextModel = searchParams.get("model");
    const nextPair = searchParams.get("pair");
    const nextTrack = searchParams.get("track");
    if (nextModel !== prevParams.get("model") && nextModel) {
      setSelectedModel(nextModel);
    }
    if (nextPair !== prevParams.get("pair") && isValidPair(nextPair)) {
      setPair(nextPair);
    }
    if (nextTrack !== prevParams.get("track")) {
      setPickedTrack(nextTrack || null);
    }
  }

  const want = useMemo(() => classesOf(pair), [pair]);
  const modelsQuery = useClassCheckModels(days);

  const effectiveModel = useMemo(() => {
    const list = modelsQuery.data ?? [];
    if (
      selectedModel &&
      (list.length === 0 || list.some((item) => item.model === selectedModel))
    ) {
      return selectedModel;
    }
    if (list.length === 0) {
      return "";
    }
    const best =
      list.find((item) => want.every((c) => Number(item[c] ?? 0) >= 100)) ??
      list[0];
    return best?.model ?? "";
  }, [modelsQuery.data, selectedModel, want]);

  useEffect(() => {
    if (!effectiveModel) {
      return;
    }
    writeStorage(MODEL_STORAGE_KEY, effectiveModel);
    writeStorage(PAIR_STORAGE_KEY, pair);
  }, [effectiveModel, pair]);

  const overviewQuery = useClassCheckOverview(effectiveModel, days, pair);
  const overview = overviewQuery.data;
  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const currentModelInfo = useMemo(
    () => models.find((item) => item.model === effectiveModel),
    [models, effectiveModel],
  );

  const classes = useMemo(
    () => (overview?.ok ? overview.classes : want),
    [overview, want],
  );
  const kCount = classes.length;

  const findings = useMemo(() => {
    if (!overview?.ok) {
      return [];
    }
    const top = overview.features.slice(0, 3);
    const mx = overview.consistency.matrix;
    const vs = overview.classes.map(classLowerLabel).join(kCount === 2 ? " de " : ", ");
    const lines = [
      `Con solo movimiento y señal, el perfil distingue ${
        kCount === 2 ? vs : `entre ${vs}`
      } con ${overview.validation.kind ?? "AUC"} ${fmtNum(overview.validation.auc, 3)} (acierto ${fmtRatioPct(
        overview.validation.accuracy,
      )}) en ${fmtNum(overview.validation.n_holdout)} tracks que no se usaron para construirlo.`,
      `Las variables que más separan son ${top
        .map(
          (feat) =>
            `${feat.label.toLowerCase()} (${overview.classes
              .map(
                (cls) =>
                  `${classLowerLabel(cls)} ${fmtNum(feat.stats[cls]?.q50, 2)}`,
              )
              .join(" vs ")}${
              feat.unit && feat.unit !== "CV" ? ` ${feat.unit}` : ""
            })`,
        )
        .join(", ")}.`,
    ];

    for (const cls of overview.classes) {
      const others = overview.classes
        .filter((other) => other !== cls)
        .map(
          (other) =>
            `${fmtRatioPct(mx[cls]?.[other])} como ${classLowerLabel(other)}`,
        )
        .join(" y ");
      lines.push(
        `De los etiquetados ${classLowerLabel(cls)}, ${others} se comportan distinto a su etiqueta; ${fmtRatioPct(
          mx[cls]?.ambiguo,
        )} quedan ambiguos.`,
      );
    }

    return lines;
  }, [overview, kCount]);

  const suspectKeys = useMemo(
    () => (overview?.ok ? Object.keys(overview.suspects) : []),
    [overview],
  );
  const activeSuspectTab =
    suspectTab && suspectKeys.includes(suspectTab)
      ? suspectTab
      : suspectKeys[0] ?? null;

  const suspectTitle = (key: string) => {
    const [src, dst] = key.split("_como_");
    return `Etiquetados ${classLowerLabel(src)} que se comportan como ${classLowerLabel(dst)}`;
  };

  const mismatchRatio = (cls: string) => {
    if (!overview?.ok) {
      return null;
    }
    return classes
      .filter((other) => other !== cls)
      .reduce(
        (sum, other) => sum + (overview.consistency.matrix[cls]?.[other] ?? 0),
        0,
      );
  };

  const pageError = modelsQuery.error ?? overviewQuery.error;

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />
      <WorkflowContextBar
        title="Flujo de categorización API"
        currentStep="classcheck"
        nextStep={{ label: "Entrenar modelo ML", to: "/modelo-ml" }}
      />
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-primary">
            Verificación de clase · persona · embarcación · boya
          </h1>
          <p className="mt-0.5 text-xs text-secondary">
            ¿Esa boya es realmente una boya? ¿Esa persona es una persona? ¿Ese
            barco se mueve como barco? Comparación del comportamiento y la firma
            de señal de cada track con los perfiles reales de su radar.
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo ayuda esto a la API?"
              description="Detecta etiquetas sospechosas en tu radar y corrígelas en Revisión antes de re-entrenar el modelo que alimenta a /api/v1/classify."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <PairPicker
            value={pair}
            onChange={(nextPair) => {
              setPair(nextPair);
              setPickedTrack(null);
            }}
          />

          <div
            role="group"
            aria-label="Ventana de tiempo"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-1"
          >
            {CLASSCHECK_WINDOWS.map(([winDays, label]) => (
              <button
                key={winDays}
                type="button"
                aria-pressed={days === winDays}
                onClick={() => setDays(winDays)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  days === winDays
                    ? "bg-contrast text-contrast-100 shadow-xs"
                    : "text-secondary hover:bg-foreground hover:text-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Modelo de radar"
            value={effectiveModel}
            onChange={(event) => {
              setSelectedModel(event.target.value);
              setPickedTrack(null);
            }}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
          >
            {models.map((item) => (
              <option key={item.model} value={item.model}>
                Radar {item.model} ·{" "}
                {want
                  .map(
                    (c) =>
                      `${fmtNum(Number(item[c] ?? 0))} ${CLASS_PLURAL[c] ?? c}`,
                  )
                  .join(" · ")}
              </option>
            ))}
          </select>
        </div>
      </header>

      {pageError && (
        <Alert variant="error">
          {getErrorMessage(
            pageError,
            "No se pudo cargar la verificación de categorías.",
          )}
        </Alert>
      )}

      {!modelsQuery.isLoading &&
        !modelsQuery.isError &&
        models.length === 0 &&
        !overview && (
          <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary shadow-xs">
            No hay modelos de verificación disponibles en esta ventana.
          </div>
        )}

      {!overview &&
        !pageError &&
        (modelsQuery.isLoading || models.length > 0) && (
          <div className="rounded-xl border border-border bg-foreground p-8 text-center text-xs text-secondary shadow-xs">
            Construyendo perfiles de clase…
          </div>
        )}

      {overview && !overview.ok && (
        <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary shadow-xs">
          {overview.reason}
        </div>
      )}

      {overview && overview.ok && (
        <div
          className={`flex flex-col gap-4 transition-opacity ${
            overviewQuery.isFetching ? "opacity-75" : ""
          }`}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {kCount === 2 ? (
              <>
                <ClassificationKpiCard
                  label={`Tracks ${classLowerLabel(classes[0])} analizados`}
                  value={fmtNum(overview.counts[classes[0]])}
                  subtitle={`muestra de ${fmtNum(
                    currentModelInfo?.[classes[0]] as number | undefined,
                  )} en ${days === 1 ? "24 h" : `${days} días`}`}
                />
                <ClassificationKpiCard
                  label={`Tracks ${classLowerLabel(classes[1])} analizados`}
                  value={fmtNum(overview.counts[classes[1]])}
                  subtitle={`muestra de ${fmtNum(
                    currentModelInfo?.[classes[1]] as number | undefined,
                  )}`}
                />
                <ClassificationKpiCard
                  label="Separabilidad (AUC)"
                  value={fmtNum(overview.validation.auc, 3)}
                  subtitle="en tracks no usados para el perfil"
                  accentColor="#34d399"
                />
                <ClassificationKpiCard
                  label="Acierto"
                  value={fmtRatioPct(overview.validation.accuracy)}
                  subtitle={`${fmtNum(overview.validation.n_holdout)} tracks de validación`}
                />
                <ClassificationKpiCard
                  label={`${capitalize(classPlural(classes[0]))} que actúan como ${classLowerLabel(classes[1])}`}
                  value={fmtRatioPct(
                    overview.consistency.matrix[classes[0]]?.[classes[1]],
                  )}
                  subtitle={`puntaje ${classLowerLabel(classes[0])} < 30%`}
                  accentColor={classColor(classes[1])}
                />
                <ClassificationKpiCard
                  label={`${capitalize(classPlural(classes[1]))} que actúan como ${classLowerLabel(classes[0])}`}
                  value={fmtRatioPct(
                    overview.consistency.matrix[classes[1]]?.[classes[0]],
                  )}
                  subtitle={`puntaje ${classLowerLabel(classes[0])} > 70%`}
                  accentColor={classColor(classes[0])}
                />
              </>
            ) : (
              <>
                <ClassificationKpiCard
                  label="Tracks analizados"
                  value={fmtNum(
                    classes.reduce(
                      (sum, cls) => sum + (overview.counts[cls] ?? 0),
                      0,
                    ),
                  )}
                  subtitle={classes
                    .map(
                      (cls) =>
                        `${fmtNum(overview.counts[cls])} ${classPlural(cls)}`,
                    )
                    .join(" · ")}
                />
                <ClassificationKpiCard
                  label="Separabilidad (AUC macro)"
                  value={fmtNum(overview.validation.auc, 3)}
                  subtitle="una clase contra el resto, en validación"
                  accentColor="#34d399"
                />
                <ClassificationKpiCard
                  label="Acierto"
                  value={fmtRatioPct(overview.validation.accuracy)}
                  subtitle={`${fmtNum(overview.validation.n_holdout)} tracks de validación`}
                />
                {classes.map((cls) => (
                  <ClassificationKpiCard
                    key={cls}
                    label={`${capitalize(classPlural(cls))} fuera de su perfil`}
                    value={fmtRatioPct(mismatchRatio(cls))}
                    subtitle="se comportan como otra clase"
                    accentColor={classColor(cls)}
                  />
                ))}
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-7">
              {findings.map((line) => (
                <div
                  key={line}
                  className="flex items-start gap-2 text-xs text-primary"
                >
                  <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                  <span>{line}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-secondary">
                Radar {overview.model} · {overview.features_used.length}{" "}
                variables de movimiento y señal · las confianzas del radar no se
                usan porque originan la etiqueta · perfil calculado en{" "}
                {fmtNum(overview.ms, 0)} ms
                {overview.age_s != null
                  ? ` · actualizado hace ${fmtNum(overview.age_s / 60, 0)} min`
                  : ""}
                .
              </p>
            </div>
            <div className="lg:col-span-5">
              <ConsistencyMatrix
                classes={overview.classes}
                matrix={overview.consistency.matrix}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ScoreHistogramChart
              classes={overview.classes}
              counts={overview.counts}
              consistency={overview.consistency}
            />
            <FeaturePowerChart features={overview.features} />
          </div>

          <AgeCurvesGrid
            classes={overview.classes}
            ageCurves={overview.age_curves}
          />

          <FeatureDensityGrid
            classes={overview.classes}
            features={overview.features}
          />

          {kCount === 2 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {suspectKeys.map((key) => {
                const [, dst] = key.split("_como_");
                return (
                  <SuspectListCard
                    key={key}
                    title={suspectTitle(key)}
                    color={classColor(dst)}
                    picked={pickedTrack}
                    onPick={setPickedTrack}
                    days={days}
                    pair={pair}
                    subtitle={`${SUSPECT_TEXT[key] ?? ""} Mayor probabilidad de ${classLowerLabel(dst)} primero.`}
                    rows={overview.suspects[key] ?? []}
                  />
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <h3 className="text-sm font-semibold text-primary">
                Tracks cuyo comportamiento no coincide con su etiqueta
              </h3>
              <div className="flex flex-wrap gap-2">
                {suspectKeys.map((key) => {
                  const [src, dst] = key.split("_como_");
                  const isActive = activeSuspectTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setSuspectTab(key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
                        isActive
                          ? "border-blue-500 bg-background text-primary"
                          : "border-border bg-background/40 text-secondary hover:bg-background"
                      }`}
                    >
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: classColor(src) }}
                      />
                      <span>{classLabel(src)}</span>
                      <span className="text-secondary">→</span>
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: classColor(dst) }}
                      />
                      <span>{classLabel(dst)}</span>
                      <strong className="ml-1 font-mono">
                        {fmtRatioPct(
                          overview.consistency.matrix[src]?.[dst],
                        )}
                      </strong>
                    </button>
                  );
                })}
              </div>
              {activeSuspectTab && (() => {
                const [, dst] = activeSuspectTab.split("_como_");
                return (
                  <SuspectListCard
                    title={null}
                    color={classColor(dst)}
                    picked={pickedTrack}
                    onPick={setPickedTrack}
                    days={days}
                    pair={pair}
                    subtitle={`${suspectTitle(activeSuspectTab)}. ${SUSPECT_TEXT[activeSuspectTab] ?? ""} Mayor probabilidad de ${classLowerLabel(dst)} primero.`}
                    rows={overview.suspects[activeSuspectTab] ?? []}
                  />
                );
              })()}
            </div>
          )}

          {pickedTrack && (
            <TrackInspector
              trackKey={pickedTrack}
              days={days}
              pair={pair}
              onClose={() => setPickedTrack(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
