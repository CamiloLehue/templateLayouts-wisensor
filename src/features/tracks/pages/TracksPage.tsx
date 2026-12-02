import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "react-router";
import { IconSearch } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import {
  DataTableWidget,
  StatCardWidget,
  type TableColumn,
} from "@/components/widgets";
import { AnalyzerSessionBridge } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { getErrorMessage } from "@/services/analyzerHttp";
import { PALETTE, fmtDist, fmtDur, fmtEpoch, fmtNum } from "@/utils/format";
import { TracksMap3D } from "../components/TracksMap3D";
import {
  isAbortError,
  useBuildTracks,
  useClusterTracks,
  useFindSimilarTracks,
  useTrackDatasets,
  useTrackGeometry,
} from "../hooks/useTracks";
import { tracksService } from "../services/tracks.service";
import type {
  SimilarityMetric,
  SimilarTrackItem,
  TrackBuildParams,
  TrackClusterItem,
  TrackClustersResponse,
  TrackDatasetSuggestedColumns,
  TrackGeometryResponse,
  TrackOverlayItem,
  TrackSimilarResponse,
  TrackSummaryRow,
  TracksListResponse,
} from "../types/tracks.type";

type TracksTab = "tracks" | "similar" | "clusters";

interface ColumnOverrides {
  lat: string;
  lon: string;
  time: string;
  entity: string;
}

interface SimilarTableRow extends SimilarTrackItem {
  color: string | null;
}

interface ClusterTableRow extends TrackClusterItem {
  color: string | null;
}

const EMPTY_COLS: ColumnOverrides = {
  lat: "",
  lon: "",
  time: "",
  entity: "",
};

const METRIC_OPTIONS: ReadonlyArray<{
  value: SimilarityMetric;
  label: string;
}> = [
  { value: "dtw", label: "DTW (alineación temporal flexible)" },
  { value: "frechet", label: "Fréchet discreto (forma + orden)" },
  { value: "hausdorff", label: "Hausdorff (forma, sin orden)" },
  { value: "pointwise", label: "Punto a punto (rápido)" },
];

const COLUMN_FIELDS: ReadonlyArray<{
  key: keyof ColumnOverrides;
  label: string;
}> = [
  { key: "lat", label: "Latitud" },
  { key: "lon", label: "Longitud" },
  { key: "time", label: "Tiempo" },
  { key: "entity", label: "Entidad / ID de track" },
];

/**
 * Full-page workspace for reconstructing entity tracks from datasets,
 * inspecting 2D/3D trajectories and zone crossings, searching similar tracks,
 * and clustering recurrent routes.
 */
