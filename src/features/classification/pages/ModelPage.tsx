import { useCallback, useId, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  ConfirmDialog,
  HelpHint,
  Input,
  WorkflowContextBar,
} from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import {
  HorizontalBars,
  ModelDetailPanel,
} from "../components/ModelDetailPanel";
import { fmtMlPct } from "../libs/classCheckConstants";
import {
  useActivateMlModel,
  useLabelsSummary,
  useMlModelsList,
  useMlReliability,
  usePredictMl,
  useRemoveMlModel,
  useTrainMlModel,
} from "../hooks/useMlModels";
import type {
  MlModelSummary,
  MlReliabilitySiteRow,
  MlReliabilityWeeklyRow,
  MlTrainPayload,
} from "../types/classification.types";

const TARGET_PRECISIONS = [0.8, 0.9, 0.95, 0.97, 0.99] as const;

const WEEKLY_COLUMNS: TableColumn<MlReliabilityWeeklyRow>[] = [
  { key: "week", header: "Semana" },
  {
    key: "labels",
    header: "Etiquetas",
    render: (value) => fmtNum(value as number),
  },
  {
    key: "source_accuracy",
    header: "Radar acierta",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "model_accuracy",
    header: "Modelo acierta",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "fp_share",
    header: "% falsos positivos",
    render: (value) => fmtMlPct(value as number | null),
  },
];

const SITE_COLUMNS: TableColumn<MlReliabilitySiteRow>[] = [
  { key: "site", header: "Centro" },
  {
    key: "labels",
    header: "Etiquetas",
    render: (value) => fmtNum(value as number),
  },
  {
    key: "source_accuracy",
    header: "Radar acierta",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "fp_share",
    header: "% falsos positivos",
    render: (value) => fmtMlPct(value as number | null),
  },
];

/**
 * ML classifier training, activation, window reclassification, and longitudinal
 * reliability evaluation page (`/modelo-ml`).
 */
