import { useId, useState, type FormEvent } from "react";
import { IconPlugConnected } from "@tabler/icons-react";
import { Alert, Button, Checkbox, Modal } from "@/components/ui";
import { cn } from "@/libs/clsx";
import { WS_RADAR_CHANNELS } from "../services/wsRadarAdapter";
import type {
  PlatformInputKind,
  PlatformPipelineInput,
  PlatformPipelineRecord,
  PlatformTestResult,
  WsRadarChannel,
} from "../types/trackOutput.types";

const INPUT_KIND_OPTIONS: ReadonlyArray<{
  id: PlatformInputKind;
  label: string;
  hint: string;
}> = [
  {
    id: "http_poll",
    label: "Consultar API externa (Pull)",
    hint: "Analyzer consulta periódicamente una URL HTTP/HTTPS de otra plataforma.",
  },
  {
    id: "ws_radar",
    label: "WebSocket multi-radar 24/7",
    hint: "Conexión persistente ws:// o wss:// estilo wsRadar.",
  },
  {
    id: "http_push",
    label: "Recepción Push hacia Analyzer",
    hint: "La otra plataforma envía JSON crudo por POST hacia su endpoint dedicado.",
  },
];

const ALERT_CATS = ["persona", "embarcacion", "boya"] as const;

export interface PlatformFormModalProps {
  open: boolean;
  editingPlatform: PlatformPipelineRecord | null;
  isSaving: boolean;
  isTesting: boolean;
  onClose: () => void;
  onSave: (
    payload: PlatformPipelineInput,
    editingId?: string,
  ) => Promise<unknown>;
  onTest: (
    payload: Partial<PlatformPipelineInput> & { id?: string },
  ) => Promise<PlatformTestResult>;
}

/** Modal para registrar o editar una plataforma externa con entrada cruda y salida aislada. */
export function PlatformFormModal(props: PlatformFormModalProps) {
  const { open, onClose, editingPlatform } = props;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        editingPlatform
          ? `Editar plataforma · ${editingPlatform.name}`
          : "Registrar plataforma externa"
      }
      subtitle="Conecta un origen en crudo (Pull HTTP, WebSocket 24/7 o Push HTTP) y obtén un endpoint único de salida ya categorizada."
    >
      {open && (
        <PlatformFormModalBody
          key={`${editingPlatform?.id ?? "new"}-open`}
          {...props}
        />
      )}
    </Modal>
  );
}

