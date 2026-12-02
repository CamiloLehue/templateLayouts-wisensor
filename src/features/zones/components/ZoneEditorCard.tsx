import { useId, useMemo, useState, type FormEvent } from "react";
import { Button, Input, Label } from "@/components/ui";
import type { Zone, ZoneUpdateInput } from "../types/zone.types";

function parseNonNegativeMeters(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

/** Props for `ZoneEditorCard`. */
export interface ZoneEditorCardProps {
  zone: Zone;
  disabled?: boolean;
  isSaving?: boolean;
  onUpdate: (id: string, changes: ZoneUpdateInput) => Promise<void>;
}

/**
 * Quick editor card for updating a selected zone's name, color, and kind-specific
 * dimensions (`radius_m` or `buffer_m`) alongside a formatted GeoJSON preview.
 */
export function ZoneEditorCard({
  zone,
  disabled = false,
  isSaving = false,
  onUpdate,
}: ZoneEditorCardProps) {
  const nameId = useId();
  const colorId = useId();
  const radiusId = useId();
  const bufferId = useId();

  const [name, setName] = useState(zone.name);
  const [color, setColor] = useState(zone.color);
  const [radiusM, setRadiusM] = useState(
    String(zone.properties?.radius_m ?? 500),
  );
  const [bufferM, setBufferM] = useState(
    String(zone.properties?.buffer_m ?? 200),
  );
  const [prevZone, setPrevZone] = useState(zone);

  if (
    zone.id !== prevZone.id ||
    zone.name !== prevZone.name ||
    zone.color !== prevZone.color ||
    zone.properties?.radius_m !== prevZone.properties?.radius_m ||
    zone.properties?.buffer_m !== prevZone.properties?.buffer_m
  ) {
    setPrevZone(zone);
    setName(zone.name);
    setColor(zone.color);
    setRadiusM(String(zone.properties?.radius_m ?? 500));
    setBufferM(String(zone.properties?.buffer_m ?? 200));
  }

  const geoJsonPreview = useMemo(
    () =>
      JSON.stringify(
        {
          type: "Feature",
          geometry: zone.geometry,
          properties: {
            name: zone.name,
            ...(zone.properties ?? {}),
          },
        },
        null,
        2,
      ),
    [zone],
  );

  const isLocked = disabled || isSaving;
  const trimmedName = name.trim();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLocked || !trimmedName) {
      return;
    }

    const nextProperties = {
      ...(zone.properties ?? {}),
      ...(zone.kind === "circle"
        ? { radius_m: parseNonNegativeMeters(radiusM) }
        : {}),
      ...(zone.kind === "corridor"
        ? { buffer_m: parseNonNegativeMeters(bufferM) }
        : {}),
    };

    await onUpdate(zone.id, {
      name: trimmedName,
      color,
      geometry: zone.geometry,
      properties: nextProperties,
    });
  };

  return (
    <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold text-primary">
          Editar {zone.name}
        </h3>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={nameId} required>
              Nombre
            </Label>
            <Input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={isLocked}
            />
          </div>

          <div>
            <Label htmlFor={colorId}>Color</Label>
            <div className="flex items-center gap-2">
              <input
                id={colorId}
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                disabled={isLocked}
                className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-background p-1 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span className="font-mono text-xs text-secondary">{color}</span>
            </div>
          </div>

          {zone.kind === "circle" && (
            <div className="sm:col-span-2">
              <Label htmlFor={radiusId}>Radio (m)</Label>
              <Input
                id={radiusId}
                type="number"
                min={0}
                value={radiusM}
                onChange={(event) => setRadiusM(event.target.value)}
                disabled={isLocked}
              />
            </div>
          )}

          {zone.kind === "corridor" && (
            <div className="sm:col-span-2">
              <Label htmlFor={bufferId}>Ancho (m)</Label>
              <Input
                id={bufferId}
                type="number"
                min={0}
                value={bufferM}
                onChange={(event) => setBufferM(event.target.value)}
                disabled={isLocked}
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            variant="solid"
            disabled={isLocked || !trimmedName}
            isLoading={isSaving}
            loadingText="Guardando…"
          >
            Guardar cambios
          </Button>
        </div>
      </form>

      <pre className="mt-3 max-h-48 overflow-auto rounded-lg border border-border bg-background p-2.5 font-mono text-[11px] text-secondary">
        {geoJsonPreview}
      </pre>
    </section>
  );
}
