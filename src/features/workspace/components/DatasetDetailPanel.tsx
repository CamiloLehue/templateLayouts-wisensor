import { useCallback, useEffect, useState } from "react";
import { IconDownload, IconHexagonPlus, IconMapPin, IconRefresh, IconRoute, IconTrash } from "@tabler/icons-react";
import { useNavigate } from "react-router";
import { Alert, Button, Input } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtNum } from "@/utils/format";
import { useWorkspaceDatasetDetail, useWorkspaceMutations } from "../hooks/useWorkspace";
import { workspaceService } from "../services/workspace.service";
import type { WorkspaceRowsResponse } from "../types/workspace.types";

const SEMANTIC_LABELS: Record<string, string> = {
  lat: "latitud",
  lon: "longitud",
  time: "tiempo",
  entity: "entidad/track",
  key: "clave",
  speed: "velocidad",
  heading: "rumbo",
  altitude: "altitud",
  site: "sitio/origen",
  ip: "IP",
  email: "email",
  wkt: "WKT",
  geojson: "GeoJSON",
  latlon_text: "lat,lon texto",
  vertices: "polígono (vértices)",
  epoch_s: "epoch s",
  epoch_ms: "epoch ms",
  time_text: "fecha texto",
};

type DetailTab = "data" | "profile" | "export";

export interface DatasetDetailPanelProps {
  name: string;
  canMutate: boolean;
  onDropped: () => void;
  onOpenZonesFromDataset: (datasetName: string) => void;
}

