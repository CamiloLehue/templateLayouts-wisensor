import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("recharts", () => {
  return {
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
      <div data-testid="recharts-responsive-container">{children}</div>
    ),
    ScatterChart: ({ children }: { children?: ReactNode }) => (
      <div data-testid="recharts-scatter-chart">{children}</div>
    ),
    CartesianGrid: () => <div data-testid="recharts-cartesian-grid" />,
    XAxis: ({ dataKey, name }: { dataKey?: string; name?: string }) => (
      <div data-testid="recharts-xaxis" data-datakey={dataKey} data-name={name} />
    ),
    YAxis: ({ dataKey, name }: { dataKey?: string; name?: string }) => (
      <div data-testid="recharts-yaxis" data-datakey={dataKey} data-name={name} />
    ),
    ZAxis: ({ dataKey }: { dataKey?: string }) => (
      <div data-testid="recharts-zaxis" data-datakey={dataKey ?? ""} />
    ),
    Tooltip: () => <div data-testid="recharts-tooltip" />,
    Scatter: ({
      data = [],
      onClick,
      children,
    }: {
      data?: Array<Record<string, unknown>>;
      onClick?: (point: { payload: Record<string, unknown> }, index: number) => void;
      children?: ReactNode;
    }) => (
      <div data-testid="recharts-scatter" data-points-count={data.length}>
        {data.map((point, index) => (
          <button
            key={index}
            type="button"
            data-testid={`scatter-point-${index}`}
            onClick={() => onClick?.({ payload: point }, index)}
          >
            {String(point.name ?? index)}
          </button>
        ))}
        {children}
      </div>
    ),
    Cell: ({ fill }: { fill?: string }) => (
      <div data-testid="recharts-cell" data-fill={fill} />
    ),
  };
});

import { ScatterChartWidget } from "../charts/ScatterChartWidget";
import type { ScatterPointItem } from "../types/widget.types";

describe("ScatterChartWidget", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const sampleData: ScatterPointItem[] = [
    { name: "Sensor A", temp: 18.5, oxygen: 7.2, size: 120, color: "#22c55e" },
    { name: "Sensor B", temp: 21.0, oxygen: 6.1, size: 240, color: "#ef4444" },
  ];

  it("renders widget title, subtitle, ScatterChart, axes, and cells with custom colorKey", () => {
    render(
      <ScatterChartWidget
        title="Correlación Temperatura / Oxígeno"
        subtitle="Sensores activos"
        data={sampleData}
        xKey="temp"
        yKey="oxygen"
        zKey="size"
        nameKey="name"
        xLabel="Temperatura (°C)"
        yLabel="Oxígeno (mg/L)"
        color="#3b82f6"
        colorKey="color"
        chartHeight={320}
      />
    );

    expect(screen.getByText("Correlación Temperatura / Oxígeno")).toBeInTheDocument();
    expect(screen.getByText("Sensores activos")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-scatter-chart")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-xaxis")).toHaveAttribute("data-datakey", "temp");
    expect(screen.getByTestId("recharts-xaxis")).toHaveAttribute("data-name", "Temperatura (°C)");
    expect(screen.getByTestId("recharts-yaxis")).toHaveAttribute("data-datakey", "oxygen");
    expect(screen.getByTestId("recharts-yaxis")).toHaveAttribute("data-name", "Oxígeno (mg/L)");
    expect(screen.getByTestId("recharts-zaxis")).toHaveAttribute("data-datakey", "size");
    expect(screen.getByTestId("recharts-scatter")).toHaveAttribute("data-points-count", "2");

    const cells = screen.getAllByTestId("recharts-cell");
    expect(cells).toHaveLength(2);
    expect(cells[0]).toHaveAttribute("data-fill", "#22c55e");
    expect(cells[1]).toHaveAttribute("data-fill", "#ef4444");
  });

  it("falls back to default or color prop when colorKey is omitted", () => {
    render(
      <ScatterChartWidget
        title="Dispersión simple"
        data={sampleData}
        xKey="temp"
        yKey="oxygen"
        color="#3b82f6"
      />
    );

    const cells = screen.getAllByTestId("recharts-cell");
    expect(cells[0]).toHaveAttribute("data-fill", "#3b82f6");
    expect(cells[1]).toHaveAttribute("data-fill", "#3b82f6");
  });

  it("triggers onPointClick with the clicked point when a scatter point is clicked", () => {
    const onPointClick = vi.fn();

    render(
      <ScatterChartWidget
        title="Puntos interactivos"
        data={sampleData}
        xKey="temp"
        yKey="oxygen"
        onPointClick={onPointClick}
      />
    );

    fireEvent.click(screen.getByTestId("scatter-point-1"));
    expect(onPointClick).toHaveBeenCalledTimes(1);
    expect(onPointClick).toHaveBeenCalledWith(sampleData[1]);
  });
});
