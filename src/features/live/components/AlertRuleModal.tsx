import { useMemo, useState } from "react";
import { IconPencil, IconPlayerPlay, IconPlus, IconTrash } from "@tabler/icons-react";
import { Alert, Button, Input, Modal } from "@/components/ui";
import { usePermissions } from "@/features/auth";
import { fmtDate, fmtNum } from "@/utils/format";
import {
  useAlertMeta,
  useAlertRules,
  useCreateAlertRule,
  useDeleteAlertRule,
  useTestAlertRule,
  useUpdateAlertRule,
} from "../hooks/useLive";
import { ALERT_SEVERITY_META, formatDetailChips } from "../libs/liveHelpers";
import type {
  AlertMetaResponse,
  AlertRule,
  AlertRuleInput,
  AlertSeverity,
  AlertTestResponse,
} from "../types/live.types";

/** Minimal site option for targeting rules. */
export interface AlertRuleSiteOption {
  id: number;
  name: string;
}

/** Props for `AlertRuleModal`. */
export interface AlertRuleModalProps {
  open: boolean;
  onClose: () => void;
  sites: AlertRuleSiteOption[];
}

interface RuleDraft {
  id?: string;
  name: string;
  kind: string;
  severity: AlertSeverity;
  enabled: boolean;
  site_ids: number[];
  classes: string[];
  zone_categories: string[];
  params: Record<string, string | number | null | undefined>;
}

const DEFAULT_DRAFT: RuleDraft = {
  name: "",
  kind: "ingreso_zona",
  severity: "media",
  enabled: true,
  site_ids: [],
  classes: [],
  zone_categories: ["MODULO"],
  params: {},
};

function createDraftFromRule(rule?: AlertRule | null): RuleDraft {
  if (!rule) {
    return {
      ...DEFAULT_DRAFT,
      params: {},
    };
  }
  return {
    id: rule.id,
    name: rule.name,
    kind: rule.kind,
    severity: rule.severity,
    enabled: rule.enabled,
    site_ids: [...rule.site_ids],
    classes: [...rule.classes],
    zone_categories: [...rule.zone_categories],
    params: { ...rule.params },
  };
}

interface RuleFormProps {
  meta: AlertMetaResponse;
  sites: AlertRuleSiteOption[];
  initial: RuleDraft;
  canMutate: boolean;
  onSaved: () => void;
  onCancel: () => void;
}

function normalizeAlertMeta(
  raw: AlertMetaResponse | undefined,
): AlertMetaResponse | undefined {
  if (!raw) return undefined;
  const zoneKinds = new Set(["ingreso_zona", "permanencia", "aproximacion"]);
  const rawKinds = raw.kinds as unknown;
  let kinds: AlertMetaResponse["kinds"] = [];
  if (Array.isArray(rawKinds)) {
    kinds = rawKinds.map((k) => ({
      id: String(k?.id ?? ""),
      label: String(k?.label ?? k?.id ?? ""),
      desc: String(k?.desc ?? ""),
      zone: typeof k?.zone === "boolean" ? k.zone : zoneKinds.has(String(k?.id)),
      params: Array.isArray(k?.params) ? k.params : [],
    }));
  } else if (rawKinds && typeof rawKinds === "object") {
    kinds = Object.entries(rawKinds as Record<string, Record<string, unknown>>).map(
      ([id, info]) => {
        const rawParams = info?.params;
        const params = Array.isArray(rawParams)
          ? (rawParams as AlertMetaResponse["kinds"][number]["params"])
          : rawParams && typeof rawParams === "object"
            ? Object.entries(rawParams as Record<string, unknown>).map(([key, def]) => ({
                key,
                label: key,
                default: Number(def) || 0,
                min: 0,
                step: 1,
              }))
            : [];
        return {
          id,
          label: String(info?.label ?? id),
          desc: String(info?.desc ?? info?.description ?? ""),
          zone: typeof info?.zone === "boolean" ? info.zone : zoneKinds.has(id),
          params,
        };
      },
    );
  }
  return {
    kinds,
    severities: Array.isArray(raw.severities) ? raw.severities : [],
    zone_categories: Array.isArray(raw.zone_categories) ? raw.zone_categories : [],
    classes: Array.isArray(raw.classes) ? raw.classes : [],
  };
}

