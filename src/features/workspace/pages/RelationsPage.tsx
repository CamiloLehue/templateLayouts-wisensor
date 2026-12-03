import { useState } from "react";
import { IconCirclesRelation, IconGitMerge, IconRadar } from "@tabler/icons-react";
import { useNavigate } from "react-router";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import { DataTableWidget } from "@/components/widgets";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { getErrorMessage } from "@/services/analyzerHttp";
import { fmtDur, fmtEpoch, fmtNum } from "@/utils/format";
import { GeoColumnsSelector } from "../components/GeoColumnsSelector";
import { RelationsGraphSvg } from "../components/RelationsGraphSvg";
import { useWorkspaceDatasets } from "../hooks/useWorkspace";
import { workspaceService } from "../services/workspace.service";
import type {
  CorrelateResponse,
  DiscoverRelationsResponse,
  GeoColumnsSelection,
  RelationCandidate,
} from "../types/workspace.types";

type RelationsTab = "discover" | "correlate" | "harmonize";

/**
 * Automatic schema & spatio-temporal relationship discovery (`/relaciones`):
 * Shared keys + graph visualization, A-vs-B spatial correlation, and multi-source harmonization.
 */
export default function RelationsPage() {
  const navigate = useNavigate();
  const { canMutate } = usePermissions();
  const datasetsQuery = useWorkspaceDatasets();
  const datasets = datasetsQuery.data ?? [];

  const [tab, setTab] = useState<RelationsTab>("discover");
  const [chosen, setChosen] = useState<string[]>([]);
  const [minScore, setMinScore] = useState("0.45");
  const [includeDerived, setIncludeDerived] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoverRelationsResponse | null>(null);

  const [dsA, setDsA] = useState("");
  const [dsB, setDsB] = useState("");
  const [colsA, setColsA] = useState<GeoColumnsSelection>({});
  const [colsB, setColsB] = useState<GeoColumnsSelection>({});
  const [distanceM, setDistanceM] = useState("200");
  const [timeS, setTimeS] = useState("30");
  const [saveCorr, setSaveCorr] = useState(false);
  const [corr, setCorr] = useState<CorrelateResponse | null>(null);

  const [harmList, setHarmList] = useState<string[]>([]);
  const [harmName, setHarmName] = useState("observaciones_unificadas");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleItem = (arr: string[], setArr: (next: string[]) => void, val: string) => {
    setArr(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const runDiscover = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await workspaceService.discoverRelations({
        datasets: chosen.length ? chosen : undefined,
        min_score: Number(minScore) || 0.45,
        include_derived: includeDerived,
      });
      setDiscovered(res);
    } catch (err) {
      setError(getErrorMessage(err, "Error descubriendo relaciones"));
    } finally {
      setBusy(false);
    }
  };

  const runJoin = async (cand: RelationCandidate) => {
    setBusy(true);
    setError(null);
    try {
      const created = await workspaceService.createJoin({
        left_dataset: cand.left_dataset,
        left_column: cand.left_column,
        right_dataset: cand.right_dataset,
        right_column: cand.right_column,
        how: "left",
      });
      await datasetsQuery.refetch();
      navigate(`/workspace?dataset=${encodeURIComponent(created.name)}`);
    } catch (err) {
      setError(getErrorMessage(err, "Error creando vista de cruce"));
    } finally {
      setBusy(false);
    }
  };

  const runCorrelate = async () => {
    if (!dsA || !dsB) return;
    setBusy(true);
    setError(null);
    try {
      const res = await workspaceService.correlate({
        dataset_a: dsA,
        dataset_b: dsB,
        distance_m: Number(distanceM) || 200,
        time_s: Number(timeS) || 30,
        cols_a: colsA,
        cols_b: colsB,
        save: saveCorr,
      });
      setCorr(res);
      if (saveCorr) await datasetsQuery.refetch();
    } catch (err) {
      setError(getErrorMessage(err, "Error correlacionando datasets"));
    } finally {
      setBusy(false);
    }
  };

  const runHarmonize = async () => {
    if (harmList.length < 2 || !harmName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await workspaceService.harmonize({
        datasets: harmList,
        name: harmName.trim(),
      });
      await datasetsQuery.refetch();
      navigate(`/workspace?dataset=${encodeURIComponent(created.name)}`);
    } catch (err) {
      setError(getErrorMessage(err, "Error unificando datasets"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <header className="rounded-xl border border-border bg-foreground p-4">
        <h1 className="text-lg font-bold text-primary">
          Relaciones automáticas entre fuentes
        </h1>
        <p className="text-xs text-secondary">
          Deduce vínculos por claves compartidas entre motores distintos, correlaciona entidades espacio-temporalmente y unifica esquemas.
        </p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={tab === "discover" ? "solid" : "outline"}
          leftIcon={<IconCirclesRelation size={14} />}
          onClick={() => setTab("discover")}
        >
          Claves y valores compartidos
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "correlate" ? "solid" : "outline"}
          leftIcon={<IconRadar size={14} />}
          onClick={() => setTab("correlate")}
        >
          Correlación espacio-temporal
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === "harmonize" ? "solid" : "outline"}
          leftIcon={<IconGitMerge size={14} />}
          onClick={() => setTab("harmonize")}
        >
          Unificar fuentes
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {tab === "discover" && (
        <div className="space-y-4">
          <section className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
            <p className="text-secondary">
              Datasets a analizar (vacío = todos):
            </p>
            <div className="flex flex-wrap gap-3">
              {datasets.map((d) => (
                <Checkbox
                  key={d.name}
                  checked={chosen.includes(d.name)}
                  onChange={() => toggleItem(chosen, setChosen, d.name)}
                  label={d.name}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-36">
                <Label htmlFor="rel-min-score">Puntaje mínimo</Label>
                <Input
                  id="rel-min-score"
                  type="number"
                  step="0.05"
                  value={minScore}
                  onChange={(e) => setMinScore(e.target.value)}
                />
              </div>
              <Checkbox
                checked={includeDerived}
                onChange={(e) => setIncludeDerived(e.target.checked)}
                label="Incluir derivados entre sí"
              />
              <Button
                type="button"
                size="sm"
                variant="solid"
                isLoading={busy}
                onClick={() => void runDiscover()}
              >
                Descubrir relaciones
              </Button>
            </div>
          </section>

          {discovered && (
            <>
              <section className="space-y-2 rounded-xl border border-border bg-foreground p-4">
                <h2 className="text-sm font-semibold text-primary">
                  Grafo de relaciones · {discovered.relations.length} candidatas ·{" "}
                  {discovered.columns_analyzed} columnas analizadas
                </h2>
                <RelationsGraphSvg graph={discovered.graph} />
              </section>

              <DataTableWidget
                title="Candidatas de cruce"
                data={discovered.relations}
                pageSize={12}
                columns={[
                  {
                    key: "left_dataset",
                    header: "Origen",
                    render: (_, r) => (
                      <code className="font-mono text-[11px]">
                        {r.left_dataset}.{r.left_column}
                      </code>
                    ),
                  },
                  {
                    key: "right_dataset",
                    header: "Destino",
                    render: (_, r) => (
                      <code className="font-mono text-[11px]">
                        {r.right_dataset}.{r.right_column}
                      </code>
                    ),
                  },
                  { key: "kind", header: "Cardinalidad" },
                  {
                    key: "score",
                    header: "Puntaje",
                    render: (v) => `${fmtNum(Number(v) * 100, 0)}%`,
                  },
                  {
                    key: "shared_values",
                    header: "Valores comunes",
                    render: (v) => fmtNum(v as number),
                  },
                  {
                    key: "examples",
                    header: "Ejemplos",
                    render: (v) => ((v as string[] | undefined) ?? []).slice(0, 4).join(", "),
                  },
                  ...(canMutate
                    ? [
                        {
                          key: "left_column" as const,
                          header: "",
                          render: (_: unknown, row: RelationCandidate) => (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void runJoin(row)}
                            >
                              Crear cruce
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </>
          )}
        </div>
      )}

      {tab === "correlate" && (
        <div className="space-y-4">
          <section className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
            <p className="text-secondary">
              Empareja entidades de dos datasets que estuvieron cerca en espacio y tiempo (ej. radar vs GPS).
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="corr-a">Fuente A</Label>
                <select
                  id="corr-a"
                  value={dsA}
                  onChange={(e) => {
                    setDsA(e.target.value);
                    setColsA({});
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-primary"
                >
                  <option value="">— seleccionar —</option>
                  {datasets.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                {dsA && (
                  <GeoColumnsSelector
                    dataset={dsA}
                    datasets={datasets}
                    value={colsA}
                    onChange={setColsA}
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="corr-b">Fuente B</Label>
                <select
                  id="corr-b"
                  value={dsB}
                  onChange={(e) => {
                    setDsB(e.target.value);
                    setColsB({});
                  }}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-primary"
                >
                  <option value="">— seleccionar —</option>
                  {datasets.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                {dsB && (
                  <GeoColumnsSelector
                    dataset={dsB}
                    datasets={datasets}
                    value={colsB}
                    onChange={setColsB}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="w-36">
                <Label htmlFor="corr-dist">Distancia máx. (m)</Label>
                <Input
                  id="corr-dist"
                  type="number"
                  value={distanceM}
                  onChange={(e) => setDistanceM(e.target.value)}
                />
              </div>
              <div className="w-36">
                <Label htmlFor="corr-win">Ventana tiempo (s)</Label>
                <Input
                  id="corr-win"
                  type="number"
                  value={timeS}
                  onChange={(e) => setTimeS(e.target.value)}
                />
              </div>
              <Checkbox
                checked={saveCorr}
                onChange={(e) => setSaveCorr(e.target.checked)}
                label="Guardar como dataset"
              />
              <Button
                type="button"
                size="sm"
                variant="solid"
                disabled={!dsA || !dsB || busy}
                isLoading={busy}
                onClick={() => void runCorrelate()}
              >
                Correlacionar
              </Button>
            </div>
          </section>

          {corr && (
            <div className="grid gap-4 lg:grid-cols-2">
              <DataTableWidget
                title={`Mejor correspondencia (${fmtNum((corr.best_match_per_entity_a ?? []).length)})`}
                data={corr.best_match_per_entity_a ?? []}
                pageSize={10}
                columns={[
                  { key: "ent_a", header: "Entidad A" },
                  { key: "ent_b", header: "Entidad B" },
                  {
                    key: "confidence",
                    header: "Confianza",
                    render: (v) => `${fmtNum(Number(v) * 100, 1)}%`,
                  },
                  {
                    key: "avg_distance_m",
                    header: "Dist. prom.",
                    render: (v) => `${fmtNum(v as number, 0)} m`,
                  },
                  {
                    key: "first_t",
                    header: "Desde",
                    render: (v) => fmtEpoch(v as number | null),
                  },
                  {
                    key: "overlap_s",
                    header: "Solapamiento",
                    render: (v) => fmtDur(v as number | null),
                  },
                ]}
              />

              <DataTableWidget
                title={`Todos los pares (${fmtNum(corr.pairs_total)})`}
                data={corr.pairs}
                pageSize={10}
                columns={[
                  { key: "ent_a", header: "A" },
                  { key: "ent_b", header: "B" },
                  {
                    key: "confidence",
                    header: "Confianza",
                    render: (v) => `${fmtNum(Number(v) * 100, 1)}%`,
                  },
                  { key: "matches", header: "Coincidencias" },
                  {
                    key: "avg_distance_m",
                    header: "Dist. prom.",
                    render: (v) => `${fmtNum(v as number, 0)} m`,
                  },
                ]}
              />
            </div>
          )}
        </div>
      )}

      {tab === "harmonize" && (
        <section className="space-y-3 rounded-xl border border-border bg-foreground p-4 text-xs">
          <p className="text-secondary">
            Une datasets con esquema canónico (<code className="font-mono">lat, lon, ts, entity, site, _dataset</code>).
          </p>
          <div className="flex flex-wrap gap-3">
            {datasets.map((d) => (
              <Checkbox
                key={d.name}
                checked={harmList.includes(d.name)}
                onChange={() => toggleItem(harmList, setHarmList, d.name)}
                label={d.name}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-64">
              <Label htmlFor="harm-name">Nombre del dataset unificado</Label>
              <Input
                id="harm-name"
                value={harmName}
                onChange={(e) => setHarmName(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="solid"
              disabled={!canMutate || harmList.length < 2 || !harmName.trim() || busy}
              isLoading={busy}
              onClick={() => void runHarmonize()}
            >
              Unificar
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
