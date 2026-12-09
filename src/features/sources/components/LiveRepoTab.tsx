import { useState } from "react";
import { IconPlayerPlay, IconRefresh, IconTrash } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import { DataTableWidget } from "@/components/widgets";
import { DataCoverageCard } from "@/features/home";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDate, fmtDur, fmtNum } from "@/utils/format";
import { useRepoActions, useRepoStatus, useZoneSync } from "../hooks/useSources";
import type { ConnectionRecord, RepoConfig } from "../types/sources.types";

function toLocalDatetime(epochSec: number): string {
  const d = new Date(epochSec * 1000 - new Date().getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function fromLocalDatetime(iso: string): number {
  return new Date(iso).getTime() / 1000;
}

export interface LiveRepoTabProps {
  connections: ConnectionRecord[];
  isAdmin: boolean;
}

/** Continuous MongoDB-to-DuckDB replication monitor, zone sync (`zonas.sql`), historic import, and 24h activity. */
export function LiveRepoTab({ connections, isAdmin }: LiveRepoTabProps) {
  const repoQuery = useRepoStatus();
  const zoneSyncQuery = useZoneSync();
  const { saveConfig, runCycle, importRange, unpin, runZoneSync } = useRepoActions();

  const [cfgDraft, setCfgDraft] = useState<RepoConfig | null>(null);
  const [histError, setHistError] = useState<string | null>(null);
  const [histSince, setHistSince] = useState(() =>
    toLocalDatetime(Math.floor(Date.now() / 1000) - 30 * 86400),
  );
  const [histUntil, setHistUntil] = useState(() =>
    toLocalDatetime(Math.floor(Date.now() / 1000) - 29 * 86400),
  );
  const [histSites, setHistSites] = useState("");
  const [histLabel, setHistLabel] = useState("");
  const [histKeep, setHistKeep] = useState(true);
  const [histPoints, setHistPoints] = useState(true);

  if (repoQuery.isLoading && !repoQuery.data) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-6 text-center text-xs text-secondary">
        Consultando estado de réplica en vivo…
      </div>
    );
  }

  if (repoQuery.isError && !repoQuery.data) {
    return (
      <Alert variant="error">
        {getErrorMessage(repoQuery.error, "No se pudo consultar /repo")}
      </Alert>
    );
  }

  const st = repoQuery.data;
  const cfg = cfgDraft ?? st?.config;
  if (!st || !cfg) return null;

  const s = st.state ?? {};
  const prog = s.progress;
  const imp = st.import;
  const mongoConnections = connections.filter((c) => c.engine === "mongodb");

  const handleHistoricImport = () => {
    const sinceEpoch = fromLocalDatetime(histSince);
    const untilEpoch = fromLocalDatetime(histUntil);
    if (!Number.isFinite(sinceEpoch) || !Number.isFinite(untilEpoch) || sinceEpoch >= untilEpoch) {
      setHistError("Indica un rango de fechas válido (Desde < Hasta).");
      return;
    }
    setHistError(null);
    const siteIds = histSites
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    importRange.mutate({
      since: sinceEpoch,
      until: untilEpoch,
      site_ids: siteIds.length ? siteIds : undefined,
      label: histLabel.trim() || null,
      keep: histKeep,
      points: histPoints,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h2 className="text-sm font-semibold text-primary">Repositorio en vivo (`/repo`)</h2>
          <p className="text-xs text-secondary">
            Detecciones, tracks y correlaciones sincronizados continuamente desde MongoDB para análisis y revisión.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`rounded-full border px-2.5 py-0.5 font-medium ${
              s.running
                ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
                : cfg.enabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
            }`}
          >
            {s.running
              ? `Sincronizando${s.phase ? ` · ${s.phase}` : ""}`
              : cfg.enabled
                ? "Activo"
                : "Detenido"}
          </span>
          {st.lag_s != null && (
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                st.lag_s < 180
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              retraso {fmtDur(st.lag_s)}
            </span>
          )}
        </div>
      </div>

      <DataCoverageCard admin={isAdmin} />

      {!st.config?.connection_id && (
        <Alert variant="info">
          {mongoConnections.length > 0
            ? `Selecciona la conexión MongoDB abajo en «Configuración de réplica» (${mongoConnections.map((c) => c.name).join(", ")}), activa «Sincronización automática» y pulsa «Guardar configuración».`
            : "Crea una conexión MongoDB en la pestaña Conexiones y selecciónala abajo en «Configuración de réplica»."}
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Object.entries(st.tables ?? {}).map(([k, v]) => (
          <div
            key={k}
            className="rounded-xl border border-border bg-foreground p-3 text-xs"
          >
            <p className="font-mono text-[11px] text-secondary">{k}</p>
            <p className="mt-1 text-lg font-bold text-primary">{fmtNum(v.rows ?? 0)}</p>
            <p className="text-[10px] text-secondary">
              {fmtDate(v.from)} → {fmtDate(v.to)}
            </p>
          </div>
        ))}
        <div className="rounded-xl border border-border bg-foreground p-3 text-xs">
          <p className="text-[11px] text-secondary">Próximo ciclo</p>
          <p className="mt-1 text-lg font-bold text-primary">
            {st.next_in_s != null ? `${st.next_in_s} s` : "—"}
          </p>
        </div>
      </div>

      {s.running && prog?.chunks ? (
        <div className="space-y-1.5 rounded-xl border border-border bg-foreground p-3 text-xs">
          <p className="text-secondary">
            Bloque {prog.chunk} de {prog.chunks} · {fmtNum(prog.read ?? 0)} documentos leídos
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full bg-cyan-500"
              style={{
                width: `${Math.min(100, ((prog.chunk ?? 0) / Math.max(1, prog.chunks)) * 100)}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {s.last_error && (
        <Alert variant="error">
          <strong>Último error de réplica:</strong>{" "}
          <span className="font-mono">{s.last_error}</span>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">Configuración de réplica</h3>

          <Checkbox
            checked={Boolean(cfg.enabled)}
            disabled={!isAdmin}
            onChange={(e) => setCfgDraft({ ...cfg, enabled: e.target.checked })}
            label="Sincronización automática"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="repo-conn">Conexión MongoDB</Label>
              <select
                id="repo-conn"
                disabled={!isAdmin}
                value={cfg.connection_id ?? ""}
                onChange={(e) => setCfgDraft({ ...cfg, connection_id: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary"
              >
                <option value="">— seleccionar —</option>
                {mongoConnections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="repo-ns">Base de datos (namespace)</Label>
              <Input
                id="repo-ns"
                disabled={!isAdmin}
                value={cfg.namespace ?? ""}
                onChange={(e) => setCfgDraft({ ...cfg, namespace: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="repo-interval">Intervalo (s)</Label>
              <Input
                id="repo-interval"
                type="number"
                disabled={!isAdmin}
                value={String(cfg.interval_s ?? 60)}
                onChange={(e) => setCfgDraft({ ...cfg, interval_s: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="repo-backfill">Carga inicial (horas)</Label>
              <Input
                id="repo-backfill"
                type="number"
                disabled={!isAdmin}
                value={String(cfg.backfill_hours ?? 24)}
                onChange={(e) =>
                  setCfgDraft({ ...cfg, backfill_hours: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="repo-ret">Retención posiciones (días)</Label>
              <Input
                id="repo-ret"
                type="number"
                disabled={!isAdmin}
                value={String(cfg.retention_days ?? 14)}
                onChange={(e) =>
                  setCfgDraft({ ...cfg, retention_days: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="repo-trk-ret">Retención tracks/corr. (días)</Label>
              <Input
                id="repo-trk-ret"
                type="number"
                disabled={!isAdmin}
                value={String(cfg.track_retention_days ?? 90)}
                onChange={(e) =>
                  setCfgDraft({ ...cfg, track_retention_days: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="repo-sites">Centros (vacío = todos)</Label>
            <Input
              id="repo-sites"
              disabled={!isAdmin}
              value={(cfg.site_ids ?? []).join(",")}
              onChange={(e) =>
                setCfgDraft({
                  ...cfg,
                  site_ids: e.target.value
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              placeholder="241, 265"
            />
          </div>

          <Checkbox
            checked={Boolean(cfg.auto_predict)}
            disabled={!isAdmin}
            onChange={(e) => setCfgDraft({ ...cfg, auto_predict: e.target.checked })}
            label="Clasificar automáticamente con el modelo activo"
          />

          {isAdmin && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="solid"
                isLoading={saveConfig.isPending}
                onClick={() =>
                  saveConfig.mutate(cfg, {
                    onSuccess: () => setCfgDraft(null),
                  })
                }
              >
                Guardar configuración
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<IconPlayerPlay size={14} />}
                disabled={!st.config?.connection_id || Boolean(s.running) || runCycle.isPending}
                onClick={() => runCycle.mutate()}
              >
                Sincronizar ahora
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <h3 className="text-sm font-semibold text-primary">
            Zonas vigentes (`zonas.sql`)
          </h3>
          {zoneSyncQuery.data ? (
            <div className="space-y-2 text-secondary">
              <p>
                Origen:{" "}
                <code className="font-mono text-primary">
                  {zoneSyncQuery.data.state?.result?.origin ||
                    zoneSyncQuery.data.config?.path ||
                    "—"}
                </code>{" "}
                · revisión cada {fmtDur(zoneSyncQuery.data.config?.interval_s)}
              </p>
              <p>
                Categorías: {(zoneSyncQuery.data.config?.categories ?? []).join(", ") || "—"} ·{" "}
                {zoneSyncQuery.data.state?.result?.excluded_by_category ?? 0} excluidas
              </p>
              <p>
                Última sincronización: {fmtDate(zoneSyncQuery.data.state?.last_run)} ·{" "}
                {zoneSyncQuery.data.state?.result?.kept ?? "—"} zonas vigentes (
                {Object.entries(zoneSyncQuery.data.state?.result?.by_category ?? {})
                  .map(([k, v]) => `${v} ${k}`)
                  .join(", ") || "sin desglose"}
                )
              </p>
              {zoneSyncQuery.data.state?.last_error && (
                <Alert variant="error">{zoneSyncQuery.data.state.last_error}</Alert>
              )}
              {isAdmin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<IconRefresh size={14} />}
                  isLoading={runZoneSync.isPending}
                  onClick={() => runZoneSync.mutate()}
                >
                  Sincronizar zonas
                </Button>
              )}
            </div>
          ) : (
            <p className="text-secondary">Consultando estado de sincronización de zonas…</p>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <div>
            <h3 className="text-sm font-semibold text-primary">
              Importar período histórico desde MongoDB
            </h3>
            <p className="text-secondary">
              Trae un rango anterior a la retención (solo lectura sobre el origen).
            </p>
          </div>
          {histError && <Alert variant="warning">{histError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="hist-since">Desde</Label>
              <Input
                id="hist-since"
                type="datetime-local"
                value={histSince}
                onChange={(e) => setHistSince(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="hist-until">Hasta</Label>
              <Input
                id="hist-until"
                type="datetime-local"
                value={histUntil}
                onChange={(e) => setHistUntil(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="hist-sites">Centros (vacío = todos)</Label>
              <Input
                id="hist-sites"
                value={histSites}
                onChange={(e) => setHistSites(e.target.value)}
                placeholder="265, 277"
              />
            </div>
            <div>
              <Label htmlFor="hist-label">Motivo</Label>
              <Input
                id="hist-label"
                value={histLabel}
                onChange={(e) => setHistLabel(e.target.value)}
                placeholder="Revisión incidente"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <Checkbox
                checked={histKeep}
                onChange={(e) => setHistKeep(e.target.checked)}
                label="Preservar (no aplicar retención)"
              />
              <Checkbox
                checked={histPoints}
                onChange={(e) => setHistPoints(e.target.checked)}
                label="Incluir posiciones punto a punto"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={Boolean(imp?.running) || importRange.isPending}
              isLoading={importRange.isPending}
              onClick={handleHistoricImport}
            >
              Importar período
            </Button>
          </div>

          {imp?.started && (
            <p className="font-mono text-[11px] text-secondary">
              {imp.running ? "Importando" : imp.error ? "Error" : "Último import"}:{" "}
              {fmtDate(imp.since)} → {fmtDate(imp.until)} · {fmtNum(imp.read ?? 0)} leídos ·{" "}
              {fmtNum(imp.inserted ?? 0)} nuevos · {fmtNum(imp.tracks ?? 0)} tracks
            </p>
          )}

          {st.pins && st.pins.length > 0 && (
            <DataTableWidget
              title="Rangos preservados"
              data={st.pins}
              pageSize={6}
              columns={[
                { key: "label", header: "Motivo" },
                { key: "since", header: "Desde", render: (v) => fmtDate(v as number | null) },
                { key: "until", header: "Hasta", render: (v) => fmtDate(v as number | null) },
                {
                  key: "site_ids",
                  header: "Centros",
                  render: (v) =>
                    Array.isArray(v) && v.length ? v.join(", ") : "todos",
                },
                {
                  key: "id",
                  header: "",
                  render: (v, row) =>
                    row.ref ? (
                      <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-secondary">
                        caso
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        leftIcon={<IconTrash size={12} />}
                        onClick={() => unpin.mutate(String(v))}
                      >
                        Liberar
                      </Button>
                    ),
                },
              ]}
            />
          )}
        </div>
      )}

      <DataTableWidget
        title="Actividad por centro (24 h)"
        data={st.sites_24h ?? []}
        pageSize={10}
        columns={[
          { key: "site_id", header: "Código" },
          { key: "centro", header: "Centro" },
          {
            key: "tracks",
            header: "Tracks",
            render: (v) => fmtNum(v as number | null),
          },
          { key: "last", header: "Último dato", render: (v) => fmtDate(v as number | null) },
        ]}
      />
    </div>
  );
}
