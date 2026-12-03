import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Input, Label, Modal } from "@/components/ui";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useWorkspaceDatasets, useWorkspaceMutations } from "../hooks/useWorkspace";
import { workspaceService } from "../services/workspace.service";
import type { ZoneColumnsDetectResponse, ZonesFromDatasetResponse } from "../types/workspace.types";

export interface ZonesFromDatasetModalProps {
  open: boolean;
  initialDataset?: string;
  onClose: () => void;
  onImported?: () => void;
}

/**
 * Wizard modal converting rows from a DuckDB workspace dataset (with WKT, GeoJSON, or vertex columns)
 * into geographic zones via `/zones/detect/{dataset}` and `/zones/from-dataset`.
 */
export function ZonesFromDatasetModal({
  open,
  initialDataset = "",
  onClose,
  onImported,
}: ZonesFromDatasetModalProps) {
  const datasetsQuery = useWorkspaceDatasets();
  const { importZonesFromDataset } = useWorkspaceMutations();

  const [dataset, setDataset] = useState(initialDataset);
  const [detected, setDetected] = useState<ZoneColumnsDetectResponse | null>(null);
  const [geometryColumn, setGeometryColumn] = useState("");
  const [nameTemplate, setNameTemplate] = useState("");
  const [colorColumn, setColorColumn] = useState("");
  const [keyColumn, setKeyColumn] = useState("");
  const [where, setWhere] = useState("");
  const [replace, setReplace] = useState(false);
  const [preview, setPreview] = useState<ZonesFromDatasetResponse | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !dataset) return;
    let active = true;
    workspaceService
      .detectZoneColumns(dataset)
      .then((res) => {
        if (!active) return;
        setDetectError(null);
        setPreview(null);
        setDetected(res);
        setGeometryColumn(res.geometry ?? res.geometry_candidates?.[0] ?? "");
        setNameTemplate(res.name_template ?? "");
        setColorColumn(res.color ?? "");
        setKeyColumn(res.key ?? "");
      })
      .catch((err) => {
        if (active) {
          setDetected(null);
          setGeometryColumn("");
          setNameTemplate("");
          setColorColumn("");
          setKeyColumn("");
          setDetectError(getErrorMessage(err, "No se pudieron detectar columnas"));
        }
      });
    return () => {
      active = false;
    };
  }, [open, dataset]);

  const datasets = datasetsQuery.data ?? [];

  const runImport = async (dryRun: boolean) => {
    if (!dataset) return;
    setSubmitError(null);
    try {
      const res = await importZonesFromDataset.mutateAsync({
        dataset,
        geometry_column: geometryColumn.trim() || undefined,
        name_template: nameTemplate.trim() || undefined,
        color_column: colorColumn.trim() || undefined,
        key_column: keyColumn.trim() || undefined,
        where: where.trim() || undefined,
        replace,
        dry_run: dryRun,
      });
      if (dryRun) {
        setPreview(res);
      } else {
        onImported?.();
        onClose();
      }
    } catch (err) {
      setSubmitError(getErrorMessage(err, "Error procesando zonas desde dataset"));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Crear zonas desde dataset / tabla"
      subtitle="Detecta columnas WKT, GeoJSON o listas de vértices en el workspace local."
      size="lg"
    >
      <div className="space-y-3 text-xs">
        {detectError && <Alert variant="warning">{detectError}</Alert>}
        {submitError && <Alert variant="error">{submitError}</Alert>}

        <div>
          <Label htmlFor="zfd-dataset">Dataset del workspace</Label>
          <select
            id="zfd-dataset"
            value={dataset}
            onChange={(e) => {
              setDetectError(null);
              setSubmitError(null);
              setPreview(null);
              setDetected(null);
              setGeometryColumn("");
              setNameTemplate("");
              setColorColumn("");
              setKeyColumn("");
              setDataset(e.target.value);
            }}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-primary"
          >
            <option value="">— seleccionar dataset —</option>
            {datasets.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name} ({d.rows ?? 0} filas)
              </option>
            ))}
          </select>
        </div>

        {dataset && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="zfd-geom">Columna de geometría</Label>
              <Input
                id="zfd-geom"
                value={geometryColumn}
                onChange={(e) => setGeometryColumn(e.target.value)}
                placeholder={detected?.geometry_candidates?.join(", ") || "vertices"}
              />
            </div>
            <div>
              <Label htmlFor="zfd-name">Plantilla de nombre</Label>
              <Input
                id="zfd-name"
                value={nameTemplate}
                onChange={(e) => setNameTemplate(e.target.value)}
                placeholder="{nombre}"
              />
            </div>
            <div>
              <Label htmlFor="zfd-color">Columna color (opcional)</Label>
              <Input
                id="zfd-color"
                value={colorColumn}
                onChange={(e) => setColorColumn(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="zfd-key">Columna clave (opcional)</Label>
              <Input
                id="zfd-key"
                value={keyColumn}
                onChange={(e) => setKeyColumn(e.target.value)}
              />
            </div>
          </div>
        )}

        <div>
          <Label htmlFor="zfd-where">Filtro SQL WHERE (opcional)</Label>
          <Input
            id="zfd-where"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
            placeholder="activa = 1"
          />
        </div>

        <Checkbox
          checked={replace}
          onChange={(e) => setReplace(e.target.checked)}
          label="Reemplazar zonas existentes con el mismo nombre"
        />

        {preview && (
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="font-semibold text-primary">
              Previsualización: {preview.parsed} detectadas · {preview.failed} fallida
              {preview.failed === 1 ? "" : "s"}
            </p>
            {preview.preview && preview.preview.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {preview.preview.slice(0, 12).map((item, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded border border-border bg-foreground px-2 py-0.5 text-[11px] text-primary"
                  >
                    {item.color && (
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                    )}
                    <span>
                      {item.name} ({item.type}
                      {item.vertices ? ` · ${item.vertices} vért.` : ""})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!dataset || importZonesFromDataset.isPending}
            onClick={() => void runImport(true)}
          >
            Previsualizar (dry-run)
          </Button>
          <Button
            type="button"
            variant="solid"
            disabled={!dataset || importZonesFromDataset.isPending}
            isLoading={importZonesFromDataset.isPending}
            onClick={() => void runImport(false)}
          >
            Importar zonas
          </Button>
        </div>
      </div>
    </Modal>
  );
}
