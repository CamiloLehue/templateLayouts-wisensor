import { Alert } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { useMlModelDetail } from "../hooks/useMlModels";
import { fmtMlPct } from "../libs/classCheckConstants";
import type {
  MlPerClassMetric,
  MlThresholdPoint,
} from "../types/classification.types";
import { ClassificationKpiCard } from "./ClassificationKpiCard";

/** Item rendered inside `HorizontalBars`. */
export interface HorizontalBarItem {
  label: string;
  value: number;
  color?: string;
}

/** Props for `HorizontalBars`. */
export interface HorizontalBarsProps {
  items: HorizontalBarItem[];
  max?: number;
  formatValue?: (value: number) => string;
  defaultColor?: string;
}

/**
 * Compact horizontal proportional bar list used for label counts and feature importance.
 */
export function HorizontalBars({
  items,
  max,
  formatValue = (val) => fmtNum(val),
  defaultColor = "#38bdf8",
}: HorizontalBarsProps) {
  const maxVal = max ?? Math.max(1, ...items.map((item) => item.value || 0));

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const ratio = Math.min(
          100,
          Math.max(0, ((item.value || 0) / maxVal) * 100),
        );
        return (
          <div
            key={item.label}
            className="grid grid-cols-[minmax(90px,150px)_1fr_56px] items-center gap-2 text-xs"
          >
            <span className="truncate text-primary" title={item.label}>
              {item.label}
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-background">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${ratio}%`,
                  backgroundColor: item.color ?? defaultColor,
                }}
              />
            </span>
            <span className="text-right font-mono text-secondary">
              {formatValue(item.value)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Props for `ThresholdCurveSvg`. */
export interface ThresholdCurveSvgProps {
  curve: MlThresholdPoint[];
  threshold: number;
  target: number;
}

/**
 * Native SVG chart plotting cross-validation accuracy and coverage across confidence thresholds.
 */
export function ThresholdCurveSvg({
  curve,
  threshold,
  target,
}: ThresholdCurveSvgProps) {
  const width = 420;
  const height = 180;
  const pad = 28;
  const points = curve.filter(
    (pt) => pt.accuracy !== null && pt.accuracy !== undefined,
  );

  if (points.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-border text-xs text-secondary">
        Sin puntos de curva disponibles.
      </div>
    );
  }

  const xPos = (t: number) => pad + ((t - 0.4) / 0.6) * (width - pad - 8);
  const yPos = (v: number) => height - pad - v * (height - pad - 8);

  const buildPath = (key: "accuracy" | "coverage") =>
    points
      .map((pt, idx) => {
        const val = pt[key] ?? 0;
        return `${idx === 0 ? "M" : "L"}${xPos(pt.threshold).toFixed(1)},${yPos(val).toFixed(1)}`;
      })
      .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[180px] w-full overflow-visible"
      role="img"
      aria-label="Curva de exactitud y cobertura por umbral"
    >
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <g key={tick}>
          <line
            x1={pad}
            x2={width - 8}
            y1={yPos(tick)}
            y2={yPos(tick)}
            stroke="#1e293b"
            strokeDasharray="2 2"
          />
          <text
            x={2}
            y={yPos(tick) + 4}
            fill="#8a96b8"
            fontSize={10}
          >
            {tick * 100}%
          </text>
        </g>
      ))}
      {[0.4, 0.6, 0.8, 1].map((tick) => (
        <text
          key={tick}
          x={xPos(tick) - 10}
          y={height - 8}
          fill="#8a96b8"
          fontSize={10}
        >
          {tick.toFixed(1)}
        </text>
      ))}
      <line
        x1={pad}
        x2={width - 8}
        y1={yPos(target)}
        y2={yPos(target)}
        stroke="#94a3b8"
        strokeWidth={1.2}
        strokeDasharray="4 4"
      />
      <line
        x1={xPos(threshold)}
        x2={xPos(threshold)}
        y1={8}
        y2={height - pad}
        stroke="#fbbf24"
        strokeWidth={1.5}
        strokeDasharray="3 3"
      />
      <path
        d={buildPath("accuracy")}
        fill="none"
        stroke="#34d399"
        strokeWidth={2}
      />
      <path
        d={buildPath("coverage")}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={2}
      />
    </svg>
  );
}

const PER_CLASS_COLUMNS: TableColumn<MlPerClassMetric>[] = [
  { key: "label", header: "Clase" },
  {
    key: "precision",
    header: "Precisión",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "recall",
    header: "Recuperación",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "f1",
    header: "F1",
    render: (value) => fmtMlPct(value as number | null),
  },
  {
    key: "support",
    header: "Ejemplos",
    render: (value) => fmtNum(value as number),
  },
];

/** Props for `ModelDetailPanel`. */
export interface ModelDetailPanelProps {
  modelId: string;
}

/**
 * Detailed cross-validation inspection panel for a selected ML classifier model.
 */
