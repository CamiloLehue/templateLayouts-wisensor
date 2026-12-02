import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DataTableWidget } from "../table/DataTableWidget";
import type { TableColumn } from "../types/widget.types";

interface SampleRow {
  id: string;
  name: string;
  count: number;
}

const columns: TableColumn<SampleRow>[] = [
  { key: "id", header: "ID" },
  { key: "name", header: "Nombre" },
  { key: "count", header: "Conteo" },
];

const sampleRows: SampleRow[] = [
  { id: "r-1", name: "Track Alpha", count: 12 },
  { id: "r-2", name: "Track Beta", count: 25 },
  { id: "r-3", name: "Track Gamma", count: 7 },
];

describe("DataTableWidget", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders rows without cursor-pointer when onRowClick is omitted", () => {
    render(
      <DataTableWidget
        title="Tracks"
        data={sampleRows}
        columns={columns}
      />,
    );

    const firstCell = screen.getByText("Track Alpha");
    const row = firstCell.closest("tr");
    expect(row).not.toBeNull();
    expect(row?.className).not.toContain("cursor-pointer");
    expect(row?.className).not.toContain("bg-accent/70");
  });

  it("applies cursor-pointer and invokes onRowClick on click and Enter key", () => {
    const onRowClick = vi.fn();

    render(
      <DataTableWidget
        title="Tracks"
        data={sampleRows}
        columns={columns}
        rowKey={(row) => row.id}
        onRowClick={onRowClick}
      />,
    );

    const betaRow = screen.getByText("Track Beta").closest("tr")!;
    expect(betaRow.className).toContain("cursor-pointer");

    fireEvent.click(betaRow);
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onRowClick).toHaveBeenLastCalledWith(sampleRows[1]);

    fireEvent.keyDown(betaRow, { key: "Enter" });
    expect(onRowClick).toHaveBeenCalledTimes(2);
    expect(onRowClick).toHaveBeenLastCalledWith(sampleRows[1]);

    fireEvent.keyDown(betaRow, { key: "Escape" });
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("highlights only the row matching selectedKey via rowKey with bg-accent/70", () => {
    render(
      <DataTableWidget
        title="Tracks"
        data={sampleRows}
        columns={columns}
        rowKey={(row) => row.id}
        selectedKey="r-2"
        onRowClick={vi.fn()}
      />,
    );

    const alphaRow = screen.getByText("Track Alpha").closest("tr")!;
    const betaRow = screen.getByText("Track Beta").closest("tr")!;
    const gammaRow = screen.getByText("Track Gamma").closest("tr")!;

    expect(alphaRow.className).not.toContain("bg-accent/70");
    expect(betaRow.className).toContain("bg-accent/70");
    expect(gammaRow.className).not.toContain("bg-accent/70");
  });

  it("does not highlight any row when selectedKey is null", () => {
    render(
      <DataTableWidget
        title="Tracks"
        data={sampleRows}
        columns={columns}
        rowKey={(row) => row.id}
        selectedKey={null}
      />,
    );

    for (const item of sampleRows) {
      const row = screen.getByText(item.name).closest("tr")!;
      expect(row.className).not.toContain("bg-accent/70");
    }
  });

  it("clamps page when data shrinks after navigating past page 1 and preserves global index in rowKey", () => {
    const fourRows: SampleRow[] = [
      ...sampleRows,
      { id: "r-4", name: "Track Delta", count: 40 },
    ];
    const seenIndices: number[] = [];

    const { rerender } = render(
      <DataTableWidget
        title="Tracks"
        data={fourRows}
        columns={columns}
        pageSize={2}
        rowKey={(row, idx) => {
          seenIndices.push(idx);
          return row.id;
        }}
      />,
    );

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByText("Track Delta")).toBeInTheDocument();
    expect(seenIndices.slice(-2)).toEqual([2, 3]);

    // Shrink dataset to 1 row: must clamp back to valid row instead of showing "Sin datos"
    rerender(
      <DataTableWidget
        title="Tracks"
        data={[fourRows[0]]}
        columns={columns}
        pageSize={2}
        rowKey={(row, idx) => {
          seenIndices.push(idx);
          return row.id;
        }}
      />,
    );

    expect(screen.queryByText("Sin datos")).not.toBeInTheDocument();
    expect(screen.getByText("Track Alpha")).toBeInTheDocument();

    // Expand back to 4 rows: internal page does not exceed bounds (shows valid rows & indicator)
    rerender(
      <DataTableWidget
        title="Tracks"
        data={fourRows}
        columns={columns}
        pageSize={2}
        rowKey={(row) => row.id}
      />,
    );
    expect(screen.queryByText("Sin datos")).not.toBeInTheDocument();
  });

  it("sorts nullable columns consistently without breaking strict weak ordering", () => {
    interface NullableRow {
      id: string;
      speed: number | null | undefined;
    }
    const nullableCols: TableColumn<NullableRow>[] = [
      { key: "id", header: "ID" },
      { key: "speed", header: "Velocidad" },
    ];
    const rows: NullableRow[] = [
      { id: "n1", speed: 15 },
      { id: "n2", speed: null },
      { id: "n3", speed: 3 },
      { id: "n4", speed: undefined },
    ];

    render(
      <DataTableWidget
        title="Nullable"
        data={rows}
        columns={nullableCols}
        rowKey={(r) => r.id}
      />,
    );

    fireEvent.click(screen.getByText("Velocidad"));
    const ascIds = screen
      .getAllByRole("row")
      .slice(1)
      .map((tr) => tr.querySelector("td")?.textContent);
    expect(ascIds.slice(0, 2)).toEqual(["n3", "n1"]);

    fireEvent.click(screen.getByText("Velocidad"));
    const descIds = screen
      .getAllByRole("row")
      .slice(1)
      .map((tr) => tr.querySelector("td")?.textContent);
    expect(descIds.slice(0, 2)).toEqual(["n1", "n3"]);
  });
});
