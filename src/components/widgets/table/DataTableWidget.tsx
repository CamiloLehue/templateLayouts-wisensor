import { useMemo, useState } from "react";
import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconChevronDown,
} from "@tabler/icons-react";
import { WidgetContainer } from "../base/WidgetContainer";
import type { DataTableWidgetProps, TableColumn } from "../types";

/**
 * Widget de tabla de datos con paginación y orden de columnas.
 *
 * @example
 * <DataTableWidget
 *   title="Dispositivos"
 *   data={devices}
 *   columns={[
 *     { key: "nombre", header: "Nombre" },
 *     { key: "estado", header: "Estado", render: (v) => <Badge>{v}</Badge> },
 *     { key: "ip", header: "IP" },
 *   ]}
 *   pageSize={8}
 *   striped
 *   gridPosition={{ colSpan: 12 }}
 * />
 */
export function DataTableWidget<T extends object>({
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
  columns,
  pageSize = 8,
  striped = true,
  hoverable = true,
  compact = false,
  onRowClick,
  rowKey,
  selectedKey,
}: DataTableWidgetProps<T>) {
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState<keyof T | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // ─── Ordenar ─────────────────────────────────────────────────────────────
  const sorted = useMemo(
    () =>
      sortKey
        ? [...data].sort((a, b) => {
            const av = a[sortKey];
            const bv = b[sortKey];
            if (av == null && bv == null) return 0;
            if (av == null) return 1;
            if (bv == null) return -1;
            if (av === bv) return 0;
            const cmp =
              typeof av === "number" && typeof bv === "number"
                ? av - bv
                : String(av).localeCompare(String(bv), undefined, { numeric: true });
            return sortDir === "asc" ? cmp : -cmp;
          })
        : data,
    [data, sortDir, sortKey],
  );

  // ─── Paginar ─────────────────────────────────────────────────────────────
  const total = sorted.length;
  const pages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  const safePage = pageSize > 0 ? Math.min(page, pages - 1) : 0;
  const visible =
    pageSize > 0
      ? sorted.slice(safePage * pageSize, (safePage + 1) * pageSize)
      : sorted;

  const handleSort = (col: TableColumn<T>) => {
    if (col.key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col.key);
      setSortDir("asc");
    }
    setPage(0);
  };

  const cellPad = compact ? "px-3 py-1.5" : "px-4 py-2.5";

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
      <div className="overflow-x-auto -mx-4 -my-4">
        <table className="w-full text-sm text-left">
          {/* ── Head ──────────────────────────────────────────────────── */}
          <thead>
            <tr className="border-b border-border bg-card">
              {columns.map((col) => (
                <th
                  key={String(col.key)}
                  className={[
                    cellPad,
                    "text-xs font-semibold text-foreground-100 uppercase tracking-wide whitespace-nowrap",
                    "cursor-pointer select-none hover:text-primary transition-colors",
                  ].join(" ")}
                  style={{ width: col.width }}
                  onClick={() => handleSort(col)}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {sortKey === col.key ? (
                      sortDir === "asc" ? (
                        <IconChevronUp size={12} />
                      ) : (
                        <IconChevronDown size={12} />
                      )
                    ) : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>

          {/* ── Body ──────────────────────────────────────────────────── */}
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-contrast-100 text-sm"
                >
                  Sin datos
                </td>
              </tr>
            ) : (
              visible.map((row, ri) => {
                const globalIndex = pageSize > 0 ? safePage * pageSize + ri : ri;
                const key = rowKey ? rowKey(row, globalIndex) : globalIndex;
                const isSelected =
                  selectedKey != null && key === selectedKey;

                return (
                  <tr
                    key={key}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-selected={isSelected || undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              onRowClick(row);
                            }
                          }
                        : undefined
                    }
                    className={[
                      "border-b border-border/50 transition-colors",
                      isSelected
                        ? "bg-accent/70"
                        : striped && ri % 2 === 1
                          ? "bg-card/40"
                          : "",
                      hoverable ? "hover:bg-accent" : "",
                      onRowClick ? "cursor-pointer" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {columns.map((col) => (
                      <td
                        key={String(col.key)}
                        className={`${cellPad} text-secondary`}
                      >
                        {col.render
                          ? col.render(row[col.key], row)
                          : String(row[col.key] ?? "")}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Paginación ────────────────────────────────────────────────────── */}
      {pageSize > 0 && pages > 1 && (
        <div className="flex items-center justify-between mt-3 text-xs text-contrast-100">
          <span>
            {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, total)} de{" "}
            {total}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Página anterior"
              disabled={safePage === 0}
              onClick={() => setPage(Math.max(0, safePage - 1))}
              className="p-1 rounded hover:bg-card disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <IconChevronLeft size={14} />
            </button>
            <span>
              {safePage + 1} / {pages}
            </span>
            <button
              type="button"
              aria-label="Página siguiente"
              disabled={safePage >= pages - 1}
              onClick={() => setPage(Math.min(pages - 1, safePage + 1))}
              className="p-1 rounded hover:bg-card disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <IconChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </WidgetContainer>
  );
}
