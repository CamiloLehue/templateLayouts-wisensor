import { useCallback, useId, useMemo, useState } from "react";
import { IconPlus, IconRadar, IconTrash } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Input, Label } from "@/components/ui";
import { usePermissions } from "@/features/auth";
import { useToast } from "@/libs/sonner";
import { fmtNum } from "@/utils/format";
import {
  useEstimateRadar,
  useSiteDetail,
  useUpdateSite,
} from "../hooks/useSites";
import type {
  NvrOption,
  SiteChannel,
  SiteDetail,
  SiteLayersConfig,
  SitePin,
} from "../types/site.types";
import { SiteMap3D } from "./SiteMap3D";
import { SiteProvenanceModal } from "./SiteProvenanceModal";

/** Props for `SiteEditor`. */
export interface SiteEditorProps {
  siteId: number;
  nvrs: NvrOption[];
}

interface DraftChannel extends SiteChannel {
  _rowKey: string;
}

interface SiteDraft {
  name: string;
  empresa: string;
  layers: SiteLayersConfig;
  nvr_id: string;
  pre_s: number;
  post_s: number;
  channels: DraftChannel[];
  notes: string;
  pins: SitePin[];
}

let channelRowSeq = 0;

function nextChannelRowKey(): string {
  channelRowSeq += 1;
  return `ch-row-${channelRowSeq}`;
}

function toDraftChannel(ch: SiteChannel): DraftChannel {
  return {
    ...ch,
    zone_ids: [...(ch.zone_ids ?? [])],
    _rowKey: nextChannelRowKey(),
  };
}

function toSiteChannel(ch: DraftChannel): SiteChannel {
  const { _rowKey: _unused, ...siteChannel } = ch;
  void _unused;
  return siteChannel;
}

function buildDraftFromDetail(detail: SiteDetail): SiteDraft {
  return {
    name: detail.name ?? "",
    empresa: detail.empresa ?? "",
    layers: {
      categories: { ...(detail.layers?.categories ?? {}) },
      excluded_zone_ids: [...(detail.layers?.excluded_zone_ids ?? [])],
    },
    nvr_id: detail.nvr_id ?? "",
    pre_s: detail.pre_s ?? 10,
    post_s: detail.post_s ?? 20,
    channels: (detail.channels ?? []).map(toDraftChannel),
    notes: detail.notes ?? "",
    pins: [...(detail.pins ?? [])],
  };
}

function extractErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

/**
 * Full configuration editor for a selected site: identity, 2D/3D layer map,
 * category & zone filters, radar estimation, NVR/channel mapping, and notes.
 */