export function ModelPage() {
  const { canMutate, isReadOnly } = usePermissions();
  const toast = useToast();

  const targetPrecisionId = useId();
  const useSourceId = useId();
  const useSiteId = useId();
  const activateId = useId();
  const hoursId = useId();

  const labelsQuery = useLabelsSummary();
  const modelsQuery = useMlModelsList();
  const reliabilityQuery = useMlReliability();

  const trainMutation = useTrainMlModel();
  const predictMutation = usePredictMl();
  const activateMutation = useActivateMlModel();
  const removeMutation = useRemoveMlModel();

  const [selectedId, setSelectedId] = useState<string | null | undefined>(
    undefined,
  );
  const [trainParams, setTrainParams] = useState<MlTrainPayload>({
    target_precision: 0.95,
    use_source: true,
    use_site: false,
    activate: true,
  });
  const [hoursInput, setHoursInput] = useState<string>("24");
  const [confirmAction, setConfirmAction] = useState<
    | { type: "activate"; modelId: string }
    | { type: "remove"; modelId: string }
    | null
  >(null);

  const modelsData = modelsQuery.data;
  const modelRows = Array.isArray(modelsData?.models) ? modelsData.models : [];
  const effectiveSelectedId =
    selectedId === undefined
      ? (modelsData?.active ?? modelRows[0]?.id ?? null)
      : selectedId;

  const rawSummary = labelsQuery.data?.summary;
  const summary = {
    total: Number(rawSummary?.total ?? 0),
    by_label: rawSummary?.by_label ?? {},
  };
  const labelBars = useMemo(
    () =>
      Object.entries(summary.by_label)
        .sort((a, b) => b[1] - a[1])
        .map(([label, value]) => ({ label, value })),
    [summary.by_label],
  );

  const isBusy =
    trainMutation.isPending ||
    predictMutation.isPending ||
    activateMutation.isPending ||
    removeMutation.isPending;

  const handleTrain = async () => {
    if (!canMutate) {
      return;
    }
    try {
      const result = await trainMutation.mutateAsync(trainParams);
      toast.success(
        result.activated
          ? "Modelo entrenado y activado"
          : "Modelo entrenado (el activo sigue siendo mejor)",
      );
      setSelectedId(result.id);
    } catch (err) {
      toast.error(getErrorMessage(err, "No se pudo entrenar el modelo."));
    }
  };

  const handlePredict = async () => {
    if (!canMutate || !modelsData?.active) {
      return;
    }
    const parsed = Number(hoursInput);
    const validHours =
      hoursInput.trim() === "" || !Number.isFinite(parsed)
        ? 1
        : Math.max(1, parsed);
    try {
      const result = await predictMutation.mutateAsync(validHours);
      toast.success(
        `${fmtNum(result.predicted)} tracks clasificados en ${result.seconds} s`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "No se pudo aplicar el modelo activo."));
    }
  };

  const handleActivate = useCallback(
    (modelId: string) => {
      if (!canMutate) {
        return;
      }
      setConfirmAction({ type: "activate", modelId });
    },
    [canMutate],
  );

  const handleRemove = useCallback(
    (modelId: string) => {
      if (!canMutate) {
        return;
      }
      setConfirmAction({ type: "remove", modelId });
    },
    [canMutate],
  );

  const runConfirmedModelAction = async () => {
    if (
      !confirmAction ||
      !canMutate ||
      activateMutation.isPending ||
      removeMutation.isPending
    ) {
      return;
    }
    const action = confirmAction;
    try {
      if (action.type === "activate") {
        await activateMutation.mutateAsync(action.modelId);
        toast.success("Modelo activado");
      } else {
        await removeMutation.mutateAsync(action.modelId);
        if (effectiveSelectedId === action.modelId) {
          setSelectedId(null);
        }
        toast.success("Modelo eliminado");
      }
      setConfirmAction(null);
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          action.type === "activate"
            ? "No se pudo activar el modelo."
            : "No se pudo eliminar el modelo.",
        ),
      );
    }
  };

  const modelColumns = useMemo<TableColumn<MlModelSummary>[]>(
    () => [
      {
        key: "created_at",
        header: "Fecha",
        render: (value) => fmtDate(value as number),
      },
      {
        key: "active",
        header: "Estado",
        render: (value) =>
          value ? (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
              activo
            </span>
          ) : (
            ""
          ),
      },
      {
        key: "n_samples",
        header: "Ejemplos",
        render: (value) => fmtNum(value as number),
      },
      {
        key: "classes",
        header: "Clases",
        render: (value) => ((value as string[] | undefined) ?? []).join(", "),
      },
      {
        key: "accuracy",
        header: "Exactitud",
        render: (value) => fmtMlPct(value as number | null),
      },
      {
        key: "macro_f1",
        header: "F1",
        render: (value) => fmtMlPct(value as number | null),
      },
      {
        key: "high_confidence",
        header: "Confiable (cobertura)",
        render: (value) => {
          const hc = value as MlModelSummary["high_confidence"];
          return hc
            ? `${fmtMlPct(hc.accuracy)} (${fmtMlPct(hc.coverage)})`
            : "—";
        },
      },
      {
        key: "id",
        header: "Acciones",
        render: (_value, row) => (
          <div
            className="flex items-center gap-1.5"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {!row.active && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canMutate || isBusy}
                onClick={() => void handleActivate(row.id)}
              >
                Activar
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="danger"
              aria-label={`Eliminar modelo ${row.id}`}
              disabled={!canMutate || isBusy}
              onClick={() => void handleRemove(row.id)}
            >
              ✕
            </Button>
          </div>
        ),
      },
    ],
    [canMutate, isBusy, handleActivate, handleRemove],
  );

  const loadError =
    labelsQuery.error ?? modelsQuery.error ?? reliabilityQuery.error;
  const rel = reliabilityQuery.data;

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />
      <WorkflowContextBar
        title="Flujo de categorización API"
        currentStep="model"
        nextStep={{ label: "Probar en API /v1/classify", to: "/integraciones" }}
      />
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-primary">
              Modelo y confiabilidad
            </h1>
            {isReadOnly && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-secondary">
                Solo lectura
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-secondary">
            Entrene con las etiquetas validadas en Revisión, mida qué tan
            confiable es y aplique el modelo para categorizar tracks y servir la API.
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo impacta a la API?"
              description="Al activar un modelo aquí, /api/v1/classify comienza a usar sus umbrales y clases inmediatamente para categorizar embarcaciones, personas o boyas."
            />
          </div>
        </div>

        <span className="inline-flex w-fit items-center rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-primary">
          {fmtNum(summary.total)} etiquetas
        </span>
      </header>

      {loadError && (
        <Alert variant="error">
          {getErrorMessage(loadError, "Error al cargar los datos del modelo.")}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section
          aria-label="Conjunto de entrenamiento"
          className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
        >
          <h3 className="text-sm font-semibold text-primary">
            Conjunto de entrenamiento
          </h3>
          {summary.total > 0 ? (
            <HorizontalBars items={labelBars} />
          ) : (
            <div className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-secondary">
              Aún no hay etiquetas. Valide tracks en «Revisión y evidencia»
              (teclas 1–9).
            </div>
          )}
          <p className="mt-auto text-xs text-secondary">
            Se necesitan al menos 2 clases con 8 o más ejemplos cada una; más
            ejemplos variados = modelo más confiable.
          </p>
        </section>

        <section
          aria-label="Entrenar y reclasificar modelo"
          className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
        >
          <h3 className="text-sm font-semibold text-primary">Entrenar</h3>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={targetPrecisionId}
              className="text-xs font-medium text-primary"
            >
              Exactitud objetivo para predicciones «confiables»
            </label>
            <select
              id={targetPrecisionId}
              value={trainParams.target_precision}
              onChange={(event) =>
                setTrainParams((prev) => ({
                  ...prev,
                  target_precision: Number(event.target.value),
                }))
              }
              className="w-fit rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-primary focus:border-blue-500 focus:outline-none"
            >
              {TARGET_PRECISIONS.map((val) => (
                <option key={val} value={val}>
                  {Math.round(val * 100)}%
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Checkbox
              id={useSourceId}
              checked={trainParams.use_source}
              onChange={(event) =>
                setTrainParams((prev) => ({
                  ...prev,
                  use_source: event.target.checked,
                }))
              }
              label="Usar la clase reportada por el radar"
            />
            <Checkbox
              id={useSiteId}
              checked={trainParams.use_site}
              onChange={(event) =>
                setTrainParams((prev) => ({
                  ...prev,
                  use_site: event.target.checked,
                }))
              }
              label="Usar el centro como rasgo (aprende particularidades por sitio)"
            />
            <Checkbox
              id={activateId}
              checked={trainParams.activate}
              onChange={(event) =>
                setTrainParams((prev) => ({
                  ...prev,
                  activate: event.target.checked,
                }))
              }
              label="Activar si mejora al actual"
            />
          </div>

          <div>
            <Button
              type="button"
              size="sm"
              disabled={!canMutate || isBusy || summary.total < 16}
              isLoading={trainMutation.isPending}
              loadingText="Entrenando…"
              onClick={() => void handleTrain()}
            >
              Entrenar modelo
            </Button>
          </div>

          <hr className="border-border" />

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={hoursId}
              className="text-xs font-medium text-primary"
            >
              Reclasificar últimas
            </label>
            <Input
              id={hoursId}
              type="number"
              min={1}
              fullWidth={false}
              value={hoursInput}
              onChange={(event) => setHoursInput(event.target.value)}
              className="w-20 py-1 text-xs"
            />
            <span className="text-xs text-secondary">h</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canMutate || isBusy || !modelsData?.active}
              isLoading={predictMutation.isPending}
              onClick={() => void handlePredict()}
            >
              Aplicar modelo activo
            </Button>
          </div>
        </section>
      </div>

      <DataTableWidget
        title="Modelos"
        data={modelRows}
        columns={modelColumns}
        rowKey={(row) => row.id}
        selectedKey={effectiveSelectedId}
        onRowClick={(row) => setSelectedId(row.id)}
        pageSize={0}
      />

      {effectiveSelectedId && <ModelDetailPanel modelId={effectiveSelectedId} />}

      {rel && rel.total > 0 && (
        <section
          aria-label="Confiabilidad en el tiempo"
          className="flex flex-col gap-4 rounded-xl border border-border bg-foreground p-4 shadow-xs"
        >
          <div>
            <h3 className="text-sm font-semibold text-primary">
              Confiabilidad en el tiempo
            </h3>
            <p className="mt-0.5 text-xs text-secondary">
              Compara la clase del radar y la predicción del modelo con lo que
              validaron las personas. «Modelo» solo cuenta tracks etiquetados
              después de entrenar ese modelo (evaluación honesta).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DataTableWidget
              data={rel.weekly ?? []}
              columns={WEEKLY_COLUMNS}
              pageSize={0}
              compact
              rowKey={(row) => row.week}
            />
            <DataTableWidget
              data={rel.sites ?? []}
              columns={SITE_COLUMNS}
              pageSize={8}
              compact
              rowKey={(row) => row.site}
            />
          </div>

          {rel.source_confusion && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-primary">
                Clase del radar vs. etiqueta humana
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1 text-xs">
                  <thead>
                    <tr>
                      <th className="px-2 py-1 text-left font-medium text-secondary">
                        Radar \ Humano
                      </th>
                      {rel.source_confusion.cols.map((col) => (
                        <th
                          key={col}
                          className="px-2 py-1 text-center font-semibold text-primary"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rel.source_confusion.matrix.map((row, rowIdx) => (
                      <tr key={rel.source_confusion?.rows[rowIdx] ?? rowIdx}>
                        <th className="px-2 py-1.5 text-left font-semibold text-primary">
                          {rel.source_confusion?.rows[rowIdx]}
                        </th>
                        {row.map((val, colIdx) => (
                          <td
                            key={`${rowIdx}-${colIdx}`}
                            className="rounded border border-border/40 bg-background/40 px-2 py-1.5 text-center font-mono text-primary"
                          >
                            {val || ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "activate"
            ? "Activar modelo en producción"
            : "Eliminar modelo entrenado"
        }
        description={
          confirmAction?.type === "activate"
            ? `El modelo ${confirmAction.modelId} pasará a clasificar nuevos tracks y responder en POST /api/v1/classify.`
            : `¿Eliminar el modelo ${confirmAction?.modelId ?? ""}? Esta acción no se puede revertir.`
        }
        confirmLabel={
          confirmAction?.type === "activate" ? "Sí, activar" : "Sí, eliminar"
        }
        variant={confirmAction?.type === "remove" ? "danger" : "primary"}
        isConfirming={activateMutation.isPending || removeMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void runConfirmedModelAction()}
      />
    </div>
  );
}
