import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Input, Label, Modal } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useJobActions } from "../hooks/useSources";
import { sourcesService } from "../services/sources.service";
import type {
  ConnectionRecord,
  ExplorerObjectItem,
  JobPreset,
  TransferJob,
  TransferJobKind,
} from "../types/sources.types";

const KINDS: Array<{ key: TransferJobKind; label: string }> = [
  { key: "import", label: "Importar al workspace local" },
  { key: "clone", label: "Clonar base completa (1:1)" },
  { key: "migrate", label: "Migrar objetos entre bases" },
  { key: "replicate", label: "Réplica continua programada" },
];

export interface JobFormModalProps {
  open: boolean;
  preset?: JobPreset;
  connections: ConnectionRecord[];
  onClose: () => void;
  onCreated: (job: TransferJob) => void;
}

/** Modal wizard to launch import, clone, migration, or incremental replication jobs. */
export function JobFormModal({
  open,
  preset = {},
  connections,
  onClose,
  onCreated,
}: JobFormModalProps) {
  const { create } = useJobActions();

  const [kind, setKind] = useState<TransferJobKind>(preset.kind ?? "import");
  const [src, setSrc] = useState(preset.source ?? "");
  const [srcNs, setSrcNs] = useState(preset.namespace ?? "");
  const [namespaces, setNamespaces] = useState<string[]>([]);
  const [objects, setObjects] = useState<ExplorerObjectItem[]>([]);
  const [selected, setSelected] = useState<string[]>(preset.objects ?? []);
  const [useQuery, setUseQuery] = useState(Boolean(preset.query));
  const [query, setQuery] = useState(preset.query ?? "");
  const [queryName, setQueryName] = useState("consulta");
  const [mongoFilter, setMongoFilter] = useState("");
  const [tgt, setTgt] = useState("");
  const [tgtNs, setTgtNs] = useState("");
  const [tgtName, setTgtName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [mode, setMode] = useState("replace");
  const [keyCol, setKeyCol] = useState("");
  const [incCol, setIncCol] = useState("");
  const [intervalS, setIntervalS] = useState("300");
  const [batchSize, setBatchSize] = useState("5000");
  const [limit, setLimit] = useState("");
  const [exclude, setExclude] = useState("");
  const [enrich, setEnrich] = useState(true);
  const [enginePath, setEnginePath] = useState("auto");
  const [error, setError] = useState<string | null>(null);

  const [nsReadyForSrc, setNsReadyForSrc] = useState("");
  const srcConn = connections.find((c) => c.id === src);
  const toWorkspace = kind === "import";

  useEffect(() => {
    if (!src) return;
    let active = true;
    sourcesService
      .getNamespaces(src)
      .then((res) => {
        if (!active) return;
        setNamespaces(res.namespaces ?? []);
        const keepPresetNs =
          Boolean(preset.namespace) && src === preset.source;
        if (!keepPresetNs) {
          setSrcNs(res.default ?? res.namespaces?.[0] ?? "");
        }
        setNsReadyForSrc(src);
      })
      .catch(() => {
        if (active) {
          setNamespaces([]);
          setNsReadyForSrc(src);
        }
      });
    return () => {
      active = false;
    };
  }, [src, preset.namespace, preset.source]);

  useEffect(() => {
    if (!src || nsReadyForSrc !== src) return;
    let active = true;
    sourcesService
      .listObjects(src, srcNs || undefined)
      .then((list) => {
        if (active) setObjects(list);
      })
      .catch(() => {
        if (active) setObjects([]);
      });
    return () => {
      active = false;
    };
  }, [src, nsReadyForSrc, srcNs]);

  const canSubmit =
    Boolean(src) &&
    (toWorkspace || Boolean(tgt)) &&
    (useQuery ? Boolean(query.trim()) : kind === "clone" || selected.length > 0);

  const handleSubmit = async () => {
    setError(null);
    try {
      const source: Record<string, unknown> = { connection_id: src };
      if (useQuery) {
        source.query = query;
        source.query_name = queryName;
        source.namespace = srcNs || undefined;
      } else if (kind === "clone") {
        source.all_objects = true;
        source.namespace = srcNs || undefined;
      } else {
        const parsedFilter = mongoFilter.trim()
          ? (JSON.parse(mongoFilter) as Record<string, unknown>)
          : undefined;
        source.objects = selected.map((name) => ({
          namespace: srcNs || undefined,
          name,
          filter: parsedFilter,
          limit: limit.trim() ? Number(limit) : undefined,
        }));
      }

      const target = toWorkspace
        ? { type: "workspace", name: tgtName.trim() || undefined, prefix: prefix.trim() || undefined }
        : {
            type: "connection",
            connection_id: tgt,
            namespace: tgtNs.trim() || undefined,
            name: tgtName.trim() || undefined,
            prefix: prefix.trim() || undefined,
          };

      const job = await create.mutateAsync({
        kind,
        interval_seconds: kind === "replicate" ? Number(intervalS) : undefined,
        run_now: true,
        spec: {
          source,
          target,
          mode,
          batch_size: Number(batchSize) || 5000,
          enrich,
          key: keyCol.trim()
            ? keyCol
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
          incremental_column: incCol.trim() || undefined,
          columns: exclude.trim()
            ? {
                exclude: exclude
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              }
            : undefined,
          engine_path: toWorkspace ? enginePath : undefined,
        },
      });
      onCreated(job);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo crear el job"));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo job de datos"
      subtitle="Transferencia por lotes o réplica incremental hacia DuckDB o entre conexiones."
      size="lg"
    >
      <div className="space-y-4">
        {error && <Alert variant="error">{error}</Alert>}

        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <Button
              key={k.key}
              type="button"
              size="sm"
              variant={kind === k.key ? "solid" : "outline"}
              onClick={() => {
                setKind(k.key);
                setMode("replace");
                if (k.key === "clone" && tgt === src) {
                  setTgt("");
                }
              }}
            >
              {k.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-border bg-foreground/60 p-3 text-xs">
            <h4 className="font-semibold text-primary">Origen</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <Label htmlFor="job-src">Conexión</Label>
                <select
                  id="job-src"
                  value={src}
                  onChange={(e) => {
                    setSrc(e.target.value);
                    setSrcNs("");
                    setNamespaces([]);
                    setObjects([]);
                    setNsReadyForSrc("");
                    setSelected([]);
                    if (kind === "clone" && tgt === e.target.value) {
                      setTgt("");
                    }
                  }}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
                >
                  <option value="">— seleccionar —</option>
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.engine} ({c.profile || "default"})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="job-src-ns">Base / esquema</Label>
                <select
                  id="job-src-ns"
                  value={srcNs}
                  onChange={(e) => {
                    setSrcNs(e.target.value);
                    setSelected([]);
                  }}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
                >
                  <option value="">(por defecto)</option>
                  {namespaces.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {srcConn && srcConn.engine !== "mongodb" && kind !== "clone" && (
              <Checkbox
                checked={useQuery}
                onChange={(e) => setUseQuery(e.target.checked)}
                label="Usar consulta SQL personalizada"
              />
            )}

            {useQuery ? (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="SELECT ... FROM ... WHERE ..."
                  className="w-full rounded-lg border border-border bg-background p-2 font-mono text-xs text-primary"
                />
                <Input
                  value={queryName}
                  onChange={(e) => setQueryName(e.target.value)}
                  placeholder="Nombre del dataset resultante"
                />
              </div>
            ) : kind === "clone" ? (
              <p className="text-secondary">
                Se copiarán todas las tablas/colecciones ({objects.length}) del espacio seleccionado.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected(objects.map((o) => o.name))}
                  >
                    Todos
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setSelected([])}>
                    Ninguno
                  </Button>
                  <span className="text-secondary">{selected.length} seleccionados</span>
                </div>
                <div className="max-h-44 space-y-1 overflow-auto rounded-lg border border-border bg-background/60 p-2">
                  {objects.map((o) => (
                    <Checkbox
                      key={o.name}
                      checked={selected.includes(o.name)}
                      onChange={() =>
                        setSelected((prev) =>
                          prev.includes(o.name)
                            ? prev.filter((x) => x !== o.name)
                            : [...prev, o.name],
                        )
                      }
                      label={`${o.name} (${o.type}${o.rows_estimate != null ? ` · ${o.rows_estimate}` : ""})`}
                    />
                  ))}
                </div>
              </div>
            )}

            {srcConn?.engine === "mongodb" && !useQuery && kind !== "clone" && (
              <div>
                <Label htmlFor="job-mongo-filter">Filtro MongoDB (JSON opcional)</Label>
                <Input
                  id="job-mongo-filter"
                  value={mongoFilter}
                  onChange={(e) => setMongoFilter(e.target.value)}
                  placeholder='{"device": {"$regex": "^GPS"}}'
                />
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-foreground/60 p-3 text-xs">
            <h4 className="font-semibold text-primary">Destino y ejecución</h4>
            {toWorkspace ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="job-tgt-name">Nombre dataset (1 objeto)</Label>
                  <Input
                    id="job-tgt-name"
                    value={tgtName}
                    onChange={(e) => setTgtName(e.target.value)}
                    placeholder="igual al origen"
                  />
                </div>
                <div>
                  <Label htmlFor="job-prefix">Prefijo</Label>
                  <Input
                    id="job-prefix"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="sitio_norte_"
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="job-tgt-conn">Conexión destino</Label>
                  <select
                    id="job-tgt-conn"
                    value={tgt}
                    onChange={(e) => setTgt(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
                  >
                    <option value="">— seleccionar —</option>
                    {connections
                      .filter((c) => c.id !== src || kind !== "clone")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.engine}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="job-tgt-ns">Base / esquema destino</Label>
                  <Input
                    id="job-tgt-ns"
                    value={tgtNs}
                    onChange={(e) => setTgtNs(e.target.value)}
                    placeholder="(por defecto)"
                  />
                </div>
                <div>
                  <Label htmlFor="job-tgt-name2">Nombre destino</Label>
                  <Input
                    id="job-tgt-name2"
                    value={tgtName}
                    onChange={(e) => setTgtName(e.target.value)}
                    placeholder="igual al origen"
                  />
                </div>
                <div>
                  <Label htmlFor="job-prefix2">Prefijo</Label>
                  <Input
                    id="job-prefix2"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <Label htmlFor="job-mode">Modo de escritura</Label>
                <select
                  id="job-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
                >
                  <option value="replace">replace — recrear destino</option>
                  <option value="append">append — agregar filas</option>
                  <option value="upsert">upsert — por clave</option>
                </select>
              </div>
              <div>
                <Label htmlFor="job-key">Clave (upsert)</Label>
                <Input
                  id="job-key"
                  value={keyCol}
                  onChange={(e) => setKeyCol(e.target.value)}
                  placeholder="auto: PK / _id"
                />
              </div>
              <div>
                <Label htmlFor="job-inc">Columna incremental</Label>
                <Input
                  id="job-inc"
                  value={incCol}
                  onChange={(e) => setIncCol(e.target.value)}
                  placeholder="updated_at, id"
                />
              </div>
              {kind === "replicate" && (
                <div>
                  <Label htmlFor="job-int">Intervalo (s)</Label>
                  <Input
                    id="job-int"
                    type="number"
                    value={intervalS}
                    onChange={(e) => setIntervalS(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="job-batch">Tamaño de lote</Label>
                <Input
                  id="job-batch"
                  type="number"
                  value={batchSize}
                  onChange={(e) => setBatchSize(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="job-limit">Límite de filas</Label>
                <Input
                  id="job-limit"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  placeholder="sin límite"
                />
              </div>
              <div>
                <Label htmlFor="job-excl">Excluir columnas</Label>
                <Input
                  id="job-excl"
                  value={exclude}
                  onChange={(e) => setExclude(e.target.value)}
                  placeholder="password, token"
                />
              </div>
              {toWorkspace && (
                <div>
                  <Label htmlFor="job-path">Motor de lectura</Label>
                  <select
                    id="job-path"
                    value={enginePath}
                    onChange={(e) => setEnginePath(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
                  >
                    <option value="auto">Automático (nativo DuckDB si aplica)</option>
                    <option value="native">Solo nativo</option>
                    <option value="python">Python por lotes</option>
                  </select>
                </div>
              )}
            </div>

            <Checkbox
              checked={enrich}
              onChange={(e) => setEnrich(e.target.checked)}
              label="Enriquecer con origen y perfil (_source, _src_*)"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="solid"
            disabled={!canSubmit || create.isPending}
            isLoading={create.isPending}
            onClick={() => void handleSubmit()}
          >
            Ejecutar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
