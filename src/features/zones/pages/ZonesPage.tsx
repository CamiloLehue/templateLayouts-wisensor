import { useCallback, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  IconClipboardText,
  IconDatabase,
  IconDownload,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import {
  Alert,
  Button,
  HelpHint,
  Input,
  Label,
  WorkflowContextBar,
} from "@/components/ui";
import { AnalyzerSessionBridge, usePermissions } from "@/features/auth";
import { ZonesFromDatasetModal } from "@/features/workspace/components/ZonesFromDatasetModal";
import { useToast } from "@/libs/sonner";
import { PALETTE } from "@/utils/format";
import { ZoneEditorCard } from "../components/ZoneEditorCard";
import { ZoneImportModal } from "../components/ZoneImportModal";
import { ZoneMap3D, type DraftPoint } from "../components/ZoneMap3D";
import {
  useBulkDeleteZones,
  useCreateZone,
  useDeleteZone,
  useExportZones,
  useImportZonesFile,
  useImportZonesJson,
  useUpdateZone,
  useZonesList,
} from "../hooks/useZones";
import {
  formatZoneKindLabel,
  visibleZoneColor,
  zoneMatches,
} from "../libs/zoneGeometry";
import type {
  ZoneGeometry,
  ZoneKind,
  ZoneProperties,
  ZoneUpdateInput,
} from "../types/zone.types";

const DRAW_MODES: ReadonlyArray<{ kind: ZoneKind; label: string }> = [
  { kind: "polygon", label: "Polígono" },
  { kind: "circle", label: "Círculo" },
  { kind: "corridor", label: "Corredor" },
];

const DRAW_INSTRUCTIONS: Record<ZoneKind, string> = {
  polygon: "Haz clic en el mapa para agregar vértices (mínimo 3).",
  circle: "Haz clic en el mapa para ubicar el centro del círculo.",
  corridor: "Haz clic en el mapa para trazar la ruta (mínimo 2 puntos).",
};

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

/**
 * Full-page management workspace for geographic zones (polygons, circles,
 * and corridors) with interactive 2D/3D Mapbox visualization and GeoJSON import/export.
 */
export function ZonesPage() {
  const { canMutate, isReadOnly } = usePermissions();
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const radiusId = useId();
  const bufferId = useId();
  const colorId = useId();

  const zonesQuery = useZonesList();
  const createMutation = useCreateZone();
  const updateMutation = useUpdateZone();
  const deleteMutation = useDeleteZone();
  const bulkDeleteMutation = useBulkDeleteZones();
  const importFileMutation = useImportZonesFile();
  const importJsonMutation = useImportZonesJson();
  const exportMutation = useExportZones();

  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState<ZoneKind | null>(null);
  const [draftPoints, setDraftPoints] = useState<DraftPoint[]>([]);
  const [draftName, setDraftName] = useState("");
  const [draftRadiusM, setDraftRadiusM] = useState("1000");
  const [draftBufferM, setDraftBufferM] = useState("300");
  const [draftColor, setDraftColor] = useState<string>(PALETTE[0]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDatasetModalOpen, setIsDatasetModalOpen] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(new URLSearchParams(window.location.search).get("fromDataset")),
  );
  const [initialFromDataset] = useState(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("fromDataset") ?? ""
      : "",
  );
  const [fitKey, setFitKey] = useState(0);
  const [is3D, setIs3D] = useState(true);

  const allZones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const filteredZones = useMemo(
    () => allZones.filter((zone) => zoneMatches(zone, filter)),
    [allZones, filter],
  );
  const selectedZone = useMemo(
    () => filteredZones.find((zone) => zone.id === selectedId) ?? null,
    [filteredZones, selectedId],
  );

  const parsedRadiusM = useMemo(() => {
    const num = Number(draftRadiusM);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [draftRadiusM]);

  const parsedBufferM = useMemo(() => {
    const num = Number(draftBufferM);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [draftBufferM]);

  const hasEnoughPoints = useMemo(() => {
    if (drawMode === "polygon") return draftPoints.length >= 3;
    if (drawMode === "circle") return draftPoints.length === 1;
    if (drawMode === "corridor") return draftPoints.length >= 2;
    return false;
  }, [drawMode, draftPoints.length]);

  const canSaveDraft =
    canMutate &&
    drawMode !== null &&
    Boolean(draftName.trim()) &&
    hasEnoughPoints &&
    !createMutation.isPending;

  const handleToggleMode = (kind: ZoneKind) => {
    if (!canMutate) {
      return;
    }
    setDrawMode((prev) => (prev === kind ? null : kind));
    setDraftPoints([]);
  };

  const handleAddDraftPoint = useCallback(
    (point: DraftPoint) => {
      if (!canMutate || drawMode === null) {
        return;
      }
      if (drawMode === "circle") {
        setDraftPoints([point]);
      } else {
        setDraftPoints((prev) => [...prev, point]);
      }
    },
    [canMutate, drawMode],
  );

  const handleSaveDraft = async () => {
    if (!canSaveDraft || drawMode === null) {
      return;
    }

    let geometry: ZoneGeometry;
    const properties: ZoneProperties = {};

    if (drawMode === "polygon") {
      const coords = [...draftPoints, draftPoints[0]].map((p) => [p.lon, p.lat]);
      geometry = { type: "Polygon", coordinates: [coords] };
    } else if (drawMode === "circle") {
      geometry = {
        type: "Point",
        coordinates: [draftPoints[0].lon, draftPoints[0].lat],
      };
      properties.radius_m = parsedRadiusM;
    } else {
      geometry = {
        type: "LineString",
        coordinates: draftPoints.map((p) => [p.lon, p.lat]),
      };
      properties.buffer_m = parsedBufferM;
    }

    try {
      const created = await createMutation.mutateAsync({
        name: draftName.trim(),
        color: draftColor,
        geometry,
        properties,
      });
      setDrawMode(null);
      setDraftPoints([]);
      setDraftName("");
      setDraftColor(PALETTE[(allZones.length + 1) % PALETTE.length]);
      setSelectedId(created.id);
      toast.success("Zona creada");
    } catch (err) {
      toast.error(extractErrorMessage(err, "No se pudo crear la zona."));
    }
  };

  const handleImportFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !canMutate) {
      return;
    }
    try {
      await importFileMutation.mutateAsync({ file });
      setFitKey((k) => k + 1);
      toast.success("Zonas importadas");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Error al importar archivo GeoJSON."));
    }
  };

  const handleImportJson = async (geojson: unknown) => {
    if (!canMutate) {
      return;
    }
    await importJsonMutation.mutateAsync({ geojson, replace: false });
    setFitKey((k) => k + 1);
    toast.success("Zonas importadas");
  };

  const handleExport = async () => {
    try {
      await exportMutation.mutateAsync();
      toast.success("GeoJSON exportado");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Error al exportar zonas."));
    }
  };

  const handleDeleteZone = async (id: string, name: string) => {
    if (!canMutate) {
      return;
    }
    if (!window.confirm(`¿Eliminar ${name}?`)) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(id);
      if (selectedId === id) {
        setSelectedId(null);
      }
      toast.success("Zona eliminada");
    } catch (err) {
      toast.error(extractErrorMessage(err, "No se pudo eliminar la zona."));
    }
  };

  const handleBulkDelete = async () => {
    if (!canMutate || filteredZones.length === 0) {
      return;
    }
    if (
      !window.confirm(
        `¿Eliminar las ${filteredZones.length} zonas filtradas?`,
      )
    ) {
      return;
    }
    const ids = filteredZones.map((zone) => zone.id);
    try {
      await bulkDeleteMutation.mutateAsync(ids);
      setFilter("");
      if (selectedId && ids.includes(selectedId)) {
        setSelectedId(null);
      }
      toast.success("Zonas eliminadas");
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "No se pudieron eliminar las zonas."),
      );
    }
  };

  const handleUpdateZone = async (id: string, changes: ZoneUpdateInput) => {
    if (!canMutate) {
      return;
    }
    try {
      await updateMutation.mutateAsync({ id, payload: changes });
      toast.success("Zona actualizada");
    } catch (err) {
      toast.error(extractErrorMessage(err, "No se pudo actualizar la zona."));
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />
      <WorkflowContextBar
        title="Configuración de centros"
        currentStep="zones"
        steps={[
          { id: "sites", label: "1. Centros y NVR", to: "/sitios" },
          { id: "zones", label: "2. Zonas geográficas", to: "/zonas" },
          { id: "site360", label: "3. Vista 360", to: "/360" },
        ]}
        nextStep={{ label: "Asignar zonas en Centros", to: "/sitios" }}
      />
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-primary">
              Zonas geográficas
            </h1>
            {isReadOnly && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-secondary">
                Solo lectura
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-secondary">
            Defina áreas de interés como JSON/GeoJSON o dibujándolas en el mapa:
            polígonos, círculos (radio en metros) y corredores (ruta con ancho).
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo se usan estas zonas?"
              description="Las zonas creadas o importadas aquí se pueden vincular a reglas de intrusión en Live, asignar por centro en Sitios y evaluar en Análisis por zonas."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.geojson"
            onChange={handleImportFileChange}
            disabled={!canMutate || importFileMutation.isPending}
            className="hidden"
            aria-label="Importar archivo GeoJSON"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<IconUpload size={15} />}
            disabled={!canMutate || importFileMutation.isPending}
            isLoading={importFileMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            Importar GeoJSON
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<IconDatabase size={15} />}
            disabled={!canMutate}
            onClick={() => setIsDatasetModalOpen(true)}
            title="Convertir filas de un dataset del Workspace en zonas"
          >
            Desde dataset / tabla
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<IconClipboardText size={15} />}
            disabled={!canMutate}
            onClick={() => setIsImportModalOpen(true)}
          >
            Pegar JSON
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<IconDownload size={15} />}
            isLoading={exportMutation.isPending}
            onClick={handleExport}
          >
            Exportar JSON
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <aside className="flex flex-col gap-4 xl:col-span-4">
          <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold text-primary">
              Dibujar nueva zona
            </h2>

            <div className="flex flex-wrap gap-2">
              {DRAW_MODES.map(({ kind, label }) => (
                <Button
                  key={kind}
                  type="button"
                  size="sm"
                  variant={drawMode === kind ? "solid" : "outline"}
                  disabled={!canMutate}
                  onClick={() => handleToggleMode(kind)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {drawMode !== null && (
              <div className="mt-3 space-y-3 border-t border-border pt-3">
                <p className="text-xs text-secondary">
                  {DRAW_INSTRUCTIONS[drawMode]} Puntos: {draftPoints.length}
                </p>

                <div>
                  <Label htmlFor={nameId} required>
                    Nombre
                  </Label>
                  <Input
                    id={nameId}
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    placeholder="Ej: Peaje Norte"
                    disabled={!canMutate || createMutation.isPending}
                  />
                </div>

                {drawMode === "circle" && (
                  <div>
                    <Label htmlFor={radiusId}>Radio (m)</Label>
                    <Input
                      id={radiusId}
                      type="number"
                      min={0}
                      value={draftRadiusM}
                      onChange={(event) => setDraftRadiusM(event.target.value)}
                      disabled={!canMutate || createMutation.isPending}
                    />
                  </div>
                )}

                {drawMode === "corridor" && (
                  <div>
                    <Label htmlFor={bufferId}>Ancho a cada lado (m)</Label>
                    <Input
                      id={bufferId}
                      type="number"
                      min={0}
                      value={draftBufferM}
                      onChange={(event) => setDraftBufferM(event.target.value)}
                      disabled={!canMutate || createMutation.isPending}
                    />
                  </div>
                )}

                <div>
                  <Label htmlFor={colorId}>Color</Label>
                  <div className="flex items-center gap-2">
                    <input
                      id={colorId}
                      type="color"
                      value={draftColor}
                      onChange={(event) => setDraftColor(event.target.value)}
                      disabled={!canMutate || createMutation.isPending}
                      className="h-9 w-14 cursor-pointer rounded-lg border border-border bg-background p-1"
                    />
                    <span className="font-mono text-xs text-secondary">
                      {draftColor}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      !canMutate ||
                      draftPoints.length === 0 ||
                      createMutation.isPending
                    }
                    onClick={() =>
                      setDraftPoints((prev) => prev.slice(0, -1))
                    }
                  >
                    Deshacer punto
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      !canMutate ||
                      draftPoints.length === 0 ||
                      createMutation.isPending
                    }
                    onClick={() => setDraftPoints([])}
                  >
                    Limpiar
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="solid"
                    disabled={!canSaveDraft}
                    isLoading={createMutation.isPending}
                    loadingText="Guardando…"
                    onClick={handleSaveDraft}
                  >
                    Guardar zona
                  </Button>
                </div>
              </div>
            )}
          </section>

          <section className="flex max-h-[440px] flex-col rounded-xl border border-border bg-foreground p-4 shadow-xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-primary">
                Zonas ({filteredZones.length}
                {filteredZones.length !== allZones.length
                  ? ` de ${allZones.length}`
                  : ""}
                )
              </h2>
            </div>

            <div className="mb-3 flex items-center gap-2">
              <Input
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                  setFitKey((k) => k + 1);
                }}
                placeholder="Filtrar por nombre o propiedad (ej: 232 ZONA)"
                className="text-xs"
              />
              {filter.trim().length > 0 && filteredZones.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  leftIcon={<IconTrash size={14} />}
                  disabled={!canMutate || bulkDeleteMutation.isPending}
                  isLoading={bulkDeleteMutation.isPending}
                  onClick={handleBulkDelete}
                >
                  Eliminar filtradas
                </Button>
              )}
            </div>

            {zonesQuery.isError && (
              <Alert variant="error" className="mb-2">
                {extractErrorMessage(
                  zonesQuery.error,
                  "Error al cargar las zonas.",
                )}
              </Alert>
            )}

            {zonesQuery.isLoading ? (
              <p className="py-6 text-center text-xs text-secondary">
                Cargando zonas…
              </p>
            ) : filteredZones.length === 0 ? (
              <p className="py-6 text-center text-xs text-secondary">
                {allZones.length === 0
                  ? "No hay zonas definidas aún."
                  : "Ninguna zona coincide con el filtro."}
              </p>
            ) : (
              <div className="space-y-1.5 overflow-y-auto pr-1">
                {filteredZones.map((zone) => {
                  const isSelected = selectedId === zone.id;
                  return (
                    <div
                      key={zone.id}
                      className={`flex items-start gap-2 rounded-lg border px-3 py-2 transition ${
                        isSelected
                          ? "border-blue-500 bg-background"
                          : "border-border bg-background/40 hover:bg-background"
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedId(zone.id)}
                        className="min-w-0 flex-1 cursor-pointer rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 shrink-0 rounded-xs"
                            style={{
                              backgroundColor: visibleZoneColor(zone.color),
                            }}
                          />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-primary">
                            {zone.name}
                          </span>
                          <span className="rounded bg-foreground px-1.5 py-0.5 text-[11px] text-secondary">
                            {formatZoneKindLabel(zone.kind)}
                          </span>
                        </div>

                        {zone.kind === "circle" &&
                          zone.properties?.radius_m !== undefined && (
                            <p className="mt-1 text-xs text-secondary">
                              radio {zone.properties.radius_m} m
                            </p>
                          )}
                        {zone.kind === "corridor" &&
                          zone.properties?.buffer_m !== undefined && (
                            <p className="mt-1 text-xs text-secondary">
                              ancho ±{zone.properties.buffer_m} m
                            </p>
                          )}
                      </button>

                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        aria-label={`Eliminar ${zone.name}`}
                        disabled={!canMutate || deleteMutation.isPending}
                        onClick={() => void handleDeleteZone(zone.id, zone.name)}
                        className="shrink-0 px-2 py-0.5 text-xs"
                      >
                        ✕
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {selectedZone && (
            <ZoneEditorCard
              key={selectedZone.id}
              zone={selectedZone}
              disabled={!canMutate}
              isSaving={updateMutation.isPending}
              onUpdate={handleUpdateZone}
            />
          )}
        </aside>

        <main className="xl:col-span-8">
          <ZoneMap3D
            zones={filteredZones}
            selectedId={selectedId}
            onSelectZone={setSelectedId}
            drawMode={drawMode}
            draftPoints={draftPoints}
            draftColor={draftColor}
            draftRadiusM={parsedRadiusM}
            draftBufferM={parsedBufferM}
            onAddDraftPoint={handleAddDraftPoint}
            fitKey={fitKey}
            is3D={is3D}
            onToggle3D={() => setIs3D((prev) => !prev)}
          />
        </main>
      </div>

      <ZoneImportModal
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        isImporting={importJsonMutation.isPending}
        onImport={handleImportJson}
      />

      {isDatasetModalOpen && (
        <ZonesFromDatasetModal
          open
          initialDataset={initialFromDataset}
          onClose={() => setIsDatasetModalOpen(false)}
          onImported={() => setFitKey((prev) => prev + 1)}
        />
      )}
    </div>
  );
}