export function SiteEditor({ siteId, nvrs }: SiteEditorProps) {
  const { canMutate } = usePermissions();
  const toast = useToast();

  const nameId = useId();
  const empresaId = useId();
  const nvrSelectId = useId();
  const preSecondsId = useId();
  const postSecondsId = useId();
  const notesId = useId();

  const detailQuery = useSiteDetail(siteId);
  const updateMutation = useUpdateSite();
  const estimateMutation = useEstimateRadar();

  const [is3D, setIs3D] = useState(true);
  const [draft, setDraft] = useState<SiteDraft | null>(null);
  const [syncedServer, setSyncedServer] = useState<SiteDetail | null>(null);

  const serverDetail = detailQuery.data;
  if (serverDetail && serverDetail !== syncedServer) {
    setSyncedServer(serverDetail);
    setDraft((prev) => {
      if (!prev || syncedServer?.id !== serverDetail.id) {
        return buildDraftFromDetail(serverDetail);
      }
      // Keep unsaved local edits when server name/pins refresh from inline rename or estimate-radar
      return {
        ...prev,
        name:
          serverDetail.name !== syncedServer.name
            ? serverDetail.name
            : prev.name,
        pins:
          serverDetail.pins !== syncedServer.pins
            ? [...(serverDetail.pins ?? [])]
            : prev.pins,
      };
    });
  }

  const zones = useMemo(() => serverDetail?.zones ?? [], [serverDetail?.zones]);
  const categories = useMemo(
    () => [...new Set(zones.map((zone) => zone.category))],
    [zones],
  );

  const activeDraft = useMemo(
    () =>
      draft ?? (serverDetail ? buildDraftFromDetail(serverDetail) : null),
    [draft, serverDetail],
  );

  const excludedSet = useMemo(
    () => new Set(activeDraft?.layers.excluded_zone_ids ?? []),
    [activeDraft?.layers.excluded_zone_ids],
  );

  const handleToggleZone = useCallback(
    (zoneId: string) => {
      if (!canMutate) {
        return;
      }
      setDraft((prev) => {
        const base =
          prev ?? (serverDetail ? buildDraftFromDetail(serverDetail) : null);
        if (!base) {
          return prev;
        }
        const nextExcluded = new Set(base.layers.excluded_zone_ids);
        if (nextExcluded.has(zoneId)) {
          nextExcluded.delete(zoneId);
        } else {
          nextExcluded.add(zoneId);
        }
        return {
          ...base,
          layers: {
            ...base.layers,
            excluded_zone_ids: [...nextExcluded],
          },
        };
      });
    },
    [canMutate, serverDetail],
  );

  const handleToggleCategory = (category: string, checked: boolean) => {
    if (!canMutate || !activeDraft) {
      return;
    }
    setDraft({
      ...activeDraft,
      layers: {
        ...activeDraft.layers,
        categories: {
          ...activeDraft.layers.categories,
          [category]: checked,
        },
      },
    });
  };

  const handleEstimateRadar = async () => {
    if (!canMutate || !activeDraft) {
      return;
    }
    try {
      const pins = await estimateMutation.mutateAsync(siteId);
      setDraft((prev) => (prev ? { ...prev, pins } : prev));
      const summary = pins
        .map(
          (pin) =>
            `${pin.name || pin.type || "Radar"} (error mediano ${fmtNum(pin.median_error_m, 0)} m)`,
        )
        .join(", ");
      toast.success(
        summary ? `Radar estimado: ${summary}` : "Posición del radar estimada",
      );
    } catch (err) {
      toast.error(
        extractErrorMessage(err, "No se pudo estimar la posición del radar."),
      );
    }
  };

  const handleSave = async () => {
    if (!canMutate || !activeDraft) {
      return;
    }
    try {
      const saved = await updateMutation.mutateAsync({
        siteId,
        payload: {
          name: activeDraft.name,
          empresa: activeDraft.empresa.trim() || null,
          layers: activeDraft.layers,
          nvr_id: activeDraft.nvr_id || null,
          channels: activeDraft.channels.map(toSiteChannel),
          pre_s: Number(activeDraft.pre_s) || 0,
          post_s: Number(activeDraft.post_s) || 0,
          notes: activeDraft.notes,
          pins: activeDraft.pins,
        },
      });
      setSyncedServer(saved);
      setDraft(buildDraftFromDetail(saved));
      toast.success("Sitio guardado");
    } catch (err) {
      toast.error(extractErrorMessage(err, "No se pudo guardar el sitio."));
    }
  };

  const handleAddChannel = () => {
    if (!canMutate || !activeDraft) {
      return;
    }
    setDraft({
      ...activeDraft,
      channels: [
        ...activeDraft.channels,
        toDraftChannel({
          channel: activeDraft.channels.length + 1,
          name: "",
          zone_ids: [],
          default: true,
        }),
      ],
    });
  };

  const handleUpdateChannel = <K extends keyof SiteChannel>(
    index: number,
    key: K,
    value: SiteChannel[K],
  ) => {
    if (!canMutate || !activeDraft) {
      return;
    }
    setDraft({
      ...activeDraft,
      channels: activeDraft.channels.map((ch, i) =>
        i === index ? { ...ch, [key]: value } : ch,
      ),
    });
  };

  const handleRemoveChannel = (index: number) => {
    if (!canMutate || !activeDraft) {
      return;
    }
    setDraft({
      ...activeDraft,
      channels: activeDraft.channels.filter((_, i) => i !== index),
    });
  };

  if (detailQuery.isLoading) {
    return (
      <div className="rounded-xl border border-border bg-foreground p-8 text-center text-sm text-secondary shadow-xs">
        Cargando sitios y capas…
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <Alert variant="error">
        {extractErrorMessage(
          detailQuery.error,
          "No se pudo cargar el detalle del sitio.",
        )}
      </Alert>
    );
  }

  if (!serverDetail || !activeDraft) {
    return null;
  }

  const isBusy = updateMutation.isPending || estimateMutation.isPending;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-xl border border-border bg-foreground p-4 shadow-xs">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-[2]">
            <Label htmlFor={nameId}>Nombre visible del centro</Label>
            <Input
              id={nameId}
              value={activeDraft.name}
              maxLength={80}
              placeholder="Vacío = nombre que reporta la fuente"
              disabled={!canMutate || isBusy}
              onChange={(event) =>
                setDraft({ ...activeDraft, name: event.target.value })
              }
            />
          </div>

          <div className="min-w-[160px] flex-1">
            <Label htmlFor={empresaId}>Empresa</Label>
            <Input
              id={empresaId}
              value={activeDraft.empresa}
              disabled={!canMutate || isBusy}
              onChange={(event) =>
                setDraft({ ...activeDraft, empresa: event.target.value })
              }
            />
          </div>

          <div className="flex items-center gap-2">
            <SiteProvenanceModal
              siteId={siteId}
              siteName={activeDraft.name || serverDetail.name}
            />
            <Button
              type="button"
              variant="solid"
              size="sm"
              disabled={!canMutate || isBusy}
              isLoading={updateMutation.isPending}
              loadingText="Guardando…"
              onClick={() => void handleSave()}
            >
              Guardar
            </Button>
          </div>
        </div>
        <p className="mt-2 text-xs text-secondary">
          El nombre visible reemplaza al que trae la fuente en todo el sistema
          (Panorama, Centro 360, En vivo, Revisión e informes). Los datos de
          origen no se modifican.
        </p>
      </section>

      <SiteMap3D
        siteId={siteId}
        zones={zones}
        layers={activeDraft.layers}
        pins={activeDraft.pins}
        is3D={is3D}
        onToggle3D={() => setIs3D((prev) => !prev)}
        onToggleZone={handleToggleZone}
        disabled={!canMutate}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="text-sm font-semibold text-primary">
            Capas para el análisis
          </h3>

          <div className="flex flex-wrap gap-3">
            {categories.map((cat) => (
              <Checkbox
                key={cat}
                id={`cat-${siteId}-${cat}`}
                label={cat}
                checked={activeDraft.layers.categories[cat] ?? true}
                disabled={!canMutate || isBusy}
                onChange={(event) =>
                  handleToggleCategory(cat, event.target.checked)
                }
              />
            ))}
          </div>

          <p className="text-xs text-secondary">
            Zonas (clic en el mapa o aquí para incluir/excluir):
          </p>

          <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
            {zones.map((zone) => (
              <Checkbox
                key={zone.id}
                id={`zone-${siteId}-${zone.id}`}
                checked={!excludedSet.has(zone.id)}
                disabled={!canMutate || isBusy}
                onChange={() => handleToggleZone(zone.id)}
                label={
                  <span>
                    {zone.name}{" "}
                    <span className="text-xs text-secondary">
                      · {zone.category}
                    </span>
                  </span>
                }
              />
            ))}
          </div>

          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<IconRadar size={15} />}
              disabled={!canMutate || isBusy}
              isLoading={estimateMutation.isPending}
              loadingText="Estimando…"
              onClick={() => void handleEstimateRadar()}
            >
              Estimar posición del radar
            </Button>
            <span className="text-xs text-secondary">
              Usa rango y posiciones de las detecciones.
            </span>
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs">
          <h3 className="text-sm font-semibold text-primary">NVR y video</h3>

          <div>
            <Label htmlFor={nvrSelectId}>NVR Dahua vinculado</Label>
            <select
              id={nvrSelectId}
              value={activeDraft.nvr_id}
              disabled={!canMutate || isBusy}
              onChange={(event) =>
                setDraft({ ...activeDraft, nvr_id: event.target.value })
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Sin NVR</option>
              {nvrs.map((nvr) => (
                <option key={nvr.id} value={nvr.id}>
                  {nvr.name}
                  {nvr.host ? ` · ${nvr.host}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={preSecondsId}>Segundos antes</Label>
              <Input
                id={preSecondsId}
                type="number"
                min={0}
                value={activeDraft.pre_s}
                disabled={!canMutate || isBusy}
                onChange={(event) =>
                  setDraft({
                    ...activeDraft,
                    pre_s: Number(event.target.value),
                  })
                }
              />
            </div>

            <div>
              <Label htmlFor={postSecondsId}>Segundos después</Label>
              <Input
                id={postSecondsId}
                type="number"
                min={0}
                value={activeDraft.post_s}
                disabled={!canMutate || isBusy}
                onChange={(event) =>
                  setDraft({
                    ...activeDraft,
                    post_s: Number(event.target.value),
                  })
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-primary">Canales</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<IconPlus size={14} />}
              disabled={!canMutate || isBusy}
              onClick={handleAddChannel}
            >
              + Canal
            </Button>
          </div>

          <div className="space-y-2.5">
            {activeDraft.channels.map((ch, idx) => (
              <div
                key={ch._rowKey}
                className="space-y-2 rounded-lg border border-border bg-background/50 p-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    fullWidth={false}
                    value={ch.channel}
                    title="N° de canal"
                    aria-label={`Número de canal ${idx + 1}`}
                    disabled={!canMutate || isBusy}
                    onChange={(event) =>
                      handleUpdateChannel(
                        idx,
                        "channel",
                        Number(event.target.value) || 1,
                      )
                    }
                    className="w-20 py-1.5 text-xs"
                  />
                  <div className="min-w-[140px] flex-1">
                    <Input
                      value={ch.name}
                      placeholder="Nombre (p. ej. Cámara módulo norte)"
                      aria-label={`Nombre del canal ${idx + 1}`}
                      disabled={!canMutate || isBusy}
                      onChange={(event) =>
                        handleUpdateChannel(idx, "name", event.target.value)
                      }
                      className="py-1.5 text-xs"
                    />
                  </div>
                  <Checkbox
                    id={`ch-default-${siteId}-${idx}`}
                    label="por defecto"
                    checked={Boolean(ch.default)}
                    disabled={!canMutate || isBusy}
                    onChange={(event) =>
                      handleUpdateChannel(idx, "default", event.target.checked)
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    aria-label={`Eliminar canal ${ch.channel}`}
                    disabled={!canMutate || isBusy}
                    onClick={() => handleRemoveChannel(idx)}
                    className="px-2 py-1"
                  >
                    <IconTrash size={14} />
                  </Button>
                </div>

                <select
                  multiple
                  value={ch.zone_ids ?? []}
                  title="Zonas que cubre esta cámara"
                  aria-label={`Zonas del canal ${ch.channel}`}
                  disabled={!canMutate || isBusy}
                  onChange={(event) =>
                    handleUpdateChannel(
                      idx,
                      "zone_ids",
                      Array.from(
                        event.target.selectedOptions,
                        (option) => option.value,
                      ),
                    )
                  }
                  className="h-20 w-full rounded-lg border border-border bg-background px-2 py-1 text-xs text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {zone.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <p className="text-xs text-secondary">
            Al rescatar evidencia se usan las cámaras que cubren las zonas
            cruzadas por el track; si no hay coincidencia, las marcadas por
            defecto.
          </p>

          <div>
            <Label htmlFor={notesId}>Notas</Label>
            <textarea
              id={notesId}
              rows={2}
              value={activeDraft.notes}
              disabled={!canMutate || isBusy}
              onChange={(event) =>
                setDraft({ ...activeDraft, notes: event.target.value })
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="solid"
              size="sm"
              disabled={!canMutate || isBusy}
              isLoading={updateMutation.isPending}
              loadingText="Guardando…"
              onClick={() => void handleSave()}
            >
              Guardar sitio
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
