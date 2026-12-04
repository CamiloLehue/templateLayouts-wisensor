import { useState, type ChangeEvent } from "react";
import { IconDatabase, IconTerminal2, IconUpload } from "@tabler/icons-react";
import { useSearchParams } from "react-router";
import { Alert, Button, Input } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { DatasetDetailPanel } from "../components/DatasetDetailPanel";
import { ZonesFromDatasetModal } from "../components/ZonesFromDatasetModal";
import { useWorkspaceDatasets, useWorkspaceMutations } from "../hooks/useWorkspace";
import { workspaceService } from "../services/workspace.service";
import type { WorkspaceSqlResponse } from "../types/workspace.types";

/**
 * DuckDB analytical workspace (`/workspace`):
 * Upload CSV/JSON/GeoJSON/Parquet files, inspect semantic profiles, export blobs, and run DuckDB SQL queries.
 */
export default function WorkspacePage() {
  const { canMutate } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDataset = searchParams.get("dataset");

  const datasetsQuery = useWorkspaceDatasets();
  const { upload, saveSql } = useWorkspaceMutations();

  const datasets = datasetsQuery.data ?? [];
  const [sqlDraft, setSqlDraft] = useState<string | null>(null);
  const effectiveSql =
    sqlDraft ??
    (datasets[0] ? `SELECT * FROM ${datasets[0].name} LIMIT 100` : "");
  const [sqlResult, setSqlResult] = useState<WorkspaceSqlResponse | null>(null);
  const [sqlBusy, setSqlBusy] = useState(false);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [saveName, setSaveName] = useState("");
  const [zonesModalDataset, setZonesModalDataset] = useState<string | null>(null);

  const selectDataset = (name: string | null) => {
    const sp = new URLSearchParams(searchParams);
    if (name) sp.set("dataset", name);
    else sp.delete("dataset");
    setSearchParams(sp, { replace: true });
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const created = await upload.mutateAsync({ file });
      selectDataset(created.name);
    } catch {
      // Mutation onError already surfaces feedback toast
    }
  };

  const runSql = async () => {
    if (!effectiveSql.trim()) return;
    setSqlBusy(true);
    setSqlError(null);
    try {
      const r = await workspaceService.runSql(effectiveSql, 2000);
      setSqlResult(r);
    } catch (err) {
      setSqlError(getErrorMessage(err, "Error ejecutando consulta DuckDB SQL"));
    } finally {
      setSqlBusy(false);
    }
  };

  const handleSaveSql = async () => {
    if (!saveName.trim() || !effectiveSql.trim()) return;
    try {
      const created = await saveSql.mutateAsync({
        name: saveName.trim(),
        sql: effectiveSql,
      });
      setSaveName("");
      selectDataset(created.name);
    } catch {
      // Mutation onError already surfaces feedback toast
    }
  };

  const sqlColumns: TableColumn<Record<string, unknown>>[] = (
    sqlResult?.columns ?? []
  ).map((key) => ({
    key,
    header: key,
    render: (val) => (
      <span className="font-mono text-[11px]">
        {val == null ? "—" : typeof val === "object" ? JSON.stringify(val) : String(val)}
      </span>
    ),
  }));

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">Workspace analítico local</h1>
          <p className="text-xs text-secondary">
            Datasets columnares locales en DuckDB: sube archivos, inspecciona perfiles semánticos y cruza fuentes con SQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canMutate && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-primary hover:bg-foreground">
              <IconUpload size={14} />
              <span>
                {upload.isPending
                  ? "Importando…"
                  : "Subir archivo (CSV, JSON, GeoJSON, Parquet)"}
              </span>
              <input
                type="file"
                accept=".csv,.tsv,.json,.geojson,.ndjson,.jsonl,.parquet"
                onChange={(e) => void handleFileUpload(e)}
                disabled={upload.isPending}
                className="hidden"
              />
            </label>
          )}
          <Button
            type="button"
            size="sm"
            variant={!selectedDataset ? "solid" : "outline"}
            leftIcon={<IconTerminal2 size={14} />}
            onClick={() => selectDataset(null)}
          >
            Consola SQL
          </Button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="max-h-[75vh] space-y-2 overflow-auto rounded-xl border border-border bg-foreground p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <IconDatabase size={14} />
            <span>Datasets ({datasets.length})</span>
          </div>

          {datasetsQuery.isError && (
            <Alert variant="error">
              {getErrorMessage(datasetsQuery.error, "Error cargando datasets")}
            </Alert>
          )}

          <div className="space-y-1.5">
            {datasets.map((d) => {
              const active = selectedDataset === d.name;
              return (
                <button
                  key={d.name}
                  type="button"
                  onClick={() => selectDataset(d.name)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs transition ${
                    active
                      ? "border-blue-500/60 bg-blue-500/15"
                      : "border-border/60 bg-background/60 hover:bg-background"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="truncate font-mono text-primary">{d.name}</strong>
                    <span className="shrink-0 font-mono text-[11px] text-secondary">
                      {fmtNum(d.rows ?? 0)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-secondary">
                    {d.source?.connection
                      ? `${d.source.connection} (${d.source.engine})`
                      : d.source?.type === "file"
                        ? `archivo ${d.source.filename}`
                        : d.source?.op
                          ? `derivado · ${d.source.op}`
                          : d.source?.type || "tabla"}
                    {d.suggested?.lat ? " · geo" : ""}
                    {d.suggested?.time ? " · tiempo" : ""}
                    {d.suggested?.entity ? " · entidad" : ""}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        <main className="min-w-0 space-y-4">
          {selectedDataset ? (
            <DatasetDetailPanel
              key={selectedDataset}
              name={selectedDataset}
              canMutate={canMutate}
              onDropped={() => selectDataset(null)}
              onOpenZonesFromDataset={(dsName) => setZonesModalDataset(dsName)}
            />
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-foreground p-4">
              <div>
                <h2 className="text-sm font-semibold text-primary">
                  Consola SQL (DuckDB)
                </h2>
                <p className="text-xs text-secondary">
                  Cruce datasets locales con <code className="font-mono">JOIN</code>, ventanas, JSON y expresiones regulares.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-secondary">
                  Consultas rápidas:
                </span>
                {[
                  {
                    label: "Últimos tracks por centro",
                    sql: "SELECT codigo_centro, COUNT(*) AS tracks FROM rt_tracks GROUP BY codigo_centro ORDER BY tracks DESC LIMIT 20",
                  },
                  {
                    label: "Últimos tracks detectados",
                    sql: "SELECT * FROM rt_tracks ORDER BY fechaDate DESC LIMIT 50",
                  },
                  {
                    label: "Resumen por clase fuente",
                    sql: "SELECT clase_fuente, COUNT(*) AS n FROM rt_tracks GROUP BY clase_fuente ORDER BY n DESC",
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setSqlDraft(preset.sql)}
                    className="rounded-md border border-border bg-background/80 px-2 py-1 text-[11px] text-secondary transition-colors hover:border-brand-100/60 hover:text-primary"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {sqlError && <Alert variant="error">{sqlError}</Alert>}

              <textarea
                rows={7}
                value={effectiveSql}
                onChange={(e) => setSqlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    void runSql();
                  }
                }}
                placeholder="SELECT * FROM rt_tracks LIMIT 100"
                className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-primary"
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="solid"
                  disabled={!effectiveSql.trim() || sqlBusy}
                  isLoading={sqlBusy}
                  onClick={() => void runSql()}
                >
                  Ejecutar (Ctrl+Enter)
                </Button>

                {canMutate && (
                  <>
                    <div className="w-56">
                      <Input
                        value={saveName}
                        onChange={(e) => setSaveName(e.target.value)}
                        placeholder="nombre para guardar resultado"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!saveName.trim() || !effectiveSql.trim() || saveSql.isPending}
                      isLoading={saveSql.isPending}
                      onClick={() => void handleSaveSql()}
                    >
                      Guardar como dataset
                    </Button>
                  </>
                )}

                {sqlResult && (
                  <span className="text-xs text-secondary">
                    {fmtNum(sqlResult.rows.length)} filas
                    {sqlResult.truncated ? " (truncado)" : ""}
                  </span>
                )}
              </div>

              {sqlResult && (
                <DataTableWidget
                  data={sqlResult.rows}
                  columns={sqlColumns}
                  pageSize={20}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {zonesModalDataset !== null && (
        <ZonesFromDatasetModal
          key={zonesModalDataset}
          open
          initialDataset={zonesModalDataset}
          onClose={() => setZonesModalDataset(null)}
        />
      )}
    </div>
  );
}