function PlatformFormModalBody({
  editingPlatform,
  isSaving,
  isTesting,
  onClose,
  onSave,
  onTest,
}: PlatformFormModalProps) {
  const baseId = useId();
  const [name, setName] = useState(editingPlatform?.name ?? "");
  const [slug, setSlug] = useState(editingPlatform?.slug ?? "");
  const [inputKind, setInputKind] = useState<PlatformInputKind>(
    editingPlatform?.input_kind ?? "http_poll",
  );
  const [inputUrl, setInputUrl] = useState("");
  const [inputMethod, setInputMethod] = useState<"GET" | "POST">(
    editingPlatform?.input_method === "POST" ? "POST" : "GET",
  );
  const [inputJsonPath, setInputJsonPath] = useState(
    editingPlatform?.input_json_path ?? "",
  );
  const [inputHeadersText, setInputHeadersText] = useState("");
  const [pollIntervalS, setPollIntervalS] = useState(
    String(editingPlatform?.poll_interval_s ?? 15),
  );
  const [siteIdText, setSiteIdText] = useState(
    editingPlatform?.default_site_id != null
      ? String(editingPlatform.default_site_id)
      : "265",
  );
  const [channels, setChannels] = useState<WsRadarChannel[]>(
    editingPlatform?.channels.length
      ? editingPlatform.channels
      : [...WS_RADAR_CHANNELS],
  );
  const [webhookUrl, setWebhookUrl] = useState("");
  const [alertCats, setAlertCats] = useState<string[]>(
    editingPlatform?.alert_rule?.categorias ?? ["persona", "embarcacion"],
  );
  const [onlyReliable, setOnlyReliable] = useState(
    editingPlatform?.alert_rule?.solo_confiables_o_validados ?? true,
  );
  const [autoPredict, setAutoPredict] = useState(
    editingPlatform?.auto_predict ?? true,
  );
  const [generateKey, setGenerateKey] = useState(!editingPlatform);
  const [formError, setFormError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<PlatformTestResult | null>(null);

  const previewSlug = (slug || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "plataforma";

  const toggleChannel = (ch: WsRadarChannel) => {
    setChannels((prev) => {
      if (prev.includes(ch)) {
        return prev.length > 1 ? prev.filter((c) => c !== ch) : prev;
      }
      return [...prev, ch];
    });
  };

  const toggleCat = (cat: string) => {
    setAlertCats((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((c) => c !== cat) : prev;
      }
      return [...prev, cat];
    });
  };

  const buildPayload = (): PlatformPipelineInput => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error("El nombre de la plataforma es obligatorio.");
    }
    const parsedSite = siteIdText.trim() ? Number(siteIdText.trim()) : null;
    if (siteIdText.trim() && !Number.isFinite(parsedSite)) {
      throw new Error("El código de centro debe ser numérico.");
    }

    const payload: PlatformPipelineInput = {
      name: trimmedName,
      input_kind: inputKind,
      default_site_id: parsedSite,
      channels,
      auto_predict: autoPredict,
      enabled: editingPlatform ? editingPlatform.enabled : true,
      alert_rule: {
        categorias: alertCats,
        solo_confiables_o_validados: onlyReliable,
      },
    };
    if (slug.trim()) payload.slug = slug.trim();
    if (inputKind !== "http_push") {
      if (inputUrl.trim()) {
        payload.input_url = inputUrl.trim();
      } else if (!editingPlatform) {
        if (inputKind === "http_poll") {
          throw new Error("Indica la URL http:// o https:// de origen.");
        }
        throw new Error("Indica la URL ws:// o wss:// del servidor radar.");
      }
    }
    if (inputKind === "http_poll") {
      payload.input_method = inputMethod;
      payload.poll_interval_s = Math.max(5, Number(pollIntervalS) || 15);
      payload.input_json_path = inputJsonPath.trim();
    }
    if (inputHeadersText.trim()) {
      JSON.parse(inputHeadersText);
      payload.input_headers = inputHeadersText.trim();
    }
    if (webhookUrl.trim()) {
      payload.webhook_url = webhookUrl.trim();
    }
    if (!editingPlatform) {
      payload.generate_key = generateKey;
    }
    return payload;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      const payload = buildPayload();
      await onSave(payload, editingPlatform?.id);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Error validando plataforma.",
      );
    }
  };

  const handleTest = async () => {
    setFormError(null);
    setTestResult(null);
    try {
      const res = await onTest({
        id: editingPlatform?.id,
        name: name.trim() || "Prueba",
        input_kind: inputKind,
        input_url: inputUrl.trim() || undefined,
        input_method: inputMethod,
        input_json_path: inputJsonPath.trim(),
        input_headers: inputHeadersText.trim() || undefined,
        default_site_id: siteIdText.trim() ? Number(siteIdText.trim()) : null,
        channels,
      });
      setTestResult(res);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "No se pudo probar la conexión.",
      );
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
        {formError && <Alert variant="error">{formError}</Alert>}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${baseId}-name`}
              className="mb-1 block text-xs font-medium text-primary"
            >
              Nombre de la plataforma
            </label>
            <input
              id={`${baseId}-name`}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Plataforma Sur / Radar Bahía"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-primary"
            />
          </div>
          <div>
            <label
              htmlFor={`${baseId}-slug`}
              className="mb-1 block text-xs font-medium text-primary"
            >
              Identificador (slug opcional)
            </label>
            <input
              id={`${baseId}-slug`}
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={previewSlug}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
            />
            <p className="mt-1 font-mono text-[11px] text-secondary">
              Salida única: <code>/api/v1/platforms/{previewSlug}/output</code>
            </p>
          </div>
        </div>

        {/* Tipo de ingesta */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-primary">
            Cómo entran los tracks sin clasificar
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {INPUT_KIND_OPTIONS.map((opt) => {
              const active = inputKind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setInputKind(opt.id)}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-xl border p-2.5 text-left transition-all",
                    active
                      ? "border-sky-500 bg-sky-500/10"
                      : "border-border bg-background/60 hover:border-sky-500/40",
                  )}
                >
                  <span className="text-xs font-semibold text-primary">
                    {opt.label}
                  </span>
                  <span className="text-[11px] text-secondary">
                    {opt.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {inputKind === "http_push" ? (
          <Alert variant="info">
            La plataforma externa enviará sus tracks en crudo con su{" "}
            <code>X-API-Key</code> a:{" "}
            <code className="font-mono">
              POST /api/v1/platforms/{previewSlug}/ingest
            </code>
          </Alert>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-8">
              <label
                htmlFor={`${baseId}-url`}
                className="mb-1 block text-xs font-medium text-primary"
              >
                {inputKind === "ws_radar"
                  ? "URL WebSocket externa (ws:// o wss://)"
                  : "URL HTTP/HTTPS origen (JSON crudo)"}
              </label>
              <input
                id={`${baseId}-url`}
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder={
                  editingPlatform?.input_url_masked ||
                  (inputKind === "ws_radar"
                    ? "ws://192.10.254.111/api-system/wsRadar?token=..."
                    : "https://plataforma-externa.cl/api/tracks")
                }
                className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
              />
            </div>
            <div className="sm:col-span-4">
              <label
                htmlFor={`${baseId}-site`}
                className="mb-1 block text-xs font-medium text-primary"
              >
                Centro respaldo
              </label>
              <input
                id={`${baseId}-site`}
                type="text"
                value={siteIdText}
                onChange={(e) => setSiteIdText(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
              />
            </div>
          </div>
        )}

        {inputKind === "http_poll" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${baseId}-method`}
                className="mb-1 block text-xs font-medium text-primary"
              >
                Método HTTP
              </label>
              <select
                id={`${baseId}-method`}
                value={inputMethod}
                onChange={(e) =>
                  setInputMethod(e.target.value === "POST" ? "POST" : "GET")
                }
                className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs text-primary"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${baseId}-interval`}
                className="mb-1 block text-xs font-medium text-primary"
              >
                Intervalo polling (s)
              </label>
              <input
                id={`${baseId}-interval`}
                type="number"
                min={5}
                max={3600}
                value={pollIntervalS}
                onChange={(e) => setPollIntervalS(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
              />
            </div>
            <div>
              <label
                htmlFor={`${baseId}-jpath`}
                className="mb-1 block text-xs font-medium text-primary"
              >
                Ruta JSON (opcional)
              </label>
              <input
                id={`${baseId}-jpath`}
                type="text"
                value={inputJsonPath}
                onChange={(e) => setInputJsonPath(e.target.value)}
                placeholder="Ej: data.tracks"
                className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
              />
            </div>
          </div>
        )}

        {inputKind === "ws_radar" && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-primary">Canales:</span>
            {WS_RADAR_CHANNELS.map((ch) => (
              <Checkbox
                key={ch}
                label={ch}
                checked={channels.includes(ch)}
                onChange={() => toggleChannel(ch)}
              />
            ))}
          </div>
        )}

        {/* Opciones avanzadas de headers, webhook y regla anti-robo */}
        <details className="rounded-xl border border-border bg-background/50 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-primary">
            Opciones avanzadas (Headers entrada, Webhook destino y Regla anti-robo)
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${baseId}-headers`}
                  className="mb-1 block text-xs text-secondary"
                >
                  Headers entrada en JSON (se cifran en BD)
                </label>
                <input
                  id={`${baseId}-headers`}
                  type="text"
                  value={inputHeadersText}
                  onChange={(e) => setInputHeadersText(e.target.value)}
                  placeholder='{"Authorization":"Bearer ..."}'
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>
              <div>
                <label
                  htmlFor={`${baseId}-webhook`}
                  className="mb-1 block text-xs text-secondary"
                >
                  Webhook saliente opcional (POST al detectar cambios)
                </label>
                <input
                  id={`${baseId}-webhook`}
                  type="text"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder={
                    editingPlatform?.webhook_url_masked ||
                    "https://sistema-destino.cl/webhook"
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <span className="text-xs text-secondary">Alertar categorías:</span>
              {ALERT_CATS.map((cat) => (
                <Checkbox
                  key={cat}
                  label={cat}
                  checked={alertCats.includes(cat)}
                  onChange={() => toggleCat(cat)}
                />
              ))}
              <Checkbox
                label="Solo confiables o validados"
                checked={onlyReliable}
                onChange={(e) => setOnlyReliable(e.target.checked)}
              />
            </div>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-4">
          <Checkbox
            label="Autoclasificar con modelo ML activo"
            checked={autoPredict}
            onChange={(e) => setAutoPredict(e.target.checked)}
          />
          {!editingPlatform && (
            <Checkbox
              label="Generar API Key dedicada ahora"
              checked={generateKey}
              onChange={(e) => setGenerateKey(e.target.checked)}
            />
          )}
        </div>

        {testResult && (
          <Alert variant="success">
            Conexión OK ({testResult.sample_count} puntos de muestra detectados)
          </Alert>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {inputKind !== "http_push" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconPlugConnected size={14} />}
              isLoading={isTesting}
              onClick={() => void handleTest()}
            >
              Probar conexión
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" variant="solid" isLoading={isSaving}>
            Guardar plataforma
          </Button>
        </div>
      </form>
  );
}
