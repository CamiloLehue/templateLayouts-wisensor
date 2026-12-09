import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthSession, usePermissions } from "@/features/auth";
import { ML_MODELS_QUERY_KEY, mlModelService } from "@/features/classification";
import { useApiKeyActions, useApiKeysList } from "@/features/integrations";
import { reviewService } from "@/features/review";
import { getErrorMessage } from "@/services/analyzerHttp";
import { useToast } from "@/libs/sonner";
import {
  DEFAULT_ALERT_RULE,
  buildDefaultInputPayload,
  buildIntegrationSnippets,
  buildRecentTracksPreviewResult,
  executeClassifyV1,
  executeDetectionsV1,
  fetchTrackV1,
  normalizeTrackOutputs,
  simulateTrackOutputFlow,
} from "../services/trackOutput.service";
import {
  DEFAULT_WS_RADAR_SAMPLE,
  WS_STREAMS_QUERY_KEY,
  appendWsBuffer,
  flattenWsBuffer,
  parseWsRadarFrame,
  summarizeWsBuffer,
  wsStreamsService,
} from "../services/wsRadarAdapter";
import {
  PLATFORMS_QUERY_KEY,
  adaptPlatformOutputToEnvelope,
  buildPlatformSnippets,
  fetchPlatformOutputV1,
  ingestPlatformV1,
  platformsService,
} from "../services/platforms.service";
import type {
  PlatformCreatedKey,
  PlatformPipelineInput,
  TrackAlertRuleConfig,
  TrackFlowPhase,
  TrackOutputExecutionMode,
  TrackOutputFormatMode,
  TrackOutputInputMode,
  TrackOutputIntakeChannel,
  TrackOutputLiveSource,
  TrackOutputRunResult,
  V1ClassifiedTrackRecord,
  V1ClassifyPointsPayload,
  V1ClassifyResponse,
  V1ClassifyTracksPayload,
  V1DetectionsPayload,
  V1DetectionsResponse,
  WsRadarChannel,
  WsRadarLiveStatus,
  WsRadarTargetAction,
  WsServerStreamInput,
} from "../types/trackOutput.types";