export function ModelDetailPanel({ modelId }: ModelDetailPanelProps) {
  const detailQuery = useMlModelDetail(modelId);

  if (detailQuery.isLoading) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary shadow-xs">
        Cargando métricas de confiabilidad del modelo…
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <Alert variant="error">
        {getErrorMessage(
          detailQuery.error,
          "No se pudo cargar el detalle del modelo.",
        )}
      </Alert>
    );
  }

  const model = detailQuery.data;
  if (!model) {
    return null;
  }

  const metrics = model.metrics ?? {};
  const hi = metrics.high_confidence;
  const confusion = {
    labels: Array.isArray(metrics.confusion?.labels) ? metrics.confusion.labels : [],
    matrix: Array.isArray(metrics.confusion?.matrix) ? metrics.confusion.matrix : [],
  };
  const rowMax = confusion.matrix.map((row) => Math.max(1, ...row));
  const droppedEntries = Object.entries(metrics.dropped_classes ?? {});
  const importanceList = Array.isArray(metrics.importance) ? metrics.importance : [];
  const importanceItems: HorizontalBarItem[] = importanceList
    .slice(0, 12)
    .map((item) => ({
      label: item.feature,
      value: item.importance,
    }));

  return (
    <section
      aria-label={`Detalle del modelo ${model.id}`}
      className="flex flex-col gap-4 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-primary">
          Modelo {model.id} · {fmtDate(model.created_at)}
        </h3>
        {Boolean(model.active) && (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
            activo
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <ClassificationKpiCard
          label="Exactitud (validación cruzada)"
          value={fmtMlPct(metrics.accuracy)}
        />
        <ClassificationKpiCard
          label="F1 macro"
          value={fmtMlPct(metrics.macro_f1)}
        />
        <ClassificationKpiCard
          label={`Umbral confiable (${hi?.reached ? "meta alcanzada" : "meta no alcanzada"})`}
          value={hi?.threshold != null ? hi.threshold.toFixed(3) : "—"}
        />
        <ClassificationKpiCard
          label="Exactitud sobre el umbral"
          value={fmtMlPct(hi?.accuracy)}
        />
        <ClassificationKpiCard
          label="Cobertura sobre el umbral"
          value={fmtMlPct(hi?.coverage)}
        />
        <ClassificationKpiCard
          label="Exactitud de la clase del radar"
          value={fmtMlPct(metrics.source_accuracy_on_labels)}
        />
      </div>

      {metrics.false_positive && (
        <p className="text-xs text-primary">
          Falsos positivos: el modelo filtra{" "}
          <strong>{fmtNum(metrics.false_positive.filtered)}</strong> de{" "}
          {fmtNum(metrics.false_positive.total_fp)} con precisión{" "}
          {fmtMlPct(metrics.false_positive.precision)} y recuperación{" "}
          {fmtMlPct(metrics.false_positive.recall)} (solo predicciones sobre el
          umbral).
        </p>
      )}

      {droppedEntries.length > 0 && (
        <p className="text-xs text-secondary">
          Clases sin ejemplos suficientes (no entrenadas):{" "}
          {droppedEntries.map(([cls, count]) => `${cls} (${count})`).join(", ")}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-background/40 p-3">
          <h4 className="mb-2 text-xs font-semibold text-primary">
            Exactitud y cobertura según el umbral
          </h4>
          <ThresholdCurveSvg
            curve={metrics.threshold_curve ?? []}
            threshold={hi?.threshold ?? 0.5}
            target={hi?.target ?? 0.95}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-secondary">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-emerald-400" />
              exactitud
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-sky-400" />
              cobertura
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-amber-400" />
              umbral elegido
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-slate-400" />
              meta
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/40 p-3">
          <h4 className="mb-2 text-xs font-semibold text-primary">
            Rasgos más influyentes
          </h4>
          {importanceItems.length > 0 ? (
            <HorizontalBars
              items={importanceItems}
              formatValue={(val) => val.toFixed(3)}
            />
          ) : (
            <div className="py-6 text-center text-xs text-secondary">
              Sin rasgos registrados.
            </div>
          )}
        </div>
      </div>

      <DataTableWidget
        title="Por clase"
        data={Array.isArray(metrics.per_class) ? metrics.per_class : []}
        columns={PER_CLASS_COLUMNS}
        pageSize={0}
        compact
        rowKey={(row) => row.label}
      />

      {confusion.labels.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-primary">
            Matriz de confusión (filas = etiqueta real, columnas = predicción)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="px-2 py-1" />
                  {confusion.labels.map((label) => (
                    <th
                      key={label}
                      className="px-2 py-1 text-center font-semibold text-primary"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {confusion.matrix.map((row, rowIdx) => (
                  <tr key={confusion.labels[rowIdx] ?? rowIdx}>
                    <th className="px-2 py-1.5 text-left font-semibold text-primary">
                      {confusion.labels[rowIdx]}
                    </th>
                    {row.map((val, colIdx) => {
                      const ratio = val / (rowMax[rowIdx] || 1);
                      const bg = val
                        ? `rgba(${rowIdx === colIdx ? "34,197,94" : "239,68,68"},${(
                            0.12 +
                            0.6 * ratio
                          ).toFixed(2)})`
                        : undefined;
                      return (
                        <td
                          key={`${rowIdx}-${colIdx}`}
                          className="rounded border border-border/40 px-2 py-1.5 text-center font-mono text-primary"
                          style={bg ? { backgroundColor: bg } : undefined}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