export function TracksPage() {
  const [searchParams] = useSearchParams();
  const initialDataset = searchParams.get("dataset")?.trim() ?? "";

  const toast = useToast();
  const datasetFieldId = useId();
  const gapFieldId = useId();
  const minPtsFieldId = useId();
  const whereFieldId = useId();
  const metricFieldId = useId();
  const radiusFieldId = useId();
  const thresholdFieldId = useId();
  const dirSensFieldId = useId();

  const datasetsQuery = useTrackDatasets();
  const buildMutation = useBuildTracks();
  const geometryMutation = useTrackGeometry();
  const similarMutation = useFindSimilarTracks();
  const clusterMutation = useClusterTracks();

  const [dataset, setDataset] = useState(initialDataset);
  const [cols, setCols] = useState<ColumnOverrides>(EMPTY_COLS);
  const [maxGapS, setMaxGapS] = useState("900");
  const [minPoints, setMinPoints] = useState("5");
  const [where, setWhere] = useState("");
  const [search, setSearch] = useState("");

  const [list, setList] = useState<TracksListResponse | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [geom, setGeom] = useState<TrackGeometryResponse | null>(null);
  const [overlays, setOverlays] = useState<Record<string, TrackOverlayItem>>(
    {},
  );
  const [sim, setSim] = useState<TrackSimilarResponse | null>(null);
  const [clusters, setClusters] = useState<TrackClustersResponse | null>(null);

  const [metric, setMetric] = useState<SimilarityMetric>("dtw");
  const [radiusM, setRadiusM] = useState("500");
  const [thresholdM, setThresholdM] = useState("1000");
  const [dirSensitive, setDirSensitive] = useState(false);

  const [tab, setTab] = useState<TracksTab>("tracks");
  const [is3D, setIs3D] = useState(true);
  const [isOverlayLoading, setIsOverlayLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const buildSeqRef = useRef(0);
  const geomSeqRef = useRef(0);
  const overlaySeqRef = useRef(0);
  const overlayAbortRef = useRef<AbortController | null>(null);

  const abortPendingOverlays = useCallback(() => {
    overlaySeqRef.current += 1;
    overlayAbortRef.current?.abort();
    overlayAbortRef.current = null;
    setIsOverlayLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      overlaySeqRef.current += 1;
      overlayAbortRef.current?.abort();
    };
  }, []);

  const datasets = useMemo(
    () => datasetsQuery.data ?? [],
    [datasetsQuery.data],
  );

  const selectedDatasetMeta = useMemo(
    () => datasets.find((d) => d.name === dataset),
    [datasets, dataset],
  );

  const suggestedCols: TrackDatasetSuggestedColumns =
    selectedDatasetMeta?.suggested ?? {};

  const isBusy =
    buildMutation.isPending ||
    geometryMutation.isPending ||
    similarMutation.isPending ||
    clusterMutation.isPending ||
    isOverlayLoading;

  const buildBaseParams = useCallback(
    (
      targetDataset: string,
      targetCols: ColumnOverrides,
    ): TrackBuildParams => {
      const parsedGap = Number(maxGapS);
      const parsedMinPts = Number(minPoints);
      return {
        dataset: targetDataset.trim(),
        lat: targetCols.lat || undefined,
        lon: targetCols.lon || undefined,
        time: targetCols.time || undefined,
        entity: targetCols.entity || undefined,
        max_gap_s: Number.isFinite(parsedGap) ? parsedGap : 900,
        min_points: Number.isFinite(parsedMinPts) ? parsedMinPts : 5,
        where: where.trim() || undefined,
      };
    },
    [maxGapS, minPoints, where],
  );

  const runLoad = useCallback(
    async (
      targetDataset: string,
      targetCols: ColumnOverrides,
      targetSearch: string,
    ) => {
      const trimmed = targetDataset.trim();
      if (!trimmed) {
        return;
      }
      const seq = ++buildSeqRef.current;
      geomSeqRef.current += 1;
      geometryMutation.abort();
      abortPendingOverlays();

      setErrorMsg(null);
      setSelectedTrackId(null);
      setGeom(null);
      setOverlays({});
      setSim(null);
      setClusters(null);
      setTab("tracks");

      try {
        const res = await buildMutation.mutateAsync({
          ...buildBaseParams(trimmed, targetCols),
          limit: 1000,
          search: targetSearch.trim() || undefined,
        });
        if (seq !== buildSeqRef.current) {
          return;
        }
        setList(res);
      } catch (err) {
        if (isAbortError(err) || seq !== buildSeqRef.current) {
          return;
        }
        const msg = getErrorMessage(err, "No se pudieron construir los tracks.");
        setErrorMsg(msg);
        toast.error(msg);
      }
    },
    [abortPendingOverlays, buildBaseParams, buildMutation, geometryMutation, toast],
  );

  const autoLoadedInitialRef = useRef(false);
  useEffect(() => {
    if (initialDataset && !autoLoadedInitialRef.current) {
      autoLoadedInitialRef.current = true;
      void runLoad(initialDataset, EMPTY_COLS, "");
    }
  }, [initialDataset, runLoad]);

  const handleDatasetSelectChange = (nextDataset: string) => {
    abortPendingOverlays();
    setDataset(nextDataset);
    setCols(EMPTY_COLS);
    if (nextDataset.trim()) {
      void runLoad(nextDataset, EMPTY_COLS, search);
    }
  };

  const handleSelectTrack = useCallback(
    async (trackId: string, preserveComparison = false) => {
      if (!dataset.trim()) {
        return;
      }
      const seq = ++geomSeqRef.current;
      setErrorMsg(null);
      setSelectedTrackId(trackId);
      if (!preserveComparison) {
        abortPendingOverlays();
        setOverlays({});
        setSim(null);
      }

      try {
        const result = await geometryMutation.mutateAsync({
          ...buildBaseParams(dataset, cols),
          track_id: trackId,
        });
        if (seq !== geomSeqRef.current) {
          return;
        }
        setGeom(result);
      } catch (err) {
        if (isAbortError(err) || seq !== geomSeqRef.current) {
          return;
        }
        const msg = getErrorMessage(
          err,
          "No se pudo cargar la geometría del track.",
        );
        setErrorMsg(msg);
        toast.error(msg);
      }
    },
    [abortPendingOverlays, buildBaseParams, cols, dataset, geometryMutation, toast],
  );

  const handleFindSimilar = async () => {
    if (!selectedTrackId || !dataset.trim()) {
      return;
    }
    abortPendingOverlays();
    const controller = new AbortController();
    overlayAbortRef.current = controller;
    const mySeq = overlaySeqRef.current;

    setErrorMsg(null);
    const base = buildBaseParams(dataset, cols);
    const parsedRadius = Number(radiusM);

    try {
      const res = await similarMutation.mutateAsync({
        ...base,
        track_id: selectedTrackId,
        metric,
        top_k: 15,
        radius_m: Number.isFinite(parsedRadius) ? parsedRadius : 500,
        direction_sensitive: dirSensitive,
      });
      if (controller.signal.aborted || overlaySeqRef.current !== mySeq) {
        return;
      }

      const top = res.results.slice(0, 6);
      setIsOverlayLoading(true);
      const geometries = await Promise.all(
        top.map((item) =>
          tracksService.getGeometry(
            {
              ...base,
              track_id: item.track_id,
            },
            controller.signal,
          ),
        ),
      );
      if (controller.signal.aborted || overlaySeqRef.current !== mySeq) {
        return;
      }

      const nextOverlays: Record<string, TrackOverlayItem> = {};
      top.forEach((item, index) => {
        nextOverlays[item.track_id] = {
          track_id: item.track_id,
          coords: geometries[index]?.coords ?? [],
          color: PALETTE[(index + 1) % PALETTE.length],
        };
      });
      setSim(res);
      setOverlays(nextOverlays);
      setTab("similar");
    } catch (err) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        overlaySeqRef.current !== mySeq
      ) {
        return;
      }
      const msg = getErrorMessage(
        err,
        "No se pudieron buscar tracks similares.",
      );
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      if (overlaySeqRef.current === mySeq) {
        setIsOverlayLoading(false);
      }
    }
  };

  const handleCluster = async () => {
    if (!dataset.trim()) {
      return;
    }
    abortPendingOverlays();
    const controller = new AbortController();
    overlayAbortRef.current = controller;
    const mySeq = overlaySeqRef.current;

    setErrorMsg(null);
    const base = buildBaseParams(dataset, cols);
    const parsedThreshold = Number(thresholdM);

    try {
      const res = await clusterMutation.mutateAsync({
        ...base,
        threshold_m: Number.isFinite(parsedThreshold) ? parsedThreshold : 1000,
        direction_sensitive: dirSensitive,
      });
      if (controller.signal.aborted || overlaySeqRef.current !== mySeq) {
        return;
      }

      const reps = res.clusters.slice(0, 10);
      setIsOverlayLoading(true);
      const geometries = await Promise.all(
        reps.map((item) =>
          tracksService.getGeometry(
            {
              ...base,
              track_id: item.representative,
            },
            controller.signal,
          ),
        ),
      );
      if (controller.signal.aborted || overlaySeqRef.current !== mySeq) {
        return;
      }

      const nextOverlays: Record<string, TrackOverlayItem> = {};
      reps.forEach((item, index) => {
        nextOverlays[item.representative] = {
          track_id: item.representative,
          coords: geometries[index]?.coords ?? [],
          color: PALETTE[index % PALETTE.length],
          label: `Ruta ${item.cluster} (${item.size} tracks)`,
        };
      });
      setClusters(res);
      setOverlays(nextOverlays);
      setGeom(null);
      setSelectedTrackId(null);
      setTab("clusters");
    } catch (err) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        overlaySeqRef.current !== mySeq
      ) {
        return;
      }
      const msg = getErrorMessage(err, "No se pudieron agrupar las rutas.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      if (overlaySeqRef.current === mySeq) {
        setIsOverlayLoading(false);
      }
    }
  };

  const trackColumns = useMemo<TableColumn<TrackSummaryRow>[]>(
    () => [
      { key: "track_id", header: "Track" },
      { key: "entity", header: "Entidad" },
      {
        key: "points",
        header: "Puntos",
        render: (value) => fmtNum(Number(value)),
      },
      {
        key: "start",
        header: "Inicio",
        render: (value) => fmtEpoch(Number(value)),
      },
      {
        key: "duration_s",
        header: "Duración",
        render: (value) => fmtDur(Number(value)),
      },
      {
        key: "length_m",
        header: "Longitud",
        render: (value) => fmtDist(Number(value)),
      },
      {
        key: "avg_speed_kmh",
        header: "Vel. prom km/h",
        render: (value) => (value != null ? fmtNum(Number(value), 1) : "—"),
      },
      {
        key: "p95_speed_kmh",
        header: "P95 km/h",
        render: (value) => (value != null ? fmtNum(Number(value), 1) : "—"),
      },
      {
        key: "straightness",
        header: "Rectitud",
        render: (value) => (value != null ? String(value) : "—"),
      },
    ],
    [],
  );

  const similarRows = useMemo<SimilarTableRow[]>(
    () =>
      (sim?.results ?? []).map((item, index) => ({
        ...item,
        color: index < 6 ? PALETTE[(index + 1) % PALETTE.length] : null,
      })),
    [sim],
  );

  const similarColumns = useMemo<TableColumn<SimilarTableRow>[]>(
    () => [
      {
        key: "color",
        header: "",
        width: 36,
        render: (value) =>
          value ? <span style={{ color: String(value) }}>━━</span> : null,
      },
      { key: "track_id", header: "Track" },
      { key: "entity", header: "Entidad" },
      {
        key: "distance_m",
        header: `Distancia ${sim?.metric ?? metric}`,
        render: (value) => fmtDist(Number(value)),
      },
      {
        key: "similarity",
        header: "Similitud",
        render: (value) => `${fmtNum(Number(value) * 100, 1)}%`,
      },
      {
        key: "coverage",
        header: "Cobertura compartida",
        render: (value) => `${fmtNum(Number(value) * 100, 0)}%`,
      },
      {
        key: "reversed",
        header: "Sentido inverso",
        render: (value) => (value ? "sí" : "no"),
      },
      {
        key: "start",
        header: "Inicio",
        render: (value) => fmtEpoch(Number(value)),
      },
      {
        key: "length_m",
        header: "Longitud",
        render: (value) => fmtDist(Number(value)),
      },
    ],
    [sim?.metric, metric],
  );

  const clusterRows = useMemo<ClusterTableRow[]>(
    () =>
      (clusters?.clusters ?? []).map((item, index) => ({
        ...item,
        color: index < 10 ? PALETTE[index % PALETTE.length] : null,
      })),
    [clusters],
  );

  const clusterColumns = useMemo<TableColumn<ClusterTableRow>[]>(
    () => [
      {
        key: "color",
        header: "",
        width: 36,
        render: (value) =>
          value ? <span style={{ color: String(value) }}>━━</span> : null,
      },
      { key: "cluster", header: "Ruta" },
      { key: "size", header: "Tracks" },
      { key: "entities", header: "Entidades" },
      { key: "representative", header: "Representante" },
      {
        key: "mean_internal_m",
        header: "Dispersión media",
        render: (value) => fmtDist(Number(value)),
      },
      {
        key: "members",
        header: "Miembros",
        render: (value) =>
          Array.isArray(value) ? value.slice(0, 12).join(", ") : "",
      },
    ],
    [],
  );

  const stats = list?.stats ?? {};
  const availableDatasetColumns = selectedDatasetMeta?.columns ?? [];
  const hasDatasetInOptions =
    Boolean(dataset) && datasets.some((d) => d.name === dataset);

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />
      <header className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
        <h1 className="text-lg font-semibold text-primary">
          Tracks, similitud y rutas
        </h1>
        <p className="mt-0.5 text-xs text-secondary">
          Reconstruye trayectorias por entidad (cortes por huecos de tiempo),
          compara tracks tipo radar (DTW, Fréchet, Hausdorff) y agrupa rutas
          recurrentes.
        </p>
      </header>

      {errorMsg && (
        <Alert variant="error" onClose={() => setErrorMsg(null)}>
          {errorMsg}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-5">
          <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
            <div className="flex flex-col gap-3">
              <div>
                <Label htmlFor={datasetFieldId}>Dataset</Label>
                {datasets.length > 0 ? (
                  <select
                    id={datasetFieldId}
                    value={dataset}
                    onChange={(event) =>
                      handleDatasetSelectChange(event.target.value)
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Selecciona un dataset…</option>
                    {!hasDatasetInOptions && dataset && (
                      <option value={dataset}>{dataset}</option>
                    )}
                    {datasets.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                        {item.rows != null ? ` (${fmtNum(item.rows)} filas)` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={datasetFieldId}
                    value={dataset}
                    onChange={(event) => {
                      setDataset(event.target.value);
                      setCols(EMPTY_COLS);
                    }}
                    placeholder="Nombre del dataset (ej: ais_tracks)"
                  />
                )}
              </div>

              {dataset.trim() && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {COLUMN_FIELDS.map(({ key, label }) => {
                    const hint = `auto: ${suggestedCols[key] || "—"}`;
                    const fieldId = `${datasetFieldId}-${key}`;
                    return (
                      <div key={key}>
                        <Label htmlFor={fieldId}>{label}</Label>
                        {availableDatasetColumns.length > 0 ? (
                          <select
                            id={fieldId}
                            value={cols[key]}
                            onChange={(event) =>
                              setCols((prev) => ({
                                ...prev,
                                [key]: event.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">{hint}</option>
                            {availableDatasetColumns.map((colName) => (
                              <option key={colName} value={colName}>
                                {colName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <Input
                            id={fieldId}
                            value={cols[key]}
                            onChange={(event) =>
                              setCols((prev) => ({
                                ...prev,
                                [key]: event.target.value,
                              }))
                            }
                            placeholder={hint}
                            className="py-1.5 text-xs"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <Label htmlFor={gapFieldId}>Hueco máx. (s)</Label>
                  <Input
                    id={gapFieldId}
                    type="number"
                    value={maxGapS}
                    onChange={(event) => setMaxGapS(event.target.value)}
                    className="py-1.5 text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor={minPtsFieldId}>Mín. puntos</Label>
                  <Input
                    id={minPtsFieldId}
                    type="number"
                    value={minPoints}
                    onChange={(event) => setMinPoints(event.target.value)}
                    className="py-1.5 text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor={whereFieldId}>Filtro SQL</Label>
                  <Input
                    id={whereFieldId}
                    value={where}
                    onChange={(event) => setWhere(event.target.value)}
                    placeholder="velocidad > 5"
                    className="py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!dataset.trim() || isBusy}
                  isLoading={buildMutation.isPending}
                  onClick={() => void runLoad(dataset, cols, search)}
                >
                  Construir tracks
                </Button>
              </div>
            </div>
          </section>

          {list && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatCardWidget label="Tracks" value={fmtNum(stats.tracks)} />
              <StatCardWidget
                label="Entidades"
                value={fmtNum(stats.entities)}
              />
              <StatCardWidget
                label="Recorrido total"
                value={fmtNum(stats.total_km, 2)}
                unit="km"
              />
              <StatCardWidget
                label="Longitud mediana"
                value={fmtDist(stats.median_length_m)}
              />
              <StatCardWidget
                label="Más largo"
                value={fmtDist(stats.max_length_m)}
              />
              <StatCardWidget
                label="Duración mediana"
                value={fmtDur(stats.median_duration_s)}
              />
            </div>
          )}

          {list && (
            <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={metricFieldId}>Métrica de similitud</Label>
                  <select
                    id={metricFieldId}
                    value={metric}
                    onChange={(event) =>
                      setMetric(event.target.value as SimilarityMetric)
                    }
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {METRIC_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label htmlFor={radiusFieldId}>
                    Radio de coincidencia (m)
                  </Label>
                  <Input
                    id={radiusFieldId}
                    type="number"
                    value={radiusM}
                    onChange={(event) => setRadiusM(event.target.value)}
                    className="py-1.5 text-xs"
                  />
                </div>

                <div>
                  <Label htmlFor={thresholdFieldId}>Umbral de ruta (m)</Label>
                  <Input
                    id={thresholdFieldId}
                    type="number"
                    value={thresholdM}
                    onChange={(event) => setThresholdM(event.target.value)}
                    className="py-1.5 text-xs"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <Checkbox
                    id={dirSensFieldId}
                    label="Respetar sentido"
                    checked={dirSensitive}
                    onChange={(event) => setDirSensitive(event.target.checked)}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedTrackId || isBusy}
                  isLoading={similarMutation.isPending}
                  onClick={() => void handleFindSimilar()}
                >
                  Buscar similares al seleccionado
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  isLoading={clusterMutation.isPending}
                  onClick={() => void handleCluster()}
                >
                  Agrupar rutas
                </Button>
              </div>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-3 xl:col-span-7">
          <TracksMap3D
            tracks={list?.tracks ?? []}
            geom={geom}
            overlays={overlays}
            is3D={is3D}
            onToggle3D={() => setIs3D((prev) => !prev)}
            onSelectTrack={(trackId) => void handleSelectTrack(trackId, true)}
          />

          {geom && (
            <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <strong className="text-sm text-primary">
                  {geom.track.track_id}
                </strong>
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-secondary">
                  {fmtDist(geom.track.length_m)}
                </span>
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-secondary">
                  {fmtDur(geom.track.duration_s)}
                </span>
                {geom.track.avg_speed_kmh != null && (
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 text-secondary">
                    {geom.track.avg_speed_kmh} km/h prom.
                  </span>
                )}
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-secondary">
                  {geom.track.points} puntos
                </span>
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-secondary">
                  rectitud {geom.track.straightness ?? "—"}
                </span>
              </div>

              {geom.zones.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-secondary">
                  <span>Secuencia de zonas:</span>
                  {geom.zones.map((z) => (
                    <span
                      key={`${z.zone}-${z.first}`}
                      className="rounded-full border border-border bg-background px-2 py-0.5 text-primary"
                    >
                      {z.zone} · {fmtEpoch(z.first)}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {list && (
        <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-border pb-2">
            <Button
              type="button"
              size="sm"
              variant={tab === "tracks" ? "solid" : "outline"}
              onClick={() => setTab("tracks")}
            >
              Tracks ({fmtNum(list.total)})
            </Button>

            {sim && (
              <Button
                type="button"
                size="sm"
                variant={tab === "similar" ? "solid" : "outline"}
                onClick={() => setTab("similar")}
              >
                Similares a {sim.reference.track_id}
              </Button>
            )}

            {clusters && (
              <Button
                type="button"
                size="sm"
                variant={tab === "clusters" ? "solid" : "outline"}
                onClick={() => setTab("clusters")}
              >
                Rutas ({clusters.clusters.length})
              </Button>
            )}
          </div>

          {tab === "tracks" && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full max-w-xs">
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        void runLoad(dataset, cols, search);
                      }
                    }}
                    placeholder="Buscar entidad…"
                    leftIcon={<IconSearch size={15} />}
                    className="py-1.5 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!dataset.trim() || isBusy}
                  onClick={() => void runLoad(dataset, cols, search)}
                >
                  Buscar
                </Button>
              </div>

              <DataTableWidget
                key="tracks-table"
                data={list.tracks}
                columns={trackColumns}
                rowKey={(row) => row.track_id}
                selectedKey={selectedTrackId}
                onRowClick={(row) => void handleSelectTrack(row.track_id)}
                pageSize={15}
                compact
              />
            </div>
          )}

          {tab === "similar" && sim && (
            <DataTableWidget
              key="similar-table"
              data={similarRows}
              columns={similarColumns}
              rowKey={(row) => row.track_id}
              selectedKey={selectedTrackId}
              onRowClick={(row) => void handleSelectTrack(row.track_id, true)}
              pageSize={15}
              compact
            />
          )}

          {tab === "clusters" && clusters && (
            <DataTableWidget
              key="clusters-table"
              data={clusterRows}
              columns={clusterColumns}
              rowKey={(row) => row.cluster}
              pageSize={15}
              compact
            />
          )}
        </section>
      )}
    </div>
  );
}