/** Coordinator hook for the visual Input -> Analyzer -> Output pipeline on `/salida-tracks`. */
export function useTrackOutputFlow() {
  const toast = useToast();
  const qc = useQueryClient();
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

  // Server-side 24/7 WebSocket streams: sanitized read for any signed-in user, mutations admin-only
  const wsStreamsQuery = useQuery({
    queryKey: WS_STREAMS_QUERY_KEY,
    queryFn: ({ signal }) => wsStreamsService.list(signal),
    enabled: Boolean(analyzerUser),
    staleTime: 10_000,
    refetchInterval: (query) =>
      query.state.data && query.state.data.length > 0 ? 15_000 : false,
    retry: false,
  });

  const createServerStreamMutation = useMutation({
    mutationFn: (payload: WsServerStreamInput) => wsStreamsService.create(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: WS_STREAMS_QUERY_KEY });
      toast.success("Stream WebSocket 24/7 guardado y activado");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const toggleServerStreamMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      wsStreamsService.toggle(id, enabled),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: WS_STREAMS_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deleteServerStreamMutation = useMutation({
    mutationFn: (id: string) => wsStreamsService.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: WS_STREAMS_QUERY_KEY });
      toast.success("Stream WebSocket eliminado");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const testServerStreamMutation = useMutation({
    mutationFn: (payload: Partial<WsServerStreamInput> & { id?: string }) =>
      wsStreamsService.test(payload),
    onSuccess: (res) => {
      toast.success(
        `Conexión OK (${res.sample_count} puntos de muestra capturados)`,
      );
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  // Multi-platform isolated pipelines (parallel to DB/Mongo connections)
  const [selectedPlatformId, setSelectedPlatformId] = useState<string | null>(
    null,
  );
  const [lastCreatedPlatformKey, setLastCreatedPlatformKey] = useState<{
    platformName: string;
    slug: string;
    key: PlatformCreatedKey;
  } | null>(null);

  const platformsQuery = useQuery({
    queryKey: PLATFORMS_QUERY_KEY,
    queryFn: ({ signal }) => platformsService.list(signal),
    enabled: Boolean(analyzerUser),
    staleTime: 10_000,
    refetchInterval: (query) =>
      query.state.data?.some((p) => p.enabled) ? 15_000 : false,
    retry: false,
  });

  const platformsList = useMemo(
    () => platformsQuery.data ?? [],
    [platformsQuery.data],
  );
  const selectedPlatform = useMemo(
    () =>
      platformsList.find((p) => p.id === selectedPlatformId) ??
      platformsList[0] ??
      null,
    [platformsList, selectedPlatformId],
  );

  const platformPreviewQuery = useQuery({
    queryKey: [
      "track-output",
      "platform-preview",
      selectedPlatform?.id ?? null,
    ],
    queryFn: ({ signal }) =>
      platformsService.previewOutput(selectedPlatform!.id, { limit: 50 }, signal),
    enabled: Boolean(analyzerUser && selectedPlatform),
    staleTime: 10_000,
    refetchInterval: selectedPlatform?.enabled ? 15_000 : false,
    retry: false,
  });

  const createPlatformMutation = useMutation({
    mutationFn: (payload: PlatformPipelineInput) =>
      platformsService.create(payload),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
      setSelectedPlatformId(created.id);
      if (created.created_key) {
        setLastCreatedPlatformKey({
          platformName: created.name,
          slug: created.slug,
          key: created.created_key,
        });
      }
      toast.success(`Plataforma "${created.name}" registrada`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const updatePlatformMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<PlatformPipelineInput>;
    }) => platformsService.update(id, payload),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
      void qc.invalidateQueries({
        queryKey: ["track-output", "platform-preview", updated.id],
      });
      toast.success(`Plataforma "${updated.name}" actualizada`);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const togglePlatformMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      platformsService.toggle(id, enabled),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const deletePlatformMutation = useMutation({
    mutationFn: (id: string) => platformsService.remove(id),
    onSuccess: (_res, id) => {
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
      const removedSlug = platformsList.find((p) => p.id === id)?.slug;
      if (selectedPlatformId === id) setSelectedPlatformId(null);
      if (
        lastCreatedPlatformKey &&
        removedSlug &&
        lastCreatedPlatformKey.slug === removedSlug
      ) {
        setLastCreatedPlatformKey(null);
      }
      toast.success("Plataforma eliminada");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const testPlatformMutation = useMutation({
    mutationFn: (payload: Partial<PlatformPipelineInput> & { id?: string }) =>
      platformsService.testInput(payload),
    onSuccess: (res) => {
      toast.success(
        `Conexión OK (${res.sample_count} puntos de muestra capturados)`,
      );
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const rotatePlatformKeyMutation = useMutation({
    mutationFn: ({
      id,
      name,
      revokePrevious,
    }: {
      id: string;
      name?: string;
      revokePrevious?: boolean;
    }) =>
      platformsService.rotateKey(id, {
        name,
        revoke_previous: revokePrevious,
      }),
    onSuccess: (createdKey, vars) => {
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
      const plat = platformsList.find((p) => p.id === vars.id);
      setLastCreatedPlatformKey({
        platformName: plat?.name ?? "Plataforma",
        slug: plat?.slug ?? vars.id,
        key: createdKey,
      });
      toast.success("Nueva API Key dedicada generada (cópiala ahora)");
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rawResult, setRawResult] = useState<{
    mode: TrackOutputInputMode;
    execution: TrackOutputExecutionMode;
    raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
    generatedAtIso: string;
    sourceEndpointOverride?: string;
  } | null>(null);
  const executionMode = rawResult?.execution ?? null;
  const [confirmIngestOpen, setConfirmIngestOpen] = useState(false);

  // Etapa 1 WS (`wsRadar`) state — strictly in-memory
  const [wsSiteId, setWsSiteId] = useState("265");
  const [wsChannels, setWsChannels] = useState<WsRadarChannel[]>([
    "magosRadar",
    "nanoRadar",
    "spotter",
  ]);
  const [wsTargetAction, setWsTargetAction] =
    useState<WsRadarTargetAction>("classify");
  const [wsUrlInput, setWsUrlInput] = useState("");
  const [wsStatus, setWsStatus] =
    useState<WsRadarLiveStatus>("disconnected");
  const [wsStatusMsg, setWsStatusMsg] = useState<string | null>(null);
  const [wsFrameText, setWsFrameText] = useState(DEFAULT_WS_RADAR_SAMPLE);
  const [wsBufferByTrack, setWsBufferByTrack] = useState<
    Record<string, Array<Record<string, unknown>>>
  >({});
  const [wsFramesCount, setWsFramesCount] = useState(0);
  const [wsExcludedCount, setWsExcludedCount] = useState(0);

  const wsSocketRef = useRef<WebSocket | null>(null);
  const wsSiteIdRef = useRef(wsSiteId);
  const wsChannelsRef = useRef(wsChannels);

  useEffect(() => {
    wsSiteIdRef.current = wsSiteId;
    wsChannelsRef.current = wsChannels;
  }, [wsSiteId, wsChannels]);

  useEffect(() => {
    return () => {
      wsSocketRef.current?.close();
      wsSocketRef.current = null;
    };
  }, []);

  const wsBufferedPoints = useMemo(
    () => flattenWsBuffer(wsBufferByTrack),
    [wsBufferByTrack],
  );
  const wsBufferSummary = useMemo(
    () => summarizeWsBuffer(wsBufferByTrack),
    [wsBufferByTrack],
  );

  const modelsList = modelsQuery.data?.models ?? [];
  const activeModelId = modelsQuery.data?.active ?? null;
  const activeModel =
    modelsList.find((m) => m.id === activeModelId || Boolean(m.active)) ?? null;

  const sampleTracks = useMemo(
    () => sampleTracksQuery.data ?? [],
    [sampleTracksQuery.data],
  );

  const handleSelectInputMode = (nextMode: TrackOutputInputMode) => {
    setInputModeState(nextMode);
    setErrorMsg(null);
    const defaultKey = `${siteIdInput || "265"}-${trackIdInput || "208287"}`;
    if (nextMode !== "track_get" && nextMode !== "ws_radar") {
      setPayloadText(buildDefaultInputPayload(nextMode, defaultKey));
    }
  };

  const toggleWsChannel = (channel: WsRadarChannel) => {
    setWsChannels((prev) =>
      prev.includes(channel)
        ? prev.filter((ch) => ch !== channel)
        : [...prev, channel],
    );
  };

  const appendWsPayloadString = (rawText: string) => {
    const parsed = parseWsRadarFrame(rawText, {
      siteId: Number(wsSiteIdRef.current) || 265,
      channels: wsChannelsRef.current,
    });
    setWsBufferByTrack((prev) => appendWsBuffer(prev, parsed.points));
    setWsFramesCount((n) => n + 1);
    setWsExcludedCount((n) => n + parsed.excludedSkipped);
    return parsed;
  };

  const ingestWsFrameText = () => {
    setErrorMsg(null);
    try {
      const parsed = appendWsPayloadString(wsFrameText);
      toast.info(
        `Frame wsRadar acumulado: ${parsed.points.length} puntos (${parsed.excludedSkipped} excluidos omitidos)`,
      );
      return parsed;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Frame wsRadar inválido.";
      setErrorMsg(msg);
      return null;
    }
  };

  const clearWsBuffer = () => {
    setWsBufferByTrack({});
    setWsFramesCount(0);
    setWsExcludedCount(0);
  };

  const disconnectLiveWs = () => {
    wsSocketRef.current?.close();
    wsSocketRef.current = null;
    setWsStatus("disconnected");
    setWsStatusMsg(null);
  };

  const connectLiveWs = () => {
    setErrorMsg(null);
    setWsStatusMsg(null);
    const trimmed = wsUrlInput.trim();
    if (!/^wss?:\/\/.+/i.test(trimmed)) {
      setWsStatus("error");
      setWsStatusMsg("Ingresa una URL WebSocket válida (ws:// o wss://).");
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.location?.protocol === "https:" &&
      /^ws:\/\//i.test(trimmed)
    ) {
      setWsStatus("error");
      setWsStatusMsg(
        "El navegador bloquea ws:// inseguro desde HTTPS (Mixed Content). Usa wss://, pegado manual o el conector backend de Etapa 2.",
      );
      return;
    }
    if (typeof WebSocket !== "function") {
      setWsStatus("error");
      setWsStatusMsg("WebSocket no está disponible en este entorno.");
      return;
    }

    wsSocketRef.current?.close();
    setWsStatus("connecting");
    try {
      const sock = new WebSocket(trimmed);
      wsSocketRef.current = sock;
      sock.onopen = () => {
        if (wsSocketRef.current !== sock) return;
        setWsStatus("connected");
        setWsStatusMsg("Stream conectado en memoria.");
      };
      sock.onmessage = (event: MessageEvent<string>) => {
        if (wsSocketRef.current !== sock) return;
        if (typeof event.data !== "string") return;
        setWsFrameText(event.data);
        try {
          appendWsPayloadString(event.data);
        } catch {
          // Ignore non-track heartbeats cleanly
        }
      };
      sock.onerror = () => {
        if (wsSocketRef.current !== sock) return;
        setWsStatus("error");
        setWsStatusMsg(
          "No se pudo conectar al WebSocket desde el navegador (verifica CORS, red LAN o usa Etapa 2 en backend).",
        );
      };
      sock.onclose = () => {
        if (wsSocketRef.current !== sock) return;
        setWsStatus((prev) => (prev === "error" ? prev : "disconnected"));
      };
    } catch (err) {
      setWsStatus("error");
      setWsStatusMsg(
        err instanceof Error ? err.message : "Error abriendo WebSocket.",
      );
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
      sourceEndpointOverride: rawResult.sourceEndpointOverride,
    });
  }, [alertRule, rawResult]);

  const recentPreviewRun = useMemo(
    () => buildRecentTracksPreviewResult(sampleTracks, alertRule, activeModelId),
    [sampleTracks, alertRule, activeModelId],
  );
  const recentPreviewOutput = recentPreviewRun?.normalized ?? null;

  const platformPreviewEnvelope = useMemo(
    () =>
      platformPreviewQuery.data
        ? adaptPlatformOutputToEnvelope(platformPreviewQuery.data, "api_real")
        : null,
    [platformPreviewQuery.data],
  );

  const selectedPlatformSnippets = useMemo(() => {
    if (!selectedPlatform) return null;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://analyzer.wisensor.cl";
    return buildPlatformSnippets(selectedPlatform, origin, apiKey);
  }, [selectedPlatform, apiKey]);

  const liveOutput =
    normalizedOutput ?? platformPreviewEnvelope ?? recentPreviewOutput;
  const liveRawPayload = rawResult
    ? rawResult.raw
    : (platformPreviewQuery.data ?? recentPreviewRun?.raw ?? null);
  const liveSource: TrackOutputLiveSource | null = rawResult
    ? rawResult.execution
    : platformPreviewEnvelope
      ? "plataforma_aislada"
      : recentPreviewOutput
        ? "recientes_servidor"
        : null;

  const intakeChannel: TrackOutputIntakeChannel =
    inputMode === "ws_radar" ? "ws" : "http";

  const setIntakeChannel = (channel: TrackOutputIntakeChannel) => {
    if (channel === "ws") {
      if (inputMode !== "ws_radar") handleSelectInputMode("ws_radar");
    } else if (inputMode === "ws_radar") {
      handleSelectInputMode("classify_points");
    }
  };

  const resetToRecentPreview = () => {
    setRawResult(null);
    setPhase("idle");
    setErrorMsg(null);
  };

  const wsSnippetPayload = useMemo(() => {
    if (wsBufferedPoints.length > 0) {
      return JSON.stringify(
        wsTargetAction === "detections"
          ? { points: wsBufferedPoints, classify: true }
          : { points: wsBufferedPoints },
        null,
        2,
      );
    }
    try {
      const parsed = parseWsRadarFrame(wsFrameText, {
        siteId: Number(wsSiteId) || 265,
        channels: wsChannels,
      });
      return JSON.stringify(
        wsTargetAction === "detections"
          ? { points: parsed.points, classify: true }
          : { points: parsed.points },
        null,
        2,
      );
    } catch {
      return buildDefaultInputPayload("classify_points");
    }
  }, [wsBufferedPoints, wsChannels, wsFrameText, wsSiteId, wsTargetAction]);

  const snippets = useMemo(() => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://analyzer.wisensor.cl";
    return buildIntegrationSnippets({
      mode: inputMode,
      origin,
      apiKey,
      payloadJson: inputMode === "ws_radar" ? wsSnippetPayload : payloadText,
      siteId: inputMode === "ws_radar" ? wsSiteId : siteIdInput,
      trackId:
        inputMode === "ws_radar"
          ? (wsBufferSummary[0]?.trackId ?? "T4497278")
          : trackIdInput,
      targetEndpointOverride:
        inputMode === "ws_radar"
          ? wsTargetAction === "detections"
            ? "/api/v1/detections"
            : "/api/v1/classify"
          : undefined,
    });
  }, [
    apiKey,
    inputMode,
    payloadText,
    siteIdInput,
    trackIdInput,
    wsBufferSummary,
    wsSiteId,
    wsSnippetPayload,
    wsTargetAction,
  ]);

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
    let wsPointsToSend: Array<Record<string, unknown>> = [];

    if (inputMode === "ws_radar") {
      if (wsBufferedPoints.length > 0) {
        wsPointsToSend = wsBufferedPoints;
      } else {
        try {
          const autoParsed = appendWsPayloadString(wsFrameText);
          wsPointsToSend = autoParsed.points;
        } catch (err) {
          setPhase("error");
          setErrorMsg(
            err instanceof Error ? err.message : "El JSON wsRadar es inválido.",
          );
          return;
        }
      }
      if (wsPointsToSend.length === 0) {
        setPhase("error");
        setErrorMsg(
          "El buffer wsRadar está vacío o todos los tracks del frame fueron excluidos.",
        );
        return;
      }
    } else if (inputMode !== "track_get") {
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
    try {
      let raw: V1ClassifyResponse | V1DetectionsResponse | V1ClassifiedTrackRecord;
      let endpointUsed: string | undefined;

      if (inputMode === "ws_radar") {
        if (wsTargetAction === "detections") {
          endpointUsed = "/api/v1/detections";
          raw = await executeDetectionsV1(trimmedKey, {
            points: wsPointsToSend,
            classify: true,
          });
        } else {
          endpointUsed = "/api/v1/classify";
          raw = await executeClassifyV1(trimmedKey, {
            points: wsPointsToSend,
          });
        }
      } else if (inputMode === "classify_tracks") {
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
        sourceEndpointOverride: endpointUsed,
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
    if (
      inputMode === "detections" ||
      (inputMode === "ws_radar" && wsTargetAction === "detections")
    ) {
      setConfirmIngestOpen(true);
      return;
    }
    void executeRealFlowNow();
  };

  const executeSelectedPlatformOutput = async () => {
    if (!selectedPlatform) return;
    setErrorMsg(null);
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setPhase("error");
      setErrorMsg(
        `Ingresa la X-API-Key dedicada de "${selectedPlatform.name}" (o usa la vista previa integrada).`,
      );
      return;
    }
    setPhase("running");
    try {
      const out = await fetchPlatformOutputV1(selectedPlatform.slug, trimmedKey, {
        limit: 50,
      });
      setRawResult({
        mode: inputMode,
        execution: "api_real",
        raw: { results: out.resultados ?? [] },
        generatedAtIso: out.generado_en,
        sourceEndpointOverride: selectedPlatform.output_endpoint,
      });
      setPhase("success");
      toast.success(`Salida aislada /v1/platforms/${selectedPlatform.slug}/output OK`);
    } catch (err) {
      setPhase("error");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo consultar la salida de la plataforma.",
      );
    }
  };

  const executeSelectedPlatformIngest = async () => {
    if (!selectedPlatform) return;
    setErrorMsg(null);
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setPhase("error");
      setErrorMsg(
        `Ingresa la X-API-Key de "${selectedPlatform.name}" para probar su endpoint de ingesta.`,
      );
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(
        inputMode === "ws_radar" ? wsFrameText : payloadText,
      );
    } catch {
      setPhase("error");
      setErrorMsg("El JSON de entrada tiene errores de sintaxis.");
      return;
    }
    setPhase("running");
    try {
      const res = await ingestPlatformV1(
        selectedPlatform.slug,
        trimmedKey,
        parsed,
      );
      void qc.invalidateQueries({
        queryKey: ["track-output", "platform-preview", selectedPlatform.id],
      });
      void qc.invalidateQueries({ queryKey: PLATFORMS_QUERY_KEY });
      setRawResult({
        mode: inputMode,
        execution: "api_real",
        raw: {
          received: res.received,
          inserted: res.inserted,
          tracks: res.tracks.length,
          results: res.results ?? [],
        },
        generatedAtIso: new Date().toISOString(),
        sourceEndpointOverride: selectedPlatform.ingest_endpoint,
      });
      setPhase("success");
      toast.success(
        `Ingesta en ${selectedPlatform.slug}: ${res.inserted} puntos insertados`,
      );
    } catch (err) {
      setPhase("error");
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo ingestar en la plataforma.",
      );
    }
  };

  const runDemoSimulation = () => {
    setErrorMsg(null);
    setPhase("running");
    const activeTrackId =
      inputMode === "ws_radar"
        ? (wsBufferSummary[0]?.trackId ?? "T4497278")
        : trackIdInput.trim() || "208287";
    const activeSiteNum =
      inputMode === "ws_radar"
        ? Number(wsSiteId) || 265
        : Number(siteIdInput) || 265;
    const result: TrackOutputRunResult = simulateTrackOutputFlow(inputMode, {
      rule: alertRule,
      siteId: activeSiteNum,
      trackId: activeTrackId,
    });
    setRawResult({
      mode: inputMode,
      execution: "simulado",
      raw: result.raw,
      generatedAtIso: result.normalized.generado_en,
      sourceEndpointOverride:
        inputMode === "ws_radar"
          ? wsTargetAction === "detections"
            ? "/api/v1/detections"
            : "/api/v1/classify"
          : undefined,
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
    intakeChannel,
    setIntakeChannel,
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
    recentPreviewOutput,
    liveOutput,
    liveRawPayload,
    liveSource,
    resetToRecentPreview,
    platforms: platformsList,
    platformsLoading: platformsQuery.isLoading,
    platformsFetching: platformsQuery.isFetching,
    selectedPlatform,
    selectPlatform: (id: string) => {
      setSelectedPlatformId(id);
      setRawResult(null);
      setErrorMsg(null);
    },
    refetchPlatforms: () => {
      void platformsQuery.refetch();
      void platformPreviewQuery.refetch();
    },
    selectedPlatformSnippets,
    platformPreviewFetching: platformPreviewQuery.isFetching,
    lastCreatedPlatformKey,
    dismissCreatedPlatformKey: () => setLastCreatedPlatformKey(null),
    createPlatform: createPlatformMutation.mutateAsync,
    isCreatingPlatform: createPlatformMutation.isPending,
    updatePlatform: (id: string, payload: Partial<PlatformPipelineInput>) =>
      updatePlatformMutation.mutateAsync({ id, payload }),
    isUpdatingPlatform: updatePlatformMutation.isPending,
    togglePlatform: (id: string, enabled: boolean) =>
      togglePlatformMutation.mutateAsync({ id, enabled }),
    deletePlatform: deletePlatformMutation.mutateAsync,
    isDeletingPlatform: deletePlatformMutation.isPending,
    testPlatformInput: testPlatformMutation.mutateAsync,
    isTestingPlatform: testPlatformMutation.isPending,
    rotatePlatformKey: (
      id: string,
      opts?: { name?: string; revokePrevious?: boolean },
    ) =>
      rotatePlatformKeyMutation.mutateAsync({
        id,
        name: opts?.name,
        revokePrevious: opts?.revokePrevious,
      }),
    isRotatingPlatformKey: rotatePlatformKeyMutation.isPending,
    snippets,
    triggerRealExecution,
    executeSelectedPlatformOutput,
    executeSelectedPlatformIngest,
    executeRealFlowNow,
    confirmIngestOpen,
    setConfirmIngestOpen,
    runDemoSimulation,
    generateQuickApiKey,
    isGeneratingKey: createApiKeyMutation.isPending,
    wsSiteId,
    setWsSiteId,
    wsChannels,
    toggleWsChannel,
    wsTargetAction,
    setWsTargetAction,
    wsUrlInput,
    setWsUrlInput,
    wsStatus,
    wsStatusMsg,
    wsFrameText,
    setWsFrameText,
    wsBufferedPoints,
    wsBufferSummary,
    wsFramesCount,
    wsExcludedCount,
    ingestWsFrameText,
    clearWsBuffer,
    connectLiveWs,
    disconnectLiveWs,
    serverStreams: wsStreamsQuery.data ?? [],
    serverStreamsLoading: wsStreamsQuery.isLoading,
    serverStreamsFetching: wsStreamsQuery.isFetching,
    refetchServerStreams: () => void wsStreamsQuery.refetch(),
    createServerStream: createServerStreamMutation.mutateAsync,
    isCreatingServerStream: createServerStreamMutation.isPending,
    toggleServerStream: (id: string, enabled: boolean) =>
      toggleServerStreamMutation.mutateAsync({ id, enabled }),
    deleteServerStream: deleteServerStreamMutation.mutateAsync,
    isDeletingServerStream: deleteServerStreamMutation.isPending,
    testServerStream: testServerStreamMutation.mutateAsync,
    isTestingServerStream: testServerStreamMutation.isPending,
  };
}
