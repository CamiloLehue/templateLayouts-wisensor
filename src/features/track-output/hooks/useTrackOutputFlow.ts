import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthSession, usePermissions } from "@/features/auth";
import { ML_MODELS_QUERY_KEY, mlModelService } from "@/features/classification";
import { useApiKeyActions, useApiKeysList } from "@/features/integrations";
import { reviewService } from "@/features/review";
import { useToast } from "@/libs/sonner";
import {
  DEFAULT_ALERT_RULE,
  buildDefaultInputPayload,
  buildIntegrationSnippets,
  executeClassifyV1,
  executeDetectionsV1,
  fetchTrackV1,
  normalizeTrackOutputs,
  simulateTrackOutputFlow,
} from "../services/trackOutput.service";
import type {
  TrackAlertRuleConfig,
  TrackFlowPhase,
  TrackOutputExecutionMode,
  TrackOutputFormatMode,
  TrackOutputInputMode,
  TrackOutputRunResult,
  V1ClassifiedTrackRecord,
  V1ClassifyPointsPayload,
  V1ClassifyTracksPayload,
  V1DetectionsPayload,
  V1DetectionsResponse,
  V1ClassifyResponse,
} from "../types/trackOutput.types";

/** Coordinator hook for the visual Input -> Analyzer -> Output pipeline on `/salida-tracks`. */
export function useTrackOutputFlow() {
  const toast = useToast();
  const { analyzerUser } = useAuthSession();
  const { isAdmin, canMutate } = usePermissions();
  const { create: createApiKeyMutation } = useApiKeyActions();

  const modelsQuery = useQuery({
    queryKey: ML_MODELS_QUERY_KEY,
    queryFn: ({ signal }) => mlModelService.listModels(signal),
    enabled: Boolean(analyzerUser),
    staleTime: 60_000,
    retry: false,
  });

  const sampleTracksQuery = useQuery({
    queryKey: ["track-output", "sample-tracks"],
    queryFn: async ({ signal }) => {
      try {
        const res = await reviewService.queryTracks(
          {
            limit: 8,
            hours: 24,
            min_points: 5,
            sort: "recientes",
            unlabeled: false,
          },
          signal,
        );
        return res.rows ?? [];
      } catch {
        return [];
      }
    },
    enabled: Boolean(analyzerUser),
    staleTime: 60_000,
    retry: false,
  });

  // Strict RBAC guard: only query /api/apikeys for admin roles
  const apiKeysQuery = useApiKeysList(isAdmin);

  const [inputMode, setInputModeState] =
    useState<TrackOutputInputMode>("classify_points");
  const [outputFormat, setOutputFormat] =
    useState<TrackOutputFormatMode>("alerta_normalizada");
  const [apiKey, setApiKey] = useState("");
  const [payloadText, setPayloadText] = useState(() =>
    buildDefaultInputPayload("classify_points"),
  );
  const [siteIdInput, setSiteIdInput] = useState("265");
  const [trackIdInput, setTrackIdInput] = useState("208287");
  const [alertRule, setAlertRule] =
    useState<TrackAlertRuleConfig>(DEFAULT_ALERT_RULE);

  const [phase, setPhase] = useState<TrackFlowPhase>("idle");
  const [executionMode, setExecutionMode] =
    useState<TrackOutputExecutionMode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rawResult, setRawResult] = useState<{
    mode: TrackOutputInputMode;
    execution: TrackOutputExecutionMode;
    raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
    generatedAtIso: string;
  } | null>(null);
  const [confirmIngestOpen, setConfirmIngestOpen] = useState(false);

  const modelsList = modelsQuery.data?.models ?? [];
  const activeModelId = modelsQuery.data?.active ?? null;
  const activeModel =
    modelsList.find((m) => m.id === activeModelId || Boolean(m.active)) ?? null;

  const sampleTracks = sampleTracksQuery.data ?? [];

  const handleSelectInputMode = (nextMode: TrackOutputInputMode) => {
    setInputModeState(nextMode);
    setErrorMsg(null);
    const defaultKey = `${siteIdInput || "265"}-${trackIdInput || "208287"}`;
    if (nextMode !== "track_get") {
      setPayloadText(buildDefaultInputPayload(nextMode, defaultKey));
    }
  };

  const applySampleTrack = (trackKey: string) => {
    const [sitePart, ...rest] = trackKey.split("-");
    const trackPart = rest.join("-");
    if (sitePart) setSiteIdInput(sitePart);
    if (trackPart) setTrackIdInput(trackPart);
    setErrorMsg(null);
    if (inputMode !== "track_get") {
      setPayloadText(buildDefaultInputPayload(inputMode, trackKey));
    }
  };

  const normalizedOutput = useMemo(() => {
    if (!rawResult) return null;
    return normalizeTrackOutputs({
      mode: rawResult.mode,
      executionMode: rawResult.execution,
      rule: alertRule,
      raw: rawResult.raw,
      generatedAtIso: rawResult.generatedAtIso,
    });
  }, [alertRule, rawResult]);

  const snippets = useMemo(() => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://analyzer.wisensor.cl";
    return buildIntegrationSnippets({
      mode: inputMode,
      origin,
      apiKey,
      payloadJson: payloadText,
      siteId: siteIdInput,
      trackId: trackIdInput,
    });
  }, [apiKey, inputMode, payloadText, siteIdInput, trackIdInput]);

  const executeRealFlowNow = async () => {
    setErrorMsg(null);
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setPhase("error");
      setErrorMsg(
        "Ingresa o genera una X-API-Key antes de ejecutar contra la API real (o usa 'Simular flujo visual').",
      );
      return;
    }

    let parsed: Record<string, unknown> | null = null;
    if (inputMode !== "track_get") {
      try {
        const candidate = JSON.parse(payloadText) as unknown;
        if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
          setPhase("error");
          setErrorMsg("El cuerpo debe ser un JSON válido.");
          return;
        }
        parsed = candidate as Record<string, unknown>;
      } catch {
        setPhase("error");
        setErrorMsg("El JSON de entrada tiene errores de sintaxis.");
        return;
      }

      if (inputMode === "classify_tracks") {
        if (!Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
          setPhase("error");
          setErrorMsg("Incluye una lista no vacía en 'tracks'.");
          return;
        }
      } else if (!Array.isArray(parsed.points) || parsed.points.length === 0) {
        setPhase("error");
        setErrorMsg("Incluye una lista no vacía en 'points'.");
        return;
      }
    } else if (!/^\d+$/.test(siteIdInput.trim()) || !trackIdInput.trim()) {
      setPhase("error");
      setErrorMsg("Indica un ID de centro numérico y un Track ID válidos.");
      return;
    }

    setPhase("running");
    setExecutionMode("api_real");
    try {
      let raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
      if (inputMode === "classify_tracks") {
        raw = await executeClassifyV1(
          trimmedKey,
          parsed as unknown as V1ClassifyTracksPayload,
        );
      } else if (inputMode === "classify_points") {
        raw = await executeClassifyV1(
          trimmedKey,
          parsed as unknown as V1ClassifyPointsPayload,
        );
      } else if (inputMode === "detections") {
        raw = await executeDetectionsV1(
          trimmedKey,
          parsed as unknown as V1DetectionsPayload,
        );
      } else {
        raw = await fetchTrackV1(
          trimmedKey,
          siteIdInput.trim(),
          trackIdInput.trim(),
        );
      }

      setRawResult({
        mode: inputMode,
        execution: "api_real",
        raw,
        generatedAtIso: new Date().toISOString(),
      });
      setPhase("success");
      toast.success("Flujo /api/v1 ejecutado correctamente");
    } catch (err) {
      setPhase("error");
      setErrorMsg(
        err instanceof Error ? err.message : "No se pudo ejecutar la consulta API.",
      );
    }
  };

  const triggerRealExecution = () => {
    if (inputMode === "detections") {
      setConfirmIngestOpen(true);
      return;
    }
    void executeRealFlowNow();
  };

  const runDemoSimulation = () => {
    setErrorMsg(null);
    setPhase("running");
    const result: TrackOutputRunResult = simulateTrackOutputFlow(inputMode, {
      rule: alertRule,
      siteId: Number(siteIdInput) || 265,
      trackId: trackIdInput.trim() || "208287",
    });
    setExecutionMode("simulado");
    setRawResult({
      mode: inputMode,
      execution: "simulado",
      raw: result.raw,
      generatedAtIso: result.normalized.generado_en,
    });
    setPhase("success");
    toast.info("Simulación visual ejecutada (datos de demostración)");
  };

  const generateQuickApiKey = async () => {
    if (!isAdmin || !canMutate || createApiKeyMutation.isPending) return;
    try {
      const created = await createApiKeyMutation.mutateAsync({
        name: `Salida Tracks (${new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })})`,
        scopes: ["read", "ingest"],
      });
      setApiKey(created.key);
      toast.success("Llave API creada y cargada en memoria");
    } catch {
      // Error toast handled by useApiKeyActions hook
    }
  };

  const toggleRuleCategory = (cat: string) => {
    setAlertRule((prev) => {
      const exists = prev.categorias.includes(cat);
      const next = exists
        ? prev.categorias.filter((c) => c !== cat)
        : [...prev.categorias, cat];
      return { ...prev, categorias: next };
    });
  };

  return {
    isAdmin,
    canMutate,
    activeModel,
    modelsLoading: modelsQuery.isLoading,
    sampleTracks,
    registeredKeys: apiKeysQuery.data?.keys ?? [],
    inputMode,
    setInputMode: handleSelectInputMode,
    outputFormat,
    setOutputFormat,
    apiKey,
    setApiKey,
    payloadText,
    setPayloadText,
    siteIdInput,
    setSiteIdInput,
    trackIdInput,
    setTrackIdInput,
    applySampleTrack,
    alertRule,
    setAlertRule,
    toggleRuleCategory,
    phase,
    executionMode,
    errorMsg,
    rawResult,
    normalizedOutput,
    snippets,
    triggerRealExecution,
    executeRealFlowNow,
    confirmIngestOpen,
    setConfirmIngestOpen,
    runDemoSimulation,
    generateQuickApiKey,
    isGeneratingKey: createApiKeyMutation.isPending,
  };
}