/** Dataset inspector: SQL WHERE data preview, semantic column profiler, blob export, and cross-module actions. */
export function DatasetDetailPanel({
  name,
  canMutate,
  onDropped,
  onOpenZonesFromDataset,
}: DatasetDetailPanelProps) {
  const navigate = useNavigate();
  const detailQuery = useWorkspaceDatasetDetail(name);
  const { reprofile, drop } = useWorkspaceMutations();

  const [tab, setTab] = useState<DetailTab>("data");
  const [where, setWhere] = useState("");
  const [offset, setOffset] = useState(0);
  const [rowsData, setRowsData] = useState<WorkspaceRowsResponse | null>(null);
  const [rowsBusy, setRowsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const loadRows = useCallback(
    async (nextOffset: number, nextWhere: string) => {
      setRowsBusy(true);
      setError(null);
      try {
        const res = await workspaceService.getDatasetRows(name, {
          limit: 200,
          offset: nextOffset,
          where: nextWhere.trim() || undefined,
        });
        setRowsData(res);
      } catch (err) {
        setError(getErrorMessage(err, "No se pudieron cargar filas"));
      } finally {
        setRowsBusy(false);
      }
    },
    [name],
  );

  useEffect(() => {
    void loadRows(offset, where);
  }, [name, offset, loadRows]); // eslint-disable-line react-hooks/exhaustive-deps

  if (detailQuery.isLoading && !detailQuery.data) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
        Abriendo dataset {name}…
      </div>
    );
  }

  if (detailQuery.isError && !detailQuery.data) {
    return (
      <Alert variant="error">
        {getErrorMessage(detailQuery.error, `No se pudo abrir ${name}`)}
      </Alert>
    );
  }

  const d = detailQuery.data;
  if (!d) return null;

  const prof = d.profile ?? {};
  const sug = prof.suggested ?? d.suggested ?? {};
  const hasGeo = Boolean(sug.lat && sug.lon);
  const hasZoneGeom = (prof.columns ?? []).some((c) =>
    (c.semantic ?? []).some((s) => s === "vertices" || s === "geojson" || s === "wkt"),
  );

  const dynamicCols: TableColumn<Record<string, unknown>>[] = (
    rowsData?.columns ?? []
  ).map((key) => ({
    key,
    header: key,
    render: (val) => (
      <span className="font-mono text-[11px]">
        {val == null ? "—" : typeof val === "object" ? JSON.stringify(val) : String(val)}
      </span>
    ),
  }));

  const handleExport = async (fmt: "json" | "csv" | "parquet" | "geojson") => {
    setExporting(fmt);
    setError(null);
    try {
      await workspaceService.downloadExport(name, fmt, where.trim() || undefined);
    } catch (err) {
      setError(getErrorMessage(err, `Error exportando ${fmt.toUpperCase()}`));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-foreground p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-base font-bold text-primary">{name}</h2>
            <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
              {fmtNum(d.rows ?? 0)} filas
            </span>
            <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-secondary">
              {(d.columns ?? []).length} columnas
            </span>
            {d.source?.connection && (
              <span className="rounded border border-border bg-background px-2 py-0.5 text-[11px] text-secondary">
                origen: {d.source.connection} · {d.source.object}
              </span>
            )}
            {d.source?.op && (
              <span className="rounded border border-border bg-background px-2 py-0.5 text-[11px] text-secondary">
                derivado: {d.source.op}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-secondary">
            <span>Detección automática:</span>
            {Object.entries(sug)
              .filter(([, v]) => Boolean(v))
              .map(([k, v]) => (
                <span
                  key={k}
                  className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-primary"
                >
                  {SEMANTIC_LABELS[k] || k}: {v}
                </span>
              ))}
            <span>· importado {fmtDate(d.imported_at)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasGeo && (
            <>
              <Button
                type="button"
                size="sm"
                variant="solid"
                leftIcon={<IconMapPin size={13} />}
                onClick={() => navigate(`/analisis-zonas?dataset=${encodeURIComponent(name)}`)}
              >
                Analizar por zonas
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconRoute size={13} />}
                onClick={() => navigate(`/tracks?dataset=${encodeURIComponent(name)}`)}
              >
                Tracks
              </Button>
            </>
          )}
          {hasZoneGeom && canMutate && (
            <Button
              type="button"
              size="sm"
              variant="solid"
              leftIcon={<IconHexagonPlus size={13} />}
              onClick={() => onOpenZonesFromDataset(name)}
            >
              Crear zonas desde este dataset
            </Button>
          )}
          {canMutate && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconRefresh size={13} />}
                isLoading={reprofile.isPending}
                onClick={() => void reprofile.mutateAsync(name)}
              >
                Re-perfilar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (window.confirm(`¿Eliminar dataset ${name}?`)) {
                    void drop.mutateAsync(name).then(() => onDropped());
                  }
                }}
              >
                <IconTrash size={13} />
              </Button>
            </>
          )}
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            ["data", "Datos"],
            ["profile", "Perfil de columnas"],
            ["export", "Exportar"],
          ] as const
        ).map(([k, lbl]) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={tab === k ? "solid" : "outline"}
            onClick={() => setTab(k)}
          >
            {lbl}
          </Button>
        ))}
      </div>

      {tab === "data" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[220px] flex-1">
              <Input
                value={where}
                onChange={(e) => setWhere(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setOffset(0);
                    void loadRows(0, where);
                  }
                }}
                placeholder="Filtro SQL (WHERE)… ej: speed > 20 AND track_key LIKE 'TRK-%'"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={rowsBusy}
              onClick={() => {
                setOffset(0);
                void loadRows(0, where);
              }}
            >
              Filtrar
            </Button>
            {rowsData && (
              <span className="text-xs text-secondary">
                {fmtNum(offset + 1)}–{fmtNum(Math.min(offset + 200, rowsData.total))} de{" "}
                {fmtNum(rowsData.total)}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - 200))}
            >
              Anterior
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!rowsData || offset + 200 >= rowsData.total}
              onClick={() => setOffset(offset + 200)}
            >
              Siguiente
            </Button>
          </div>

          {rowsData && (
            <DataTableWidget
              data={rowsData.rows}
              columns={dynamicCols}
              pageSize={20}
            />
          )}
        </div>
      )}

      {tab === "profile" && (
        <DataTableWidget
          data={prof.columns ?? []}
          pageSize={20}
          columns={[
            { key: "name", header: "Columna" },
            { key: "type", header: "Tipo" },
            {
              key: "semantic",
              header: "Semántica",
              render: (v) =>
                ((v as string[] | undefined) ?? [])
                  .map((s) => SEMANTIC_LABELS[s] || s)
                  .join(", ") || "—",
            },
            {
              key: "non_null",
              header: "No nulos",
              render: (v) => fmtNum(v as number | null),
            },
            {
              key: "nulls",
              header: "Nulos",
              render: (v) => fmtNum(v as number | null),
            },
            {
              key: "distinct",
              header: "Distintos",
              render: (v) => fmtNum(v as number | null),
            },
            {
              key: "samples",
              header: "Ejemplos",
              render: (v) => ((v as string[] | undefined) ?? []).join(" | "),
            },
          ]}
        />
      )}

      {tab === "export" && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["json", "csv", "parquet", ...(hasGeo ? ["geojson" as const] : [])] as const).map(
            (fmt) => (
              <Button
                key={fmt}
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconDownload size={14} />}
                isLoading={exporting === fmt}
                onClick={() => void handleExport(fmt)}
              >
                Descargar {fmt.toUpperCase()}
              </Button>
            ),
          )}
          <span className="text-secondary">
            Aplica filtro actual: {where.trim() || "(sin filtro)"}
          </span>
        </div>
      )}
    </div>
  );
}
