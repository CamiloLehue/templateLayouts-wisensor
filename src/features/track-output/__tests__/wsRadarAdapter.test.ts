import { describe, expect, it } from "vitest";
import {
  DEFAULT_ALERT_RULE,
  buildIntegrationSnippets,
  simulateTrackOutputFlow,
} from "../services/trackOutput.service";
import {
  DEFAULT_WS_RADAR_SAMPLE,
  appendWsBuffer,
  flattenWsBuffer,
  maskWsUrlToken,
  parseWsRadarFrame,
  summarizeWsBuffer,
} from "../services/wsRadarAdapter";

describe("wsRadarAdapter", () => {
  it("parses magosRadar/nanoRadar/spotter frames, excludes magosRadarExcluded, and normalizes bolla -> boya", () => {
    const sample = {
      nanoRadar: [
        {
          trackId: "N-100",
          positions: [
            {
              lat: -42.54,
              lon: -73.76,
              speed: { source: "1.5", parsedValue: 1.5 },
              heading: 90,
              snr: 22.1,
              zona: "Canal",
              ts: 1796408392.5,
            },
          ],
          behaviorClass: "person",
          rcs: 14.2,
        },
      ],
      magosRadar: [
        {
          trackId: "T4497278",
          mergedTrackIds: ["T4497298", "T4497299"],
          positions: [
            {
              lat: -42.5334495,
              lon: -73.771633,
              speed: { source: "0.0", parsedValue: 0 },
              heading: 202.1,
              snr: 27.9,
              zona: "Area Libre",
              nivel: 0,
              ts: 1796408391.787,
            },
          ],
          behaviorClass: "bolla",
          behaviorConfidence: 0.726,
          rcs: 122.93,
        },
        {
          trackId: "T4495379",
          positions: [
            {
              lat: -42.55,
              lon: -73.78,
              speed: { source: "0.0", parsedValue: 0 },
              heading: 10,
              snr: 11,
              ts: 1796408392,
            },
          ],
          behaviorClass: "boatSmall",
        },
      ],
      magosRadarExcluded: ["T4495379"],
      spotter: [],
    };

    const parsed = parseWsRadarFrame(sample, {
      siteId: 265,
      channels: ["magosRadar", "nanoRadar", "spotter"],
    });

    expect(parsed.excludedSkipped).toBe(1);
    expect(parsed.points).toHaveLength(2);
    expect(parsed.trackIds).toEqual(["T4497278", "N-100"]);

    const buoyPt = parsed.points[0];
    expect(buoyPt).toMatchObject({
      codigo_centro: 265,
      track_id: "T4497278",
      id_correlacion: "T4497298",
      clasificacion: "boya",
      latitud: -42.5334495,
      longitud: -73.771633,
      velocidad: 0,
      heading: 202.1,
      snr: 27.9,
      rcs: 122.93,
      zona: "Area Libre",
      modulo: "magosRadar",
      artefacto_naval: "magosRadar",
    });
    expect(typeof buoyPt.fechaDate).toBe("string");
    expect(parsed.points[1].clasificacion).toBe("person");

    // Empty channels list yields 0 points (does not implicitly turn all channels back on)
    const emptyChannels = parseWsRadarFrame(sample, { siteId: 265, channels: [] });
    expect(emptyChannels.points).toHaveLength(0);
    expect(emptyChannels.trackIds).toEqual([]);
  });

  it("accumulates multi-tick points per trackId without duplicating identical timestamps", () => {
    const p1 = {
      codigo_centro: 265,
      track_id: "T4497278",
      fechaDate: "2026-12-04T15:00:00.000Z",
      clasificacion: "boya",
      latitud: -42.53,
      longitud: -73.77,
    };
    const p1Dup = { ...p1, snr: 30 };
    const p2 = {
      codigo_centro: 265,
      track_id: "T4497278",
      fechaDate: "2026-12-04T15:00:05.000Z",
      clasificacion: "boya",
      latitud: -42.531,
      longitud: -73.771,
    };

    let buf = appendWsBuffer({}, [p1]);
    buf = appendWsBuffer(buf, [p1Dup, p2], 50);

    const flat = flattenWsBuffer(buf);
    expect(flat).toHaveLength(2);
    expect(flat[1].fechaDate).toBe("2026-12-04T15:00:05.000Z");

    const summary = summarizeWsBuffer(buf);
    expect(summary).toEqual([
      expect.objectContaining({
        trackId: "T4497278",
        pointCount: 2,
        lastSourceClass: "boya",
      }),
    ]);
  });

  it("masks token query parameter in WS URLs and integrates ws_radar mode in service helpers", () => {
    expect(
      maskWsUrlToken(
        "ws://192.10.254.111/api-system/wsRadar?token=secret.jwt.token&foo=1",
      ),
    ).toBe("ws://192.10.254.111/api-system/wsRadar?token=***&foo=1");

    expect(() => JSON.parse(DEFAULT_WS_RADAR_SAMPLE)).not.toThrow();

    const sim = simulateTrackOutputFlow("ws_radar", {
      rule: DEFAULT_ALERT_RULE,
      siteId: 265,
      trackId: "T4497278",
    });
    expect(sim.normalized.modo_ejecucion).toBe("simulado");
    expect(sim.normalized.resultados[0].track_key).toBe("265-T4497278");

    const snippets = buildIntegrationSnippets({
      mode: "ws_radar",
      origin: "https://analyzer.wisensor.cl",
      apiKey: "wsa_demo_key",
      payloadJson: '{"points":[{"codigo_centro":265,"track_id":"T4497278"}]}',
      siteId: "265",
      trackId: "T4497278",
    });
    expect(snippets.endpoint).toBe("https://analyzer.wisensor.cl/api/v1/classify");
    expect(snippets.curl).toContain("/api/v1/classify");
    expect(snippets.python).toContain("json.loads(");
  });
});
