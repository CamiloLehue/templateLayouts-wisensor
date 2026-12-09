import { afterEach, describe, expect, it, vi } from "vitest";
import { onUnauthorized } from "@/services/analyzerHttp";
import {
  buildDefaultInputPayload,
  buildIntegrationSnippets,
  buildRecentTracksPreview,
  buildRecentTracksPreviewResult,
  DEFAULT_ALERT_RULE,
  executeClassifyV1,
  executeDetectionsV1,
  fetchTrackV1,
  normalizeTrackOutputs,
  simulateTrackOutputFlow,
} from "../services/trackOutput.service";

describe("trackOutput.service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("executes classify, detections, and track GET via fetch with X-API-Key and isolates 401 from onUnauthorized", async () => {
    const unauthorizedListener = vi.fn();
    const unsubscribe = onUnauthorized(unauthorizedListener);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [{ track_key: "265-208287", final_class: "embarcacion", status: "confiable" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            received: 2,
            inserted: 2,
            tracks: 1,
            results: [{ track_key: "265-90001", final_class: "persona", status: "revisar" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            track_key: "12-77",
            final_class: "boya",
            status: "validado",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ detail: "La API key no tiene el permiso 'ingest'" }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ detail: "API key inválida o ausente" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const clsRes = await executeClassifyV1("wsa_secret", { tracks: ["265-208287"] });
      expect(clsRes.results[0].final_class).toBe("embarcacion");
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        "/api/v1/classify",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "X-API-Key": "wsa_secret" }),
        }),
      );

      const detRes = await executeDetectionsV1("wsa_secret", {
        points: [{ codigo_centro: 265, track_id: "90001" }],
        classify: true,
      });
      expect(detRes.inserted).toBe(2);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "/api/v1/detections",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "X-API-Key": "wsa_secret" }),
        }),
      );

      const single = await fetchTrackV1("wsa_secret", 12, "77");
      expect(single.final_class).toBe("boya");
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        "/api/v1/tracks/12/77",
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({ "X-API-Key": "wsa_secret" }),
        }),
      );

      await expect(
        executeDetectionsV1("wsa_readonly", { points: [{}], classify: true }),
      ).rejects.toThrow(/permiso 'ingest'/i);

      await expect(
        executeClassifyV1("bad_key", { tracks: ["265-208287"] }),
      ).rejects.toThrow(/API key inválida/i);
      expect(unauthorizedListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("normalizes all 4 backend shapes under Option A alert rule and expands relative evidence URLs", () => {
    // 1. classify:tracks with persona validado + embarcacion revisar + evidence relative URL
    const tracksEnv = normalizeTrackOutputs({
      mode: "classify_tracks",
      executionMode: "api_real",
      rule: DEFAULT_ALERT_RULE,
      raw: {
        results: [
          {
            track_key: "265-208287",
            final_class: "embarcacion",
            status: "confiable",
            prediction: { class: "embarcacion", confidence: 0.94, reliable: true },
            evidence: [{ id: "ev-1", status: "done", video: "/v1/evidence/ev-1/video" }],
          },
          {
            track_key: "265-208288",
            final_class: null,
            status: "revisar",
            prediction: { class: "persona", confidence: 0.58, reliable: false },
          },
          {
            track_key: "265-208289",
            final_class: "boya",
            status: "validado",
            validated: { label: "boya", at: 1700000000 },
          },
        ],
      },
    });

    expect(tracksEnv.total).toBe(3);
    expect(tracksEnv.modo_ejecucion).toBe("api_real");
    expect(tracksEnv.fuente_endpoint).toBe("/api/v1/classify");
    expect(tracksEnv.resultados[0]).toMatchObject({
      centro_id: 265,
      track_key: "265-208287",
      categoria_final: "embarcacion",
      estado_verificacion: "confiable",
      confianza_pct: 94,
      alerta_robo_sugerida: true,
      evidencia_video_url: "/api/v1/evidence/ev-1/video",
    });
    expect(tracksEnv.resultados[1]).toMatchObject({
      categoria_final: "persona",
      estado_verificacion: "revisar",
      confianza_pct: 58,
      alerta_robo_sugerida: false, // Option A blocks 'revisar' by default
    });
    expect(tracksEnv.resultados[2].alerta_robo_sugerida).toBe(false); // boya never alerts

    // Rule override enabling solo_confiables_o_validados: false fires on revisar
    const strictEnv = normalizeTrackOutputs({
      mode: "classify_tracks",
      executionMode: "api_real",
      rule: { ...DEFAULT_ALERT_RULE, solo_confiables_o_validados: false },
      raw: {
        results: [
          {
            track_key: "265-208288",
            final_class: null,
            status: "revisar",
            prediction: { class: "persona", confidence: 0.58, reliable: false },
          },
        ],
      },
    });
    expect(strictEnv.resultados[0].alerta_robo_sugerida).toBe(true);

    // 2. classify:points returning { class, confidence, reliable, probs }
    const pointsEnv = normalizeTrackOutputs({
      mode: "classify_points",
      executionMode: "api_real",
      rule: DEFAULT_ALERT_RULE,
      raw: {
        results: [
          {
            track_key: "14-901",
            class: "persona",
            confidence: 0.91,
            reliable: true,
            probs: { persona: 0.91, embarcacion: 0.09 },
          },
        ],
      },
    });
    expect(pointsEnv.resultados[0]).toMatchObject({
      centro_id: 14,
      categoria_final: "persona",
      estado_verificacion: "confiable",
      confianza_pct: 91,
      alerta_robo_sugerida: true,
      evidencia_video_url: null,
    });

    // 3. detections without active model (no results field)
    const detNoModelEnv = normalizeTrackOutputs({
      mode: "detections",
      executionMode: "api_real",
      rule: DEFAULT_ALERT_RULE,
      raw: { received: 5, inserted: 5, tracks: 2 },
    });
    expect(detNoModelEnv.total).toBe(0);
    expect(detNoModelEnv.resultados).toEqual([]);
    expect(detNoModelEnv.ingesta).toEqual({
      recibidos: 5,
      insertados: 5,
      tracks: 2,
    });

    // 4. GET single track
    const getEnv = normalizeTrackOutputs({
      mode: "track_get",
      executionMode: "api_real",
      rule: DEFAULT_ALERT_RULE,
      raw: {
        track_key: "7-123",
        final_class: "persona",
        status: "validado",
        validated: { label: "persona", at: 1700000100 },
      },
    });
    expect(getEnv.fuente_endpoint).toBe("/api/v1/tracks/{site_id}/{track_id}");
    expect(getEnv.resultados[0].alerta_robo_sugerida).toBe(true);
  });

  it("creates explicitly marked simulated demo outputs and code snippets without storing secrets", () => {
    const sim = simulateTrackOutputFlow("classify_points", {
      rule: DEFAULT_ALERT_RULE,
      siteId: 265,
      trackId: "208287",
    });
    expect(sim.normalized.modo_ejecucion).toBe("simulado");
    expect(sim.normalized.resultados[0].alerta_robo_sugerida).toBe(true);
    expect(localStorage.length).toBe(0);

    const snippets = buildIntegrationSnippets({
      mode: "classify_tracks",
      origin: "https://analyzer.wisensor.cl",
      apiKey: "wsa_demo_key",
      payloadJson: '{"tracks":["265-208287"]}',
      siteId: "265",
      trackId: "208287",
    });
    expect(snippets.curl).toContain("https://analyzer.wisensor.cl/api/v1/classify");
    expect(snippets.typescript).toContain("X-API-Key");
    expect(snippets.python).toContain("requests.post");

    // Detections Python snippet must use valid Python via json.loads (never bare `true`)
    const detPayload = buildDefaultInputPayload("detections", "265-track-99-a");
    expect(JSON.parse(detPayload).points[0].track_id).toBe("track-99-a");
    const pyDetSnippets = buildIntegrationSnippets({
      mode: "detections",
      origin: "https://analyzer.wisensor.cl",
      apiKey: "wsa_demo_key",
      payloadJson: detPayload,
      siteId: "265",
      trackId: "track-99-a",
    });
    expect(pyDetSnippets.python).toContain("json.loads(");
    expect(pyDetSnippets.python).not.toMatch(/json=\{.*:\s*true/);
  });

  it("builds a live recent-tracks preview envelope respecting Option A rules and string probs", () => {
    expect(buildRecentTracksPreview([], DEFAULT_ALERT_RULE)).toBeNull();

    const env = buildRecentTracksPreview(
      [
        {
          track_key: "265-208287",
          site_id: 265,
          centro: "Centro Quellón",
          n_points: 30,
          t_start: 1700000000,
          t_end: 1700000120,
          duration_s: 120,
          clase_fuente: "boatSmall",
          label: null,
          pred: "embarcacion",
          conf: 0.94,
          reliable: true,
          probs: '{"embarcacion":0.94,"persona":0.04,"boya":0.02}',
        },
        {
          track_key: "265-208288",
          site_id: 265,
          n_points: 12,
          t_start: 1700000010,
          t_end: 1700000050,
          duration_s: 40,
          clasificacion: "boya",
          label: "boya",
          pred: "boya",
          conf: 0.81,
          reliable: true,
        },
        {
          track_key: "265-208289",
          site_id: 265,
          n_points: 8,
          t_start: 1700000020,
          t_end: 1700000040,
          duration_s: 20,
          clase_fuente: "unknown",
          label: null,
          pred: "persona",
          conf: 0.52,
          reliable: false,
        },
      ],
      DEFAULT_ALERT_RULE,
    );

    expect(env).not.toBeNull();
    expect(env!.total).toBe(3);
    expect(env!.fuente_endpoint).toBe("/api/v1/classify");
    const runRes = buildRecentTracksPreviewResult(
      [
        {
          track_key: "265-208287",
          site_id: 265,
          n_points: 30,
          t_start: 1700000000,
          t_end: 1700000120,
          duration_s: 120,
          clase_fuente: "boatSmall",
          label: null,
          pred: "embarcacion",
          conf: 0.94,
          reliable: true,
        },
      ],
      DEFAULT_ALERT_RULE,
    );
    expect(runRes).not.toBeNull();
    const rawPreview = runRes!.raw;
    const firstClass =
      "results" in rawPreview ? rawPreview.results?.[0]?.final_class : null;
    expect(firstClass).toBe("embarcacion");
    expect(env!.resultados[0]).toMatchObject({
      track_key: "265-208287",
      categoria_final: "embarcacion",
      estado_verificacion: "confiable",
      confianza_pct: 94,
      alerta_robo_sugerida: true,
      probs: { embarcacion: 0.94, persona: 0.04, boya: 0.02 },
    });
    expect(env!.resultados[1]).toMatchObject({
      categoria_final: "boya",
      estado_verificacion: "validado",
      alerta_robo_sugerida: false,
    });
    expect(env!.resultados[2]).toMatchObject({
      categoria_final: "persona",
      estado_verificacion: "revisar",
      alerta_robo_sugerida: false,
    });
  });
});
