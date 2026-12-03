import { useEffect, useState } from "react";
import { IconCopy, IconDatabaseImport, IconSitemap } from "@tabler/icons-react";
import { Alert, Button, Input } from "@/components/ui";
import { DataTableWidget, type TableColumn } from "@/components/widgets";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtNum } from "@/utils/format";
import { sourcesService } from "../services/sources.service";
import type {
  ConnectionRecord,
  ExplorerObjectDescription,
  ExplorerObjectItem,
  ExplorerQueryResult,
  JobPreset,
  SchemaMapResponse,
} from "../types/sources.types";

export interface ExplorerTabProps {
  connections: ConnectionRecord[];
  selectedConnectionId: string;
  canMutate: boolean;
  onSelectConnection: (connId: string) => void;
  onLaunchJob: (preset: JobPreset) => void;
  onOpenConnections: () => void;
}

type ExplorerViewTab = "data" | "schema" | "sql";

/** Live database object browser with preview, schema/FKs/indexes, ad-hoc SQL, and job launch. */
export function ExplorerTab({
  connections,
  selectedConnectionId,
  canMutate,
  onSelectConnection,
  onLaunchJob,
  onOpenConnections,
}: ExplorerTabProps) {
  const [namespaces, setNamespaces] = useState<string[]>([]);
  const [ns, setNs] = useState("");
  const [objects, setObjects] = useState<ExplorerObjectItem[]>([]);
  const [filter, setFilter] = useState("");
  const [selectedObj, setSelectedObj] = useState<ExplorerObjectItem | null>(null);
  const [desc, setDesc] = useState<ExplorerObjectDescription | null>(null);
  const [preview, setPreview] = useState<ExplorerQueryResult | null>(null);
  const [schemaMap, setSchemaMap] = useState<SchemaMapResponse | null>(null);
  const [viewTab, setViewTab] = useState<ExplorerViewTab>("data");
  const [sql, setSql] = useState("");
  const [sqlResult, setSqlResult] = useState<ExplorerQueryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [loadedNsConn, setLoadedNsConn] = useState("");
  const conn = connections.find((c) => c.id === selectedConnectionId);

  useEffect(() => {
    if (!selectedConnectionId) return;

    let active = true;
    sourcesService
      .getNamespaces(selectedConnectionId)
      .then((res) => {
        if (!active) return;
        const nextNs = res.default ?? res.namespaces?.[0] ?? "";
        setNamespaces(res.namespaces ?? []);
        setNs(nextNs);
        setLoadedNsConn(selectedConnectionId);
      })
      .catch((err) => {
        if (active) {
          setNamespaces([]);
          setNs("");
          setLoadedNsConn(selectedConnectionId);
          setError(getErrorMessage(err, "No se pudieron listar namespaces"));
        }
      });
    return () => {
      active = false;
    };
  }, [selectedConnectionId]);

  useEffect(() => {
    if (!selectedConnectionId || loadedNsConn !== selectedConnectionId) return;
    let active = true;
    sourcesService
      .listObjects(selectedConnectionId, ns || undefined)
      .then((list) => {
        if (active) {
          setError(null);
          setObjects(list);
        }
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "Error cargando objetos"));
      });
    return () => {
      active = false;
    };
  }, [selectedConnectionId, loadedNsConn, ns]);

  const handleConnectionChange = (nextConnId: string) => {
    setNamespaces([]);
    setNs("");
    setLoadedNsConn("");
    setObjects([]);
    setSelectedObj(null);
    setDesc(null);
    setPreview(null);
    setSchemaMap(null);
    setSqlResult(null);
    setError(null);
    onSelectConnection(nextConnId);
  };

  const handleNsChange = (nextNs: string) => {
    setNs(nextNs);
    setObjects([]);
    setSelectedObj(null);
    setDesc(null);
    setPreview(null);
    setSchemaMap(null);
    setSqlResult(null);
  };

  const openObject = async (obj: ExplorerObjectItem) => {
    setSelectedObj(obj);
    setViewTab("data");
    setBusy(true);
    setError(null);
    try {
      const [d, p] = await Promise.all([
        sourcesService.describeObject(selectedConnectionId, obj.name, ns || undefined, false),
        sourcesService.previewObject(selectedConnectionId, obj.name, ns || undefined, 100),
      ]);
      setDesc(d);
      setPreview(p);
      if (conn?.engine !== "mongodb") {
        const prefix = ns && conn?.engine !== "sqlite" ? `${ns}.` : "";
        setSql(`SELECT * FROM ${prefix}${obj.name} LIMIT 100`);
      }
    } catch (err) {
      setError(getErrorMessage(err, `Error leyendo ${obj.name}`));
    } finally {
      setBusy(false);
    }
  };

  const countExactRows = async () => {
    if (!selectedObj) return;
    setBusy(true);
    setError(null);
    try {
      const d = await sourcesService.describeObject(
        selectedConnectionId,
        selectedObj.name,
        ns || undefined,
        true,
      );
      setDesc(d);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo contar filas"));
    } finally {
      setBusy(false);
    }
  };

  const loadSchemaMap = async () => {
    setBusy(true);
    setError(null);
    try {
      const m = await sourcesService.getSchemaMap(selectedConnectionId, ns || undefined);
      setSchemaMap(m);
      setSelectedObj(null);
    } catch (err) {
      setError(getErrorMessage(err, "Error cargando mapa de esquema"));
    } finally {
      setBusy(false);
    }
  };

  const runSql = async () => {
    if (!sql.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await sourcesService.runConnectionQuery(selectedConnectionId, sql, 1000);
      setSqlResult(r);
    } catch (err) {
      setError(getErrorMessage(err, "Error ejecutando SQL en el origen"));
    } finally {
      setBusy(false);
    }
  };

  const buildDynamicCols = (cols: string[]): TableColumn<Record<string, unknown>>[] =>
    cols.map((key) => ({
      key,
      header: key,
      render: (val) => (
        <span className="font-mono text-[11px]">
          {val == null ? "—" : typeof val === "object" ? JSON.stringify(val) : String(val)}
        </span>
      ),
    }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-foreground p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Conexión a explorar"
            value={selectedConnectionId}
            onChange={(e) => handleConnectionChange(e.target.value)}
            className="min-w-[230px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-primary"
          >
            <option value="">— seleccionar conexión —</option>
            {connections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.engine})
              </option>
            ))}
          </select>

          {namespaces.length > 0 && (
            <select
              aria-label="Namespace"
              value={ns}
              onChange={(e) => handleNsChange(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-primary"
            >
              {namespaces.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </div>

        {selectedConnectionId && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconSitemap size={14} />}
              disabled={busy}
              onClick={() => void loadSchemaMap()}
            >
              Mapa de esquema
            </Button>
            {canMutate && (
              <Button
                type="button"
                size="sm"
                variant="solid"
                leftIcon={<IconCopy size={14} />}
                onClick={() =>
                  onLaunchJob({
                    kind: "clone",
                    source: selectedConnectionId,
                    namespace: ns || undefined,
                  })
                }
              >
                Clonar base
              </Button>
            )}
          </div>
        )}
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {!selectedConnectionId ? (
        <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
          <p>Selecciona una conexión para explorar tablas, colecciones y consultas en vivo.</p>
          {connections.length === 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={onOpenConnections}
            >
              Ir a Conexiones
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="max-h-[70vh] space-y-2 overflow-auto rounded-xl border border-border bg-foreground p-3">
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrar objetos…"
            />
            <p className="text-[11px] font-medium text-secondary">
              {ns || "(por defecto)"} · {objects.length}
            </p>
            <div className="space-y-1">
              {objects
                .filter((o) => o.name.toLowerCase().includes(filter.toLowerCase()))
                .map((o) => {
                  const active = selectedObj?.name === o.name;
                  return (
                    <button
                      key={o.name}
                      type="button"
                      onClick={() => void openObject(o)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                        active
                          ? "border-blue-500/60 bg-blue-500/15 text-primary"
                          : "border-transparent bg-background/40 text-secondary hover:bg-background"
                      }`}
                    >
                      <span className="truncate font-mono">{o.name}</span>
                      <span className="ml-2 shrink-0 text-[10px] opacity-75">
                        {o.rows_estimate != null ? fmtNum(o.rows_estimate) : o.type}
                      </span>
                    </button>
                  );
                })}
            </div>
          </aside>

          <div className="min-w-0 space-y-4">
            {schemaMap && !selectedObj && (
              <DataTableWidget
                title="Mapa de esquema y claves foráneas"
                data={schemaMap.tables}
                pageSize={12}
                columns={[
                  { key: "name", header: "Tabla" },
                  { key: "type", header: "Tipo" },
                  {
                    key: "rows_estimate",
                    header: "Filas est.",
                    render: (v) => fmtNum(v as number | null),
                  },
                  { key: "columns", header: "Columnas" },
                  {
                    key: "primary_key",
                    header: "PK",
                    render: (v) => ((v as string[] | undefined) ?? []).join(", ") || "—",
                  },
                  {
                    key: "foreign_keys",
                    header: "Relaciones (FK)",
                    render: (v) =>
                      ((v as SchemaMapResponse["tables"][number]["foreign_keys"]) ?? [])
                        .map((f) => `${f.columns.join(",")} → ${f.ref_table}`)
                        .join(" | ") || "—",
                  },
                ]}
              />
            )}

            {selectedObj && (
              <div className="space-y-3 rounded-xl border border-border bg-foreground p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-mono text-sm font-semibold text-primary">
                      {selectedObj.name}
                    </h3>
                    <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-secondary">
                      {selectedObj.type}
                    </span>
                    {desc?.row_count != null ? (
                      <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[11px] text-cyan-700 dark:text-cyan-300">
                        {fmtNum(desc.row_count)} filas
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void countExactRows()}
                      >
                        Contar filas
                      </Button>
                    )}
                  </div>

                  {canMutate && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="solid"
                        leftIcon={<IconDatabaseImport size={13} />}
                        onClick={() =>
                          onLaunchJob({
                            kind: "import",
                            source: selectedConnectionId,
                            namespace: ns || undefined,
                            objects: [selectedObj.name],
                          })
                        }
                      >
                        Importar al workspace
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onLaunchJob({
                            kind: "migrate",
                            source: selectedConnectionId,
                            namespace: ns || undefined,
                            objects: [selectedObj.name],
                          })
                        }
                      >
                        Migrar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onLaunchJob({
                            kind: "replicate",
                            source: selectedConnectionId,
                            namespace: ns || undefined,
                            objects: [selectedObj.name],
                          })
                        }
                      >
                        Replicar
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
                  {(
                    [
                      ["data", "Datos"],
                      ["schema", "Estructura"],
                      ...(conn?.engine !== "mongodb" ? [["sql", "Consulta SQL"] as const] : []),
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={viewTab === key ? "solid" : "outline"}
                      onClick={() => setViewTab(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>

                {viewTab === "data" && preview && (
                  <DataTableWidget
                    data={preview.rows}
                    columns={buildDynamicCols(preview.columns)}
                    pageSize={15}
                  />
                )}

                {viewTab === "schema" && desc && (
                  <div className="space-y-3">
                    <DataTableWidget
                      data={desc.columns}
                      pageSize={20}
                      columns={[
                        { key: "name", header: "Columna" },
                        { key: "type", header: "Tipo" },
                        { key: "generic", header: "Genérico" },
                        {
                          key: "nullable",
                          header: "Nulos",
                          render: (v) => (v ? "sí" : "no"),
                        },
                        { key: "pk", header: "PK", render: (v) => (v ? "PK" : "") },
                        {
                          key: "presence",
                          header: "Presencia",
                          render: (v) =>
                            v != null ? `${Math.round(Number(v) * 100)}%` : "—",
                        },
                      ]}
                    />

                    {desc.foreign_keys && desc.foreign_keys.length > 0 && (
                      <div className="text-xs">
                        <h4 className="font-semibold text-primary">Claves foráneas</h4>
                        {desc.foreign_keys.map((f, i) => (
                          <p key={i} className="font-mono text-[11px] text-secondary">
                            {f.columns.join(", ")} → {f.ref_table}({f.ref_columns.join(", ")})
                          </p>
                        ))}
                      </div>
                    )}

                    {desc.indexes && desc.indexes.length > 0 && (
                      <div className="text-xs">
                        <h4 className="font-semibold text-primary">Índices</h4>
                        {desc.indexes.map((idx, i) => (
                          <p key={i} className="font-mono text-[11px] text-secondary">
                            {idx.name}: {idx.columns.join(", ")} {idx.unique ? "(único)" : ""}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {viewTab === "sql" && (
                  <div className="space-y-3">
                    <textarea
                      rows={4}
                      value={sql}
                      onChange={(e) => setSql(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background p-2.5 font-mono text-xs text-primary"
                    />
                    <div className="flex flex-wrap gap-2">
                      {canMutate && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="solid"
                            disabled={busy || !sql.trim()}
                            onClick={() => void runSql()}
                          >
                            Ejecutar en origen
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!sql.trim()}
                            onClick={() =>
                              onLaunchJob({
                                kind: "import",
                                source: selectedConnectionId,
                                namespace: ns || undefined,
                                query: sql,
                              })
                            }
                          >
                            Importar resultado al workspace
                          </Button>
                        </>
                      )}
                    </div>
                    {sqlResult && (
                      <DataTableWidget
                        data={sqlResult.rows}
                        columns={buildDynamicCols(sqlResult.columns)}
                        pageSize={15}
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
