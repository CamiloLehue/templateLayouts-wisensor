import {
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { WidgetContainer } from "../base/WidgetContainer";
import type { ScatterChartWidgetProps, ScatterPointItem } from "../types";

const DEFAULT_SCATTER_COLOR = "#8884d8";

/**
 * Widget de gráfica de dispersión (scatter / bubble) basado en Recharts.
 */
export function ScatterChartWidget({
  title,
  subtitle,
  headerActions,
  gridPosition,
  absolutePosition,
  draggable,
  className,
  style,
  onPositionChange,
  data,
  xKey,
  yKey,
  zKey,
  nameKey,
  xLabel,
  yLabel,
  chartHeight = 260,
  color = DEFAULT_SCATTER_COLOR,
  colorKey,
  onPointClick,
}: ScatterChartWidgetProps) {
  const handleScatterClick = (pointData: unknown, index: number) => {
    if (!onPointClick) return;
    const maybeItem = pointData as { payload?: ScatterPointItem } | undefined;
    const resolvedPoint =
      maybeItem?.payload ?? data[index] ?? (pointData as ScatterPointItem | undefined);
    if (resolvedPoint) {
      onPointClick(resolvedPoint);
    }
  };

  return (
    <WidgetContainer
      title={title}
      subtitle={subtitle}
      headerActions={headerActions}
      gridPosition={gridPosition}
      absolutePosition={absolutePosition}
      draggable={draggable}
      className={className}
      style={style}
      onPositionChange={onPositionChange}
    >
      <div style={{ width: "100%", height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart
            margin={{
              top: 10,
              right: 16,
              bottom: xLabel ? 20 : 8,
              left: yLabel ? 12 : 0,
            }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              type="number"
              dataKey={xKey}
              name={xLabel ?? xKey}
              label={
                xLabel
                  ? { value: xLabel, position: "insideBottom", offset: -10 }
                  : undefined
              }
            />
            <YAxis
              type="number"
              dataKey={yKey}
              name={yLabel ?? yKey}
              label={
                yLabel
                  ? { value: yLabel, angle: -90, position: "insideLeft" }
                  : undefined
              }
            />
            <ZAxis
              type="number"
              dataKey={zKey}
              range={zKey ? [40, 400] : [64, 64]}
              name={zKey}
            />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const point = payload[0]?.payload as ScatterPointItem | undefined;
                if (!point) return null;
                const pointName = nameKey ? point[nameKey] : undefined;

                return (
                  <div className="rounded-lg border border-border bg-foreground px-3 py-2 text-xs text-primary shadow-md">
                    {pointName !== undefined && (
                      <p className="mb-1 font-semibold">{String(pointName)}</p>
                    )}
                    <p className="text-secondary">
                      {xLabel ?? xKey}:{" "}
                      <span className="font-medium text-primary">{point[xKey]}</span>
                    </p>
                    <p className="text-secondary">
                      {yLabel ?? yKey}:{" "}
                      <span className="font-medium text-primary">{point[yKey]}</span>
                    </p>
                    {zKey && point[zKey] !== undefined && (
                      <p className="text-secondary">
                        {zKey}:{" "}
                        <span className="font-medium text-primary">{point[zKey]}</span>
                      </p>
                    )}
                  </div>
                );
              }}
            />
            <Scatter
              data={data}
              fill={color}
              onClick={onPointClick ? handleScatterClick : undefined}
              className={onPointClick ? "cursor-pointer" : undefined}
            >
              {data.map((item, index) => {
                const rawColor = colorKey ? item[colorKey] : undefined;
                const fill =
                  typeof rawColor === "string" && rawColor.length > 0
                    ? rawColor
                    : color;
                return <Cell key={`cell-${index}`} fill={fill} />;
              })}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </WidgetContainer>
  );
}
