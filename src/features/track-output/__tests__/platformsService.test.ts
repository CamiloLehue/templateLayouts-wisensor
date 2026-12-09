import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  adaptPlatformOutputToEnvelope,
  buildPlatformSnippets,
  fetchPlatformOutputV1,
  ingestPlatformV1,
  platformsService,
} from "../services/platforms.service";
import { analyzerHttp } from "@/services/analyzerHttp";

describe("platformsService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("calls CRUD, test, key rotation and preview-output endpoints via analyzerHttp", async () => {
    const getSpy = vi.spyOn(analyzerHttp, "get").mockResolvedValue([]);
    const postSpy = vi.spyOn(analyzerHttp, "post").mockResolvedValue({ ok: true });
    const putSpy = vi.spyOn(analyzerHttp, "put").mockResolvedValue({ id: "p1" });
    const delSpy = vi.spyOn(analyzerHttp, "del").mockResolvedValue({ ok: true });

    await platformsService.list();
    expect(getSpy).toHaveBeenCalledWith("/platforms", { signal: undefined });

    await platformsService.create({
      name: "Plataforma Alfa",
      input_kind: "http_push",
      generate_key: true,
    });
    expect(postSpy).toHaveBeenCalledWith("/platforms", {
      name: "Plataforma Alfa",
      input_kind: "http_push",
      generate_key: true,
    });

    await platformsService.update("p1", { name: "Alfa v2" });
    expect(putSpy).toHaveBeenCalledWith("/platforms/p1", { name: "Alfa v2" });

    await platformsService.toggle("p1", false);
    expect(postSpy).toHaveBeenCalledWith("/platforms/p1/toggle", {
      enabled: false,
    });

    await platformsService.testInput({
      input_kind: "http_poll",
      input_url: "https://sensor.cl/tracks",
    });
    expect(postSpy).toHaveBeenCalledWith("/platforms/test", {
      input_kind: "http_poll",
      input_url: "https://sensor.cl/tracks",
    });

    await platformsService.rotateKey("p1", {
      name: "key-rot",
      revoke_previous: true,
    });
    expect(postSpy).toHaveBeenCalledWith("/platforms/p1/keys", {
      name: "key-rot",
      revoke_previous: true,
    });

    await platformsService.previewOutput("p1", { limit: 25, onlyAlerts: true });
    expect(getSpy).toHaveBeenCalledWith(
      "/platforms/p1/preview-output?limit=25&only_alerts=true",
      { signal: undefined },
    );

    await platformsService.remove("p1");
    expect(delSpy).toHaveBeenCalledWith("/platforms/p1");
  });

  it("executes direct /api/v1/platforms/{slug}/ingest and /output with X-API-Key and propagates 403", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          platform: { id: "p1", slug: "alfa", name: "Alfa", input_kind: "http_push" },
          generado_en: "2026-12-09T12:00:00Z",
          regla_alerta: { categorias: ["persona"], solo_confiables_o_validados: true },
          total: 1,
          resultados: [
            {
              track_key: "265-A-1",
              track_id: "A-1",
              codigo_centro: 265,
              final_class: "persona",
              status: "confiable",
              estado_verificacion: "confiable",
              alerta_robo_sugerida: true,
              prediction: { class: "persona", confidence: 0.91, margin: 0.5, probs: { persona: 0.91 }, model_id: "m1" },
              source: { raw: "person", normalized: "persona" },
              evidence: [],
              updated_at: 1796408391,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({
          detail: "Esta API key no tiene acceso a esta plataforma",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ received: 1, inserted: 1, skipped: 0, tracks: ["265-A-1"] }),
      });

    vi.stubGlobal("fetch", fetchMock);

    const out = await fetchPlatformOutputV1("alfa", "wsa_alfa_key", {
      limit: 10,
      onlyAlerts: true,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/platforms/alfa/output?limit=10&only_alerts=true",
      expect.objectContaining({
        headers: expect.objectContaining({ "X-API-Key": "wsa_alfa_key" }),
      }),
    );

    const envelope = adaptPlatformOutputToEnvelope(out, "api_real");
    expect(envelope.total).toBe(1);
    expect(envelope.resultados[0].alerta_robo_sugerida).toBe(true);
    expect(envelope.resultados[0].confianza_pct).toBe(91);

    await expect(
      fetchPlatformOutputV1("beta", "wsa_alfa_key"),
    ).rejects.toThrow(/no tiene acceso/i);

    const ingestRes = await ingestPlatformV1("alfa", "wsa_alfa_key", {
      points: [{ track_id: "A-1", lat: -42.5, lon: -73.7 }],
    });
    expect(ingestRes.inserted).toBe(1);

    const snippets = buildPlatformSnippets({
      id: "p1",
      slug: "alfa",
      name: "Alfa",
      input_kind: "http_push",
      input_method: "GET",
      has_input_headers: false,
      has_input_body: false,
      input_json_path: "",
      input_format: "auto",
      poll_interval_s: 15,
      default_site_id: 265,
      channels: ["magosRadar"],
      has_webhook_headers: false,
      alert_rule: { categorias: ["persona"], solo_confiables_o_validados: true },
      enabled: true,
      auto_predict: true,
      ingest_endpoint: "/api/v1/platforms/alfa/ingest",
      output_endpoint: "/api/v1/platforms/alfa/output",
      tracks_count: 1,
      api_keys: [],
      runtime: {
        connected: true,
        status: "ready",
        frames_rx: 0,
        points_ingested: 0,
        last_message_at: null,
        last_error: null,
        last_webhook_at: null,
        last_webhook_error: null,
        last_track_keys: [],
      },
    });
    expect(snippets.outputUrl).toContain("/api/v1/platforms/alfa/output");
    expect(snippets.ingestUrl).toContain("/api/v1/platforms/alfa/ingest");

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
