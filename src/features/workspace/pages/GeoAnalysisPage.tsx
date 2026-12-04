import { useEffect, useMemo, useRef, useState } from "react";
import { IconFileAnalytics, IconFlame, IconLayersIntersect, IconMapPin, IconRefresh } from "@tabler/icons-react";
import { useNavigate, useSearchParams } from "react-router";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import { BarChartWidget, DataTableWidget } from "@/components/widgets";
import { AnalyzerSessionBridge } from "@/features/auth";
import { useZonesList, zoneMatches } from "@/features/zones";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDur, fmtEpoch, fmtNum } from "@/utils/format";
import { DensityMap3D, type GeoMapLayerMode } from "../components/DensityMap3D";
import { GeoColumnsSelector } from "../components/GeoColumnsSelector";
import { useWorkspaceDatasets } from "../hooks/useWorkspace";
import { workspaceService } from "../services/workspace.service";
import type {
  GeoColumnsSelection,
  GeoDensityResponse,
  GeoSampleResponse,
  GeoZonesAnalysisResponse,
  WorkspaceDatasetItem,
} from "../types/workspace.types";

/**
 * Spatial zone analysis (`/analisis-zonas`) featuring 3D Mapbox GPU heatmap/cell extrusion,
 * sampled tracks overlay, visit dwell stats, origin-destination transitions, and hourly breakdown.
 */
export default function GeoAnalysisPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const dataset = searchParams.get("dataset") ?? "";

  const datasetsQuery = useWorkspaceDatasets();
  const zonesQuery = useZonesList();

  const datasets = useMemo(() => datasetsQuery.data ?? [], [datasetsQuery.data]);
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);

  const handleSelectDataset = (next: string) => {
    const sp = new URLSearchParams(searchParams);
    if (next) sp.set("dataset", next);
    else sp.delete("dataset");
    setSearchParams(sp, { replace: true });
  };

  return (
    <GeoAnalysisBody
      key={dataset || "__none__"}
      dataset={dataset}
      datasets={datasets}
      zones={zones}
      onSelectDataset={handleSelectDataset}
      onRefetchDatasets={async () => {
        await datasetsQuery.refetch();
      }}
    />
  );
}