function RuleForm({
  meta,
  sites,
  initial,
  canMutate,
  onSaved,
  onCancel,
}: RuleFormProps) {
  const [draft, setDraft] = useState<RuleDraft>(() => initial);
  const [hours, setHours] = useState<number>(6);
  const [testResult, setTestResult] = useState<AlertTestResponse | null>(null);

  const createMutation = useCreateAlertRule();
  const updateMutation = useUpdateAlertRule();
  const testMutation = useTestAlertRule();

  const activeKind =
    meta.kinds.find((k) => k.id === draft.kind) ?? meta.kinds[0];
  const nightEnabled =
    draft.params.hours_from != null && draft.params.hours_to != null;

  const toggleItem = (
    field: "classes" | "zone_categories",
    value: string,
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field].includes(value)
        ? prev[field].filter((item) => item !== value)
        : [...prev[field], value],
    }));
  };

  const setParam = (key: string, value: string | number | null) => {
    setDraft((prev) => ({
      ...prev,
      params: { ...prev.params, [key]: value },
    }));
  };

  const buildPayload = (fallbackName?: string): AlertRuleInput => {
    const allowedKeys = new Set(activeKind?.params.map((p) => p.key) ?? []);
    const cleanParams: Record<string, number | string | null | undefined> = {};

    for (const [key, rawVal] of Object.entries(draft.params)) {
      if (!allowedKeys.has(key) && !key.startsWith("hours_")) {
        continue;
      }
      if (rawVal === "" || rawVal === undefined) {
        continue;
      }
      cleanParams[key] = rawVal;
    }

    return {
      name: draft.name.trim() || fallbackName || "",
      kind: draft.kind,
      severity: draft.severity,
      enabled: draft.enabled,
      site_ids: draft.site_ids,
      classes: draft.classes,
      zone_categories: draft.zone_categories,
      params: cleanParams,
    };
  };

  const handleTest = async () => {
    setTestResult(null);
    try {
      const res = await testMutation.mutateAsync({
        rule: buildPayload("Prueba"),
        hours,
      });
      setTestResult(res);
    } catch {
      // Handled by useTestAlertRule onError toast
    }
  };

  const handleSave = async () => {
    if (!canMutate || !draft.name.trim()) {
      return;
    }
    const payload = buildPayload();
    try {
      if (draft.id) {
        await updateMutation.mutateAsync({ ruleId: draft.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      onSaved();
    } catch {
      // Handled by mutation onError toast
    }
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
        <div className="md:col-span-6">
          <label className="flex flex-col gap-1 text-xs font-medium text-secondary">
            <span>Nombre</span>
            <Input
              value={draft.name}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, name: event.target.value }))
              }
              placeholder="p. ej. Embarcación rondando de noche"
            />
          </label>
        </div>
        <div className="md:col-span-4">
          <label className="flex flex-col gap-1 text-xs font-medium text-secondary">
            <span>Severidad</span>
            <select
              value={draft.severity}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  severity: event.target.value as AlertSeverity,
                }))
              }
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-primary"
            >
              {meta.severities.map((sev) => (
                <option key={sev} value={sev}>
                  {ALERT_SEVERITY_META[sev]?.label ?? sev}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="md:col-span-2 flex items-center pb-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-primary">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, enabled: event.target.checked }))
              }
              className="rounded border-border accent-brand-200"
            />
            Activa
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-secondary">
          Comportamiento
        </h4>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {meta.kinds.map((kind) => {
            const active = draft.kind === kind.id;
            return (
              <button
                key={kind.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft((prev) => ({ ...prev, kind: kind.id }))}
                className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition ${
                  active
                    ? "border-brand-200 bg-brand-200/15 text-primary"
                    : "border-border bg-background/60 text-secondary hover:text-primary"
                }`}
              >
                <span className="text-xs font-semibold text-primary">
                  {kind.label}
                </span>
                <span className="text-[11px] leading-snug text-secondary">
                  {kind.desc}
                </span>
              </button>
            );
          })}
        </div>

        {activeKind && activeKind.params.length > 0 && (
          <div className="mt-1 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {activeKind.params.map((paramSpec) => (
              <label
                key={paramSpec.key}
                className="flex flex-col gap-1 text-xs font-medium text-secondary"
              >
                <span>{paramSpec.label}</span>
                <Input
                  type="number"
                  min={paramSpec.min}
                  max={paramSpec.max}
                  step={paramSpec.step ?? 1}
                  value={String(draft.params[paramSpec.key] ?? paramSpec.default)}
                  onChange={(event) =>
                    setParam(
                      paramSpec.key,
                      event.target.value === ""
                        ? ""
                        : Number(event.target.value),
                    )
                  }
                />
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-secondary">
          ¿Sobre qué objetivos?
        </h4>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-secondary">Clases (vacío = todas):</span>
          {meta.classes.map((cls) => {
            const active = draft.classes.includes(cls.id);
            return (
              <button
                key={cls.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleItem("classes", cls.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "border-brand-200 bg-brand-200/20 text-primary"
                    : "border-border bg-background/60 text-secondary hover:text-primary"
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: cls.color }}
                />
                {cls.label}
              </button>
            );
          })}
        </div>

        {(activeKind?.zone || draft.kind === "velocidad") && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-secondary">
              Zonas vigentes (vacío = todas):
            </span>
            {meta.zone_categories.map((cat) => {
              const active = draft.zone_categories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleItem("zone_categories", cat)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                      : "border-border bg-background/60 text-secondary hover:text-primary"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="md:col-span-7 flex flex-col gap-1.5">
          <label className="text-xs font-medium text-secondary">
            Centros objetivo ({draft.site_ids.length || "todos"})
          </label>
          <select
            multiple
            value={draft.site_ids.map(String)}
            onChange={(event) => {
              const ids = [...event.target.selectedOptions].map((opt) =>
                Number(opt.value),
              );
              setDraft((prev) => ({ ...prev, site_ids: ids }));
            }}
            className="h-28 w-full rounded-lg border border-border bg-background p-2 text-xs text-primary"
          >
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name} #{site.id}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between text-[11px] text-secondary">
            <span>Ctrl/Cmd + clic para seleccionar múltiples centros.</span>
            {draft.site_ids.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDraft((prev) => ({ ...prev, site_ids: [] }))}
              >
                Todos los centros
              </Button>
            )}
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-primary">
            <input
              type="checkbox"
              checked={nightEnabled}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  params: {
                    ...prev.params,
                    hours_from: event.target.checked ? 21 : null,
                    hours_to: event.target.checked ? 7 : null,
                  },
                }))
              }
              className="rounded border-border accent-brand-200"
            />
            Solo en un horario
          </label>
          {nightEnabled && (
            <div className="flex items-end gap-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-secondary">
                <span>Desde</span>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  fullWidth={false}
                  className="w-20"
                  value={String(draft.params.hours_from ?? 21)}
                  onChange={(event) =>
                    setParam(
                      "hours_from",
                      event.target.value === "" ? "" : Number(event.target.value),
                    )
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-secondary">
                <span>Hasta</span>
                <Input
                  type="number"
                  min={0}
                  max={23}
                  fullWidth={false}
                  className="w-20"
                  value={String(draft.params.hours_to ?? 7)}
                  onChange={(event) =>
                    setParam(
                      "hours_to",
                      event.target.value === "" ? "" : Number(event.target.value),
                    )
                  }
                />
              </label>
              <span className="pb-2 text-[11px] text-secondary">
                hora de Chile
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-primary">
            Probar con datos reales
          </span>
          <select
            aria-label="Ventana de prueba"
            value={hours}
            onChange={(event) => setHours(Number(event.target.value))}
            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-primary"
          >
            {[1, 3, 6, 12, 24].map((h) => (
              <option key={h} value={h}>
                últimas {h} h{h > 6 ? " (con centros elegidos)" : ""}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            isLoading={testMutation.isPending}
            onClick={() => void handleTest()}
          >
            <IconPlayerPlay size={13} />
            Probar
          </Button>
          <span className="text-[11px] text-secondary">
            No genera alertas: solo simula cuántas habría disparado.
          </span>
        </div>

        {testResult && (
          <div className="mt-3 flex flex-col gap-2 border-t border-border/60 pt-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  testResult.per_hour > 20
                    ? "bg-red-500/20 text-red-300"
                    : testResult.per_hour > 5
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {fmtNum(testResult.events)} alertas en {testResult.hours} h ·{" "}
                {fmtNum(testResult.per_hour, 1)}/h
              </span>
              <span className="text-secondary">
                {fmtNum(testResult.tracks)} tracks ·{" "}
                {fmtNum(testResult.positions)} posiciones ·{" "}
                {fmtNum(testResult.ms, 0)} ms
              </span>
            </div>

            {testResult.by_site.length > 0 && (
              <p className="text-xs text-secondary">
                {testResult.by_site
                  .slice(0, 8)
                  .map((s) => `${s.site_name} (${s.n})`)
                  .join(" · ")}
              </p>
            )}

            {testResult.sample.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-border/70 bg-background p-2 text-xs">
                {testResult.sample.slice(0, 12).map((item, idx) => (
                  <div
                    key={`${item.track_key}-${idx}`}
                    className="border-b border-border/40 py-1 last:border-b-0"
                  >
                    <span className="font-mono text-secondary">
                      {fmtDate(item.t)}
                    </span>
                    {" · "}
                    <strong className="text-primary">{item.site_name}</strong>
                    {" · "}
                    {item.clase || "—"}
                    {item.zone ? ` · ${item.zone}` : ""}
                    {" · "}
                    <code>{item.track_key}</code>
                    {item.details
                      ? ` · ${formatDetailChips(item.details).join(" · ")}`
                      : ""}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-3">
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          variant="solid"
          disabled={!canMutate || saving || !draft.name.trim()}
          isLoading={saving}
          onClick={() => void handleSave()}
        >
          {draft.id ? "Guardar cambios" : "Crear regla"}
        </Button>
      </div>
    </div>
  );
}

/**
 * Accessible modal for creating, editing, toggling, testing, and deleting
 * behavioral alert rules evaluated against local DuckDB tracks and zones.
 */
export function AlertRuleModal({ open, onClose, sites }: AlertRuleModalProps) {
  const { canMutate } = usePermissions();
  const metaQuery = useAlertMeta(open);
  const rulesQuery = useAlertRules(open);
  const updateMutation = useUpdateAlertRule();
  const deleteMutation = useDeleteAlertRule();

  const [editing, setEditing] = useState<RuleDraft | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const normalizedMeta = useMemo(
    () => normalizeAlertMeta(metaQuery.data),
    [metaQuery.data],
  );

  const kindLabels = useMemo(
    () =>
      Object.fromEntries(
        (normalizedMeta?.kinds ?? []).map((k) => [k.id, k.label]),
      ),
    [normalizedMeta],
  );

  const formatTargetSites = (ids: number[]) => {
    if (!ids.length) return "todos los centros";
    if (ids.length > 3) return `${ids.length} centros`;
    return ids
      .map((id) => sites.find((s) => s.id === id)?.name || `#${id}`)
      .join(", ");
  };

  const handleToggleRule = async (rule: AlertRule) => {
    if (!canMutate) return;
    try {
      await updateMutation.mutateAsync({
        ruleId: rule.id,
        payload: { enabled: !rule.enabled },
      });
    } catch {
      // Handled by onError toast
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!canMutate) return;
    try {
      await deleteMutation.mutateAsync(ruleId);
      setConfirmDeleteId(null);
    } catch {
      // Handled by onError toast
    }
  };

  const handleClose = () => {
    setEditing(null);
    setConfirmDeleteId(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="xl"
      title="Reglas de alerta por comportamiento"
      subtitle="Evaluadas cada 15 s sobre los tracks replicados y zonas vigentes."
    >
      {metaQuery.isLoading || rulesQuery.isLoading ? (
        <p className="py-6 text-center text-sm text-secondary">
          Cargando reglas de alerta…
        </p>
      ) : metaQuery.isError || !normalizedMeta || rulesQuery.isError ? (
        <Alert variant="error">
          No se pudieron cargar las reglas de alerta.
        </Alert>
      ) : editing ? (
        <RuleForm
          meta={normalizedMeta}
          sites={sites}
          initial={editing}
          canMutate={canMutate}
          onCancel={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-secondary">
              Cada track dispara una regla una sola vez por ciclo.
            </span>
            <Button
              size="sm"
              variant="solid"
              disabled={!canMutate}
              title={!canMutate ? "Solo lectura" : "Crear nueva regla"}
              onClick={() => setEditing(createDraftFromRule(null))}
            >
              <IconPlus size={14} />
              + Nueva regla
            </Button>
          </div>

          <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
            {(rulesQuery.data ?? []).map((rule) => {
              const sev =
                ALERT_SEVERITY_META[rule.severity] ?? ALERT_SEVERITY_META.media;
              const isConfirmingDelete = confirmDeleteId === rule.id;

              return (
                <div
                  key={rule.id}
                  className={`flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background/60 p-3 transition-opacity ${
                    rule.enabled ? "" : "opacity-60"
                  }`}
                  style={{ borderLeftWidth: "3px", borderLeftColor: sev.color }}
                >
                  <label
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-secondary"
                    title={rule.enabled ? "Desactivar regla" : "Activar regla"}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Activar regla ${rule.name}`}
                      checked={rule.enabled}
                      disabled={!canMutate || updateMutation.isPending}
                      onChange={() => void handleToggleRule(rule)}
                      className="rounded border-border accent-brand-200"
                    />
                  </label>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${sev.badgeClass}`}
                      >
                        {sev.label}
                      </span>
                      <span className="truncate text-sm font-medium text-primary">
                        {rule.name}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-secondary">
                      {kindLabels[rule.kind] ?? rule.kind}
                      {" · "}
                      {rule.classes.length
                        ? rule.classes.join(", ")
                        : "todas las clases"}
                      {" · "}
                      {rule.zone_categories.length
                        ? rule.zone_categories.join(", ")
                        : "todas las zonas"}
                      {" · "}
                      {formatTargetSites(rule.site_ids)}
                      {rule.params?.hours_from != null &&
                      rule.params?.hours_to != null
                        ? ` · ${rule.params.hours_from}:00–${rule.params.hours_to}:00`
                        : ""}
                    </p>
                  </div>

                  <span
                    className="font-mono text-xs text-secondary"
                    title="Alertas generadas en las últimas 24 h"
                  >
                    {fmtNum(rule.events_24h)} / 24 h
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditing(createDraftFromRule(rule))}
                    >
                      <IconPencil size={13} />
                      Editar
                    </Button>

                    {isConfirmingDelete ? (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!canMutate || deleteMutation.isPending}
                        onClick={() => void handleDeleteRule(rule.id)}
                      >
                        Confirmar eliminar
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!canMutate}
                        aria-label={`Eliminar regla ${rule.name}`}
                        onClick={() => setConfirmDeleteId(rule.id)}
                      >
                        <IconTrash size={13} />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

            {(rulesQuery.data ?? []).length === 0 && (
              <div className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-secondary">
                No hay reglas configuradas. Cree la primera para activar
                detecciones automáticas.
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
