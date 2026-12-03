import { useMemo, useState } from "react";
import { IconCompass, IconCopy, IconPencil, IconPlug, IconPlus, IconTrash } from "@tabler/icons-react";
import { Alert, Button } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useConnectionActions } from "../hooks/useSources";
import { sourcesService } from "../services/sources.service";
import type { ConnectionRecord, ConnectionTestResult, EnginesMap } from "../types/sources.types";
import { ConnectionFormModal } from "./ConnectionFormModal";
import { NetworkScopeBadge } from "./TestResultPanel";

export interface ConnectionsTabProps {
  connections: ConnectionRecord[];
  engines: EnginesMap;
  canMutate: boolean;
  onExplore: (connId: string) => void;
}

/** Connections grouped by profile with live connectivity checks, duplication, and Explorer deep-link. */
export function ConnectionsTab({
  connections,
  engines,
  canMutate,
  onExplore,
}: ConnectionsTabProps) {
  const { duplicate, remove } = useConnectionActions();
  const [editing, setEditing] = useState<ConnectionRecord | null | "new">(null);
  const [tests, setTests] = useState<Record<string, { loading?: boolean; result?: ConnectionTestResult }>>({});
  const [error, setError] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, ConnectionRecord[]>();
    for (const c of connections) {
      const prof = c.profile || "default";
      const list = map.get(prof) ?? [];
      list.push(c);
      map.set(prof, list);
    }
    return Array.from(map.entries());
  }, [connections]);

  const testOne = async (conn: ConnectionRecord) => {
    setError(null);
    setTests((prev) => ({ ...prev, [conn.id]: { loading: true } }));
    try {
      const res = await sourcesService.testConnection(conn.id);
      setTests((prev) => ({ ...prev, [conn.id]: { result: res } }));
    } catch (err) {
      setError(getErrorMessage(err, `Error probando ${conn.name}`));
      setTests((prev) => ({ ...prev, [conn.id]: {} }));
    }
  };

  const testAll = () => {
    for (const conn of connections) {
      void testOne(conn);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-secondary">
          MySQL, MariaDB, PostgreSQL, SQL Server, SQLite y MongoDB por IP local, privada, pública o túnel SSH.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canMutate && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconPlug size={14} />}
                disabled={!connections.length}
                onClick={testAll}
              >
                Probar todas
              </Button>
              <Button
                type="button"
                size="sm"
                variant="solid"
                leftIcon={<IconPlus size={14} />}
                onClick={() => setEditing("new")}
              >
                Nueva conexión
              </Button>
            </>
          )}
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {!connections.length && (
        <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
          Aún no hay conexiones. Crea la primera para empezar a leer, clonar o analizar datos.
        </div>
      )}

      {grouped.map(([profile, list]) => (
        <div
          key={profile}
          className="space-y-3 rounded-xl border border-border bg-foreground p-4"
        >
          <h3 className="text-sm font-semibold text-primary">
            Perfil: {profile}{" "}
            <span className="font-normal text-secondary">({list.length})</span>
          </h3>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => {
              const t = tests[c.id];
              const engLabel = engines[c.engine]?.label?.split(" ")[0] ?? c.engine;
              const endpoint =
                c.engine === "sqlite"
                  ? c.database || "—"
                  : c.options?.uri
                    ? "URI personalizada"
                    : `${c.username ? `${c.username}@` : ""}${c.host || "—"}:${c.port || "—"}/${c.database || ""}`;

              return (
                <article
                  key={c.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border/80 bg-background/60 p-3.5 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="text-sm font-semibold text-primary">{c.name}</strong>
                      <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                        {engLabel}
                      </span>
                      {c.options?.ssh?.enabled && (
                        <span className="rounded-full border border-border bg-foreground px-2 py-0.5 text-[10px] text-secondary">
                          SSH
                        </span>
                      )}
                      {c.options?.ssl && (
                        <span className="rounded-full border border-border bg-foreground px-2 py-0.5 text-[10px] text-secondary">
                          TLS
                        </span>
                      )}
                      {c.options?.read_only && (
                        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                          solo lectura
                        </span>
                      )}
                    </div>

                    <p className="truncate font-mono text-[11px] text-secondary" title={endpoint}>
                      {endpoint}
                    </p>

                    {c.metadata && Object.keys(c.metadata).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(c.metadata).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded border border-border bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-secondary"
                          >
                            {k}: {String(v)}
                          </span>
                        ))}
                      </div>
                    )}

                    {t?.loading && <p className="text-[11px] text-secondary">Probando conexión…</p>}
                    {t?.result && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            t.result.ok
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {t.result.ok ? "OK" : "Error"}
                        </span>
                        <NetworkScopeBadge scope={t.result.network?.scope} />
                        {t.result.network?.latency_ms != null && (
                          <span className="font-mono text-[11px] text-secondary">
                            {t.result.network.latency_ms} ms
                          </span>
                        )}
                        {t.result.error && (
                          <span className="w-full font-mono text-[11px] text-rose-600 dark:text-rose-400">
                            {t.result.error}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                    {canMutate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void testOne(c)}
                      >
                        Probar
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={<IconCompass size={13} />}
                      onClick={() => onExplore(c.id)}
                    >
                      Explorar
                    </Button>
                    {canMutate && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          leftIcon={<IconPencil size={13} />}
                          onClick={() => setEditing(c)}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          leftIcon={<IconCopy size={13} />}
                          onClick={() => duplicate.mutate(c.id)}
                        >
                          Duplicar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar ${c.name}?`)) {
                              remove.mutate(c.id);
                            }
                          }}
                        >
                          <IconTrash size={13} />
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      {editing !== null && (
        <ConnectionFormModal
          key={editing === "new" ? "new" : editing.id}
          open
          initial={editing === "new" ? null : editing}
          engines={engines}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