function GeoAnalysisBody({
  dataset,
  datasets,
  zones,
  onSelectDataset,
  onRefetchDatasets,
}: {
  dataset: string;
  datasets: WorkspaceDatasetItem[];
  zones: NonNullable<ReturnType<typeof useZonesList>["data"]>;
  onSelectDataset: (next: string) => void;
  onRefetchDatasets: () => Promise<void>;
}) {
  const navigate = useNavigate();
  const initialLoadedRef = useRef(false);

  const [cols, setCols] = useState<GeoColumnsSelection>({});
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const [zoneFilter, setZoneFilter] = useState("");
  const [gapS, setGapS] = useState("600");
  const [where, setWhere] = useState("");
  const [saveDatasets, setSaveDatasets] = useState(false);

  const [layerMode, setLayerMode] = useState<GeoMapLayerMode>("heatmap");
  const [density, setDensity] = useState<GeoDensityResponse | null>(null);
  const [sample, setSample] = useState<GeoSampleResponse | null>(null);
  const [analysis, setAnalysis] = useState<GeoZonesAnalysisResponse | null>(null);
  const [selectedZoneName, setSelectedZoneName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentDs = datasets.find((d) => d.name === dataset);
  const geoReady = Boolean(currentDs?.suggested?.lat || cols.lat);
  const filteredZones = useMemo(
    () => zones.filter((z) => zoneMatches(z, zoneFilter)),
    [zones, zoneFilter],
  );
  const activeZones = useMemo(
    () =>
      zoneIds.length ? zones.filter((z) => zoneIds.includes(z.id)) : zones,
    [zones, zoneIds],
  );

  useEffect(() => {
    if (!dataset || initialLoadedRef.current) return;
    const ds = datasets.find((d) => d.name === dataset);
    if (!(ds?.suggested?.lat && ds?.suggested?.lon)) return;
    initialLoadedRef.current = true;

    let active = true;
    Promise.all([
      workspaceService.geoDensity({ dataset }),
      workspaceService.geoSample({ dataset, n: 4000 }),
    ])
      .then(([dRes, sRes]) => {
        if (!active) return;
        setError(null);
        setDensity(dRes);
        setSample(sRes);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, "No se pudo cargar densidad espacial"));
      });
    return () => {
      active = false;
    };
  }, [dataset, datasets]);

  const handleSelectDataset = onSelectDataset;

  const reloadMap = async () => {
    if (!dataset) return;
    setBusy(true);
    setError(null);
    try {
      const [dRes, sRes] = await Promise.all([
        workspaceService.geoDensity({
          dataset,
          lat: cols.lat,
          lon: cols.lon,
          where: where.trim() || undefined,
        }),
        workspaceService.geoSample({
          dataset,
          ...cols,
          n: 4000,
          where: where.trim() || undefined,
        }),
      ]);
      setDensity(dRes);
      setSample(sRes);
    } catch (err) {
      setError(getErrorMessage(err, "Error actualizando mapa"));
    } finally {
      setBusy(false);
    }
  };

  const runAnalysis = async () => {
    if (!dataset) return;
    setBusy(true);
    setError(null);
    try {
      const res = await workspaceService.geoZonesAnalysis({
        dataset,
        ...cols,
        zone_ids: zoneIds.length ? zoneIds : undefined,
        max_gap_s: Number(gapS) || 600,
        where: where.trim() || undefined,
        save: saveDatasets,
      });
      setAnalysis(res);
      if (saveDatasets) {
        await onRefetchDatasets();
      }
    } catch (err) {
      setError(getErrorMessage(err, "Error analizando zonas"));
    } finally {
      setBusy(false);
    }
  };

  const selectedZoneRow = useMemo(
    () =>
      analysis && selectedZoneName
        ? analysis.zones.find((z) => z.zone === selectedZoneName) ?? null
        : null,
    [analysis, selectedZoneName],
  );

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-foreground p-4">
        <div>
          <h1 className="text-lg font-bold text-primary">
            Análisis espacial por zonas
          </h1>
          <p className="text-xs text-secondary">
            Mapa de calor GPU y celdas 3D en Mapbox, pasadas, permanencia y flujos origen-destino sobre datasets DuckDB.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!dataset}
          leftIcon={<IconFileAnalytics size={14} />}
          onClick={() => navigate(`/informes?dataset=${encodeURIComponent(dataset)}`)}
        >
          Ir a Informes
        </Button>
      </header>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid gap-4 xl:grid-cols-[400px_minmax(0,1fr)]">
        <aside className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <div>
            <Label htmlFor="geo-dataset">Dataset</Label>
            <select
              id="geo-dataset"
              value={dataset}
              onChange={(e) => handleSelectDataset(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-primary"
            >
              <option value="">— seleccionar dataset —</option>
              {datasets.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} ({fmtNum(d.rows ?? 0)} filas)
                </option>
              ))}
            </select>
          </div>

          {dataset && !currentDs?.suggested?.lat && (
            <Alert variant="warning">
              No se detectaron coordenadas automáticamente; selecciona latitud y longitud.
            </Alert>
          )}

          {dataset && (
            <GeoColumnsSelector
              dataset={dataset}
              datasets={datasets}
              value={cols}
              onChange={setCols}
            />
          )}

          <details className="rounded-lg border border-border bg-background/50 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-primary">
              Opciones avanzadas (corte de visita y filtro SQL)
            </summary>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              <div>
                <Label htmlFor="geo-gap">Corte de visita (s)</Label>
                <Input
                  id="geo-gap"
                  type="number"
                  value={gapS}
                  onChange={(e) => setGapS(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="geo-where">Filtro SQL (WHERE)</Label>
                <Input
                  id="geo-where"
                  value={where}
                  onChange={(e) => setWhere(e.target.value)}
                  placeholder="speed > 5"
                />
              </div>
            </div>
          </details>

          <div className="space-y-2 border-t border-border/60 pt-2">
            <div className="flex items-center justify-between text-[11px] text-secondary">
              <span>
                Zonas: {zoneIds.length ? `${zoneIds.length} seleccionadas` : `todas (${zones.length})`}
              </span>
              <button
                type="button"
                onClick={() => navigate("/zonas")}
                className="text-blue-600 hover:underline dark:text-blue-400"
              >
                gestionar
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                placeholder="Filtrar zonas…"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setZoneIds(filteredZones.map((z) => z.id))}
              >
                Filtradas
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setZoneIds([])}>
                Todas
              </Button>
            </div>
            <div className="max-h-32 space-y-1 overflow-auto rounded-lg border border-border bg-background/60 p-2">
              {filteredZones.map((z) => (
                <Checkbox
                  key={z.id}
                  checked={zoneIds.includes(z.id)}
                  onChange={() =>
                    setZoneIds((prev) =>
                      prev.includes(z.id)
                        ? prev.filter((id) => id !== z.id)
                        : [...prev, z.id],
                    )
                  }
                  label={z.name}
                />
              ))}
            </div>
          </div>

          <Checkbox
            checked={saveDatasets}
            onChange={(e) => setSaveDatasets(e.target.checked)}
            label="Guardar resultados como datasets en DuckDB"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!dataset || !geoReady || busy || !zones.length}
              isLoading={busy}
              onClick={() => void runAnalysis()}
            >
              Analizar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconRefresh size={13} />}
              disabled={!dataset || busy}
              onClick={() => void reloadMap()}
            >
              Actualizar mapa
            </Button>
          </div>

          {analysis && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="rounded-lg border border-border bg-background/70 p-2.5">
                <p className="text-[11px] text-secondary">Puntos analizados</p>
                <p className="text-base font-bold text-primary">
                  {fmtNum(analysis.points_total)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2.5">
                <p className="text-[11px] text-secondary">Dentro de zonas</p>
                <p className="text-base font-bold text-primary">
                  {fmtNum(analysis.points_in_any_zone)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2.5">
                <p className="text-[11px] text-secondary">Entidades</p>
                <p className="text-base font-bold text-primary">
                  {fmtNum(analysis.entities_total)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/70 p-2.5">
                <p className="text-[11px] text-secondary">Visitas totales</p>
                <p className="text-base font-bold text-primary">
                  {fmtNum(analysis.visits_total)}
                </p>
              </div>
            </div>
          )}
        </aside>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={layerMode === "heatmap" ? "solid" : "outline"}
                leftIcon={<IconFlame size={13} />}
                onClick={() => setLayerMode("heatmap")}
              >
                Heatmap GPU
              </Button>
              <Button
                type="button"
                size="sm"
                variant={layerMode === "extrusion" ? "solid" : "outline"}
                leftIcon={<IconLayersIntersect size={13} />}
                onClick={() => setLayerMode("extrusion")}
              >
                Celdas 3D
              </Button>
              <Button
                type="button"
                size="sm"
                variant={layerMode === "points" ? "solid" : "outline"}
                leftIcon={<IconMapPin size={13} />}
                onClick={() => setLayerMode("points")}
              >
                Muestra de puntos
              </Button>
            </div>
            {density && (
              <span className="text-xs text-secondary">
                {fmtNum(density.points)} puntos · celda{" "}
                {density.cell_deg ? fmtNum(density.cell_deg * 111_320, 0) : "—"} m
              </span>
            )}
          </div>

          <DensityMap3D
            density={density}
            sample={sample}
            zones={activeZones}
            layerMode={layerMode}
          />
        </div>
      </div>

      {analysis && (
        <div className="space-y-4">
          <DataTableWidget
            title="Resumen por zona"
            data={analysis.zones}
            pageSize={12}
            rowKey={(r) => r.zone}
            selectedKey={selectedZoneName ?? undefined}
            onRowClick={(r) => setSelectedZoneName(r.zone)}
            columns={[
              { key: "zone", header: "Zona" },
              { key: "kind", header: "Tipo" },
              { key: "points", header: "Puntos", render: (v) => fmtNum(v as number) },
              { key: "entities", header: "Entidades", render: (v) => fmtNum(v as number) },
              { key: "visits", header: "Visitas", render: (v) => fmtNum(v as number) },
              { key: "avg_dwell_s", header: "Perm. prom.", render: (v) => fmtDur(v as number) },
              { key: "max_dwell_s", header: "Perm. máx.", render: (v) => fmtDur(v as number) },
              {
                key: "first_seen",
                header: "Primera",
                render: (v) => (analysis.has_time ? fmtEpoch(v as number) : "—"),
              },
              {
                key: "last_seen",
                header: "Última",
                render: (v) => (analysis.has_time ? fmtEpoch(v as number) : "—"),
              },
            ]}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <DataTableWidget
              title="Flujos origen → destino entre zonas"
              data={analysis.transitions}
              pageSize={10}
              columns={[
                { key: "from", header: "Desde" },
                { key: "to", header: "Hacia" },
                { key: "count", header: "Veces", render: (v) => fmtNum(v as number) },
                { key: "entities", header: "Entidades", render: (v) => fmtNum(v as number) },
                {
                  key: "avg_transit_s",
                  header: "Tránsito prom.",
                  render: (v) => fmtDur(v as number),
                },
              ]}
            />

            <div className="space-y-3 rounded-xl border border-border bg-foreground p-4">
              <h3 className="text-sm font-semibold text-primary">
                {selectedZoneRow
                  ? `Detalle horario: ${selectedZoneRow.zone}`
                  : "Selecciona una fila de zona para ver su detalle"}
              </h3>
              {selectedZoneRow?.hourly && (
                <BarChartWidget
                  title="Entradas por hora (UTC)"
                  data={selectedZoneRow.hourly.map((val, idx) => ({
                    name: `${idx}h`,
                    value: val,
                  }))}
                  xAxisKey="name"
                  dataKey="value"
                  chartHeight={200}
                />
              )}
              {selectedZoneRow?.top_entities && (
                <DataTableWidget
                  title="Entidades con más pasadas"
                  data={selectedZoneRow.top_entities}
                  pageSize={6}
                  columns={[
                    { key: "entity", header: "Entidad" },
                    { key: "visits", header: "Pasadas" },
                    { key: "points", header: "Puntos" },
                    { key: "dwell_s", header: "Permanencia", render: (v) => fmtDur(v as number) },
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
