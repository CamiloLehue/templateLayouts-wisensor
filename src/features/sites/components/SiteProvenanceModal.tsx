import { useMemo, useState } from "react";
import { IconArrowRight, IconDatabase } from "@tabler/icons-react";
import { Alert, Button, Modal } from "@/components/ui";
import { DataTableWidget } from "@/components/widgets";
import { fmtDate, fmtNum } from "@/utils/format";
import { useSiteProvenance } from "../hooks/useSites";

/** Props for `SiteProvenanceModal`. */
export interface SiteProvenanceModalProps {
  siteId: number;
  siteName?: string;
}

interface SensorTableRow {
  model: string;
  serial: string;
  artefacto: string;
  tracks: string;
  last: string;
}

function formatRelativeAge(epochSeconds?: number | null): string {
  if (!epochSeconds) {
    return "—";
  }
  const delta = Date.now() / 1000 - epochSeconds;
  if (delta < 90) return `hace ${Math.round(delta)} s`;
  if (delta < 5400) return `hace ${Math.round(delta / 60)} min`;
  if (delta < 172800) return `hace ${Math.round(delta / 3600)} h`;
  return `hace ${Math.round(delta / 86400)} d`;
}

/**
 * Trigger button `"Origen de datos"` paired with an accessible modal showing the full
 * `FUENTE → RÉPLICA LOCAL → VISTA` lineage, collections, source names, zones, and sensors table.
 */
export function SiteProvenanceModal({
  siteId,
  siteName,
}: SiteProvenanceModalProps) {
  const [open, setOpen] = useState(false);
  const provenanceQuery = useSiteProvenance(siteId, open);
  const p = provenanceQuery.data;
  const src = p?.source;

  const sensorRows = useMemo<SensorTableRow[]>(
    () =>
      (p?.sensors ?? []).map((sensor) => ({
        model: sensor.model || "—",
        serial: sensor.serial || "—",
        artefacto: sensor.artefacto || "—",
        tracks: fmtNum(sensor.tracks),
        last: formatRelativeAge(sensor.last),
      })),
    [p?.sensors],
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        leftIcon={<IconDatabase size={15} />}
        title="De dónde vienen los datos de este centro"
        onClick={() => setOpen(true)}
      >
        Origen de datos
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Origen y trazabilidad de los datos"
        subtitle={siteName}
        size="xl"
        footer={
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cerrar
          </Button>
        }
      >
        {provenanceQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-secondary">
            Trazando origen de datos…
          </p>
        ) : provenanceQuery.isError ? (
          <Alert variant="error">
            {provenanceQuery.error instanceof Error
              ? provenanceQuery.error.message
              : "No se pudo consultar la trazabilidad del sitio."}
          </Alert>
        ) : p ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
              <section className="flex flex-col gap-1 rounded-lg border border-border bg-background p-3">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary">
                  FUENTE
                </span>
                <strong className="text-sm text-primary">
                  {(src?.engine || "—").toUpperCase()} · {src?.connection || "—"}
                </strong>
                <span className="text-xs text-secondary">
                  {src?.host
                    ? `${src.host}${src.port ? `:${src.port}` : ""}`
                    : "host oculto"}{" "}
                  · BD {src?.database || "—"}
                </span>
                {src?.mode && (
                  <span className="mt-1 inline-block w-fit rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-500">
                    {src.mode}
                  </span>
                )}
              </section>

              <div className="flex flex-col items-center justify-center gap-1 px-1 text-xs text-secondary">
                <IconArrowRight size={16} />
                <span>cada {src?.interval_s ?? "—"} s</span>
              </div>

              <section className="flex flex-col gap-1 rounded-lg border border-border bg-background p-3">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary">
                  RÉPLICA LOCAL (DuckDB)
                </span>
                {Object.entries(p.replica ?? {}).map(([table, stats]) => (
                  <span key={table} className="text-xs text-primary">
                    <code className="font-mono">{table}</code>{" "}
                    {fmtNum(stats.rows)} filas
                  </span>
                ))}
                <span className="text-xs text-secondary">
                  filtro{" "}
                  <code className="font-mono text-primary">
                    {src?.filter || "—"}
                  </code>
                </span>
              </section>

              <div className="flex flex-col items-center justify-center gap-1 px-1 text-xs text-secondary">
                <IconArrowRight size={16} />
                <span>análisis</span>
              </div>

              <section className="flex flex-col gap-1 rounded-lg border border-border bg-background p-3">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-secondary">
                  VISTA
                </span>
                <strong className="text-sm text-primary">
                  {p.display_name || siteName || "—"}
                </strong>
                <span className="text-xs text-secondary">
                  {p.renamed
                    ? `renombrado · origen «${p.source_name ?? "—"}»`
                    : "nombre de origen"}
                </span>
                {p.empresa && (
                  <span className="text-xs text-secondary">{p.empresa}</span>
                )}
              </section>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-lg border border-border bg-background/50 p-3">
                <div>
                  <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                    Colecciones de origen
                  </h4>
                  {Object.keys(src?.collections ?? {}).length === 0 ? (
                    <p className="text-xs text-secondary">Sin colecciones registradas.</p>
                  ) : (
                    <div className="space-y-1">
                      {Object.entries(src?.collections ?? {}).map(([k, v]) => (
                        <div key={k} className="text-xs">
                          <span className="text-secondary">{k}: </span>
                          <code className="font-mono text-primary">{v}</code>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                    Nombres reportados por la fuente
                  </h4>
                  {(p.source_names ?? []).length === 0 ? (
                    <p className="text-xs text-secondary">Sin registros.</p>
                  ) : (
                    <div className="space-y-1">
                      {(p.source_names ?? []).map((item) => (
                        <div key={item.name} className="text-xs">
                          <strong className="text-primary">{item.name}</strong>{" "}
                          <span className="text-secondary">
                            · {fmtNum(item.tracks)} tracks · {fmtDate(item.first)}{" "}
                            → {fmtDate(item.last)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                    Zonas
                  </h4>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-secondary">
                    <span>
                      {p.zones?.origin || "—"} · {fmtNum(p.zones?.total)} zonas
                    </span>
                    {Object.entries(p.zones?.by_category ?? {}).map(
                      ([cat, count]) => (
                        <span
                          key={cat}
                          className="rounded border border-border bg-foreground px-1.5 py-0.5 text-[11px] font-medium text-primary"
                        >
                          {cat} {count}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <DataTableWidget<SensorTableRow>
                  title="Sensores (radar) que reportan"
                  data={sensorRows}
                  compact
                  pageSize={5}
                  columns={[
                    { key: "model", header: "Modelo" },
                    { key: "serial", header: "Serie" },
                    { key: "artefacto", header: "Artefacto" },
                    { key: "tracks", header: "Tracks" },
                    { key: "last", header: "Último" },
                  ]}
                />

                <div className="space-y-1 rounded-lg border border-border bg-background/50 p-3 text-xs text-secondary">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Sincronización:{" "}
                      <strong className="text-primary">
                        {p.sync?.enabled ? "activa" : "detenida"}
                      </strong>{" "}
                      · retraso {fmtNum(p.sync?.lag_s, 1)} s · último ciclo{" "}
                      {formatRelativeAge(p.sync?.last_ok)}
                    </span>
                    {p.sync?.last_error && (
                      <span className="rounded bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-500">
                        {p.sync.last_error}
                      </span>
                    )}
                  </div>
                  <div>
                    Ventana réplica de posiciones:{" "}
                    {fmtDate(p.replica?.rt_detalle?.from)} →{" "}
                    {fmtDate(p.replica?.rt_detalle?.to)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
