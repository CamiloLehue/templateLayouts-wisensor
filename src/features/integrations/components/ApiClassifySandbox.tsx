import { useId, useState } from "react";
import { IconApi, IconCopy, IconPlayerPlay } from "@tabler/icons-react";
import { Alert, Button, HelpHint } from "@/components/ui";
import { useToast } from "@/libs/sonner";
import { fmtNum } from "@/utils/format";
import { integrationsService } from "../services/integrations.service";
import type {
  ClassifyV1Request,
  ClassifyV1Response,
  ClassifyV1Result,
} from "../types/integrations.types";

const PRESET_TRACKS = JSON.stringify(
  {
    tracks: ["265-208287"],
  },
  null,
  2,
);

const PRESET_POINTS = JSON.stringify(
  {
    points: [
      {
        codigo_centro: 265,
        track_id: "90001",
        latitud: -42.6121,
        longitud: -73.7512,
        velocidad: 1.4,
        snr: 14.5,
        clasificacion: "unknown",
        fechaDate: new Date().toISOString(),
      },
      {
        codigo_centro: 265,
        track_id: "90001",
        latitud: -42.6124,
        longitud: -73.7506,
        velocidad: 1.8,
        snr: 15.1,
        clasificacion: "unknown",
        fechaDate: new Date(Date.now() + 30_000).toISOString(),
      },
    ],
  },
  null,
  2,
);

function resolveDisplayClass(item: ClassifyV1Result): string {
  return (
    item.final_class ??
    item.class ??
    item.prediction?.class ??
    "sin_modelo"
  );
}

function resolveDisplayConfidence(item: ClassifyV1Result): number | null {
  if (typeof item.confidence === "number") return item.confidence;
  if (typeof item.prediction?.confidence === "number") {
    return item.prediction.confidence;
  }
  return null;
}

export interface ApiClassifySandboxProps {
  apiKey: string;
  onApiKeyChange: (next: string) => void;
}

/**
 * Sandbox interactivo para probar en vivo `POST /api/v1/classify` enviando tracks o puntos y viendo la categoría devuelta.
 */
