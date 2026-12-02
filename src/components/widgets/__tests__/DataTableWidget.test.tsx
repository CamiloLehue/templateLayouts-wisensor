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
});