export function ApiClassifySandbox({
  apiKey,
  onApiKeyChange,
}: ApiClassifySandboxProps) {
  const toast = useToast();
  const keyInputId = useId();
  const payloadId = useId();

  const [payloadText, setPayloadText] = useState<string>(PRESET_TRACKS);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ClassifyV1Response | null>(null);

  const originUrl =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:8000";

  const curlSnippet = `curl -X POST "${originUrl}/api/v1/classify" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${apiKey.trim() || "TU_API_KEY"}" \\\n  -d '${payloadText.replace(/\s+/g, " ").trim()}'`;

  const handleRun = async () => {
    setErrorMsg(null);
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setErrorMsg(
        "Ingresa una X-API-Key con permiso 'read' (o crea una llave arriba para autocompletarla).",
      );
      return;
    }

    let parsed: ClassifyV1Request;
    try {
      const candidate = JSON.parse(payloadText) as unknown;
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        setErrorMsg("El cuerpo debe ser un JSON válido con 'tracks' o 'points'.");
        return;
      }
      parsed = candidate as ClassifyV1Request;
    } catch {
      setErrorMsg("Ingresa un JSON válido antes de enviar a /api/v1/classify.");
      return;
    }

    const validTracks =
      Array.isArray(parsed.tracks) && parsed.tracks.length > 0;
    const validPoints =
      Array.isArray(parsed.points) && parsed.points.length > 0;
    if (!validTracks && !validPoints) {
      setErrorMsg("Incluye una lista no vacía en 'tracks' o 'points'.");
      return;
    }

    setIsRunning(true);
    try {
      const response = await integrationsService.testClassifyV1(trimmedKey, parsed);
      setResult(response);
      toast.success("Clasificación /api/v1/classify ejecutada");
    } catch (err) {
      setResult(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo ejecutar /api/v1/classify.",
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard?.writeText(curlSnippet);
      toast.success("Comando curl copiado");
    } catch {
      toast.error("No se pudo copiar al portapapeles.");
    }
  };

  return (
    <section
      aria-label="Sandbox API de categorización"
      className="flex flex-col gap-3 rounded-xl border border-border bg-foreground p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <IconApi size={18} className="mt-0.5 text-brand-200" />
          <div>
            <h2 className="text-sm font-semibold text-primary">
              Probar endpoint de categorización (POST /api/v1/classify)
            </h2>
            <p className="text-xs text-secondary">
              Valida cómo un sistema externo envía tracks o detecciones y recibe
              la categoría operativa (embarcación, persona o boya) activa en tu modelo.
            </p>
          </div>
        </div>
        <HelpHint
          label="¿Cómo conectan sistemas externos?"
          description="El sistema externo envía POST /api/v1/classify con cabecera X-API-Key (permiso read) y {'tracks': ['sitio-track']} o {'points': [...]}. El secreto se mantiene solo en memoria durante tu sesión y nunca se guarda en localStorage."
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-2.5">
          <div>
            <label
              htmlFor={keyInputId}
              className="mb-1 block text-xs font-medium text-primary"
            >
              X-API-Key para prueba
            </label>
            <input
              id={keyInputId}
              type="text"
              value={apiKey}
              onChange={(event) => onApiKeyChange(event.target.value)}
              placeholder="Pega aquí tu llave wsa_... (se autocompleta al crear una)"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-primary"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={payloadId}
              className="text-xs font-medium text-primary"
            >
              Payload JSON para /v1/classify
            </label>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setPayloadText(PRESET_TRACKS);
                  setErrorMsg(null);
                }}
              >
                Por track_key
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setPayloadText(PRESET_POINTS);
                  setErrorMsg(null);
                }}
              >
                Por puntos crudos
              </Button>
            </div>
          </div>

          <textarea
            id={payloadId}
            rows={8}
            value={payloadText}
            onChange={(event) => setPayloadText(event.target.value)}
            className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-primary"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="solid"
              isLoading={isRunning}
              loadingText="Clasificando…"
              leftIcon={<IconPlayerPlay size={14} />}
              onClick={() => void handleRun()}
            >
              Probar /v1/classify
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<IconCopy size={14} />}
              onClick={() => void handleCopyCurl()}
            >
              Copiar curl
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

          {result ? (
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
              <p className="text-xs font-semibold text-primary">
                Respuesta categorizada ({result.results.length} track
                {result.results.length === 1 ? "" : "s"})
              </p>
              <div className="space-y-1.5">
                {result.results.map((item, idx) => {
                  const category = resolveDisplayClass(item);
                  const conf = resolveDisplayConfidence(item);
                  const status =
                    item.status ?? (item.reliable ? "confiable" : "clasificado");
                  return (
                    <div
                      key={`${item.track_key}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-foreground px-2.5 py-2 text-xs"
                    >
                      <code className="font-mono text-primary">
                        {item.track_key}
                      </code>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-contrast px-2 py-0.5 font-semibold text-contrast-100">
                          {category}
                        </span>
                        {conf !== null && (
                          <span className="font-mono text-secondary">
                            {fmtNum(Math.round(conf * 100))}%
                          </span>
                        )}
                        <span className="text-[11px] text-secondary">
                          {status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <pre className="max-h-56 overflow-auto rounded-md border border-border bg-foreground p-2.5 font-mono text-[11px] text-secondary">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-2 rounded-lg border border-dashed border-border bg-background/50 p-3 text-xs text-secondary">
              <div>
                <p className="font-medium text-primary">
                  Vista previa de respuesta JSON
                </p>
                <p className="mt-1 leading-relaxed">
                  Al ejecutar una prueba verás la categoría devuelta (final_class / class), la confianza del modelo activo y el JSON completo listo para integrar en tus sistemas externos.
                </p>
              </div>
              <pre className="overflow-auto rounded-md border border-border bg-foreground p-2 font-mono text-[11px] text-secondary">
                {curlSnippet}
              </pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
