import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PipelineDiagram } from "../components/PipelineDiagram";

afterEach(() => {
  cleanup();
});

describe("PipelineDiagram", () => {
  it("renders 2 clear intake channels (API HTTP vs WebSocket 24/7), ML engine, and live output summary", () => {
    const onSelectInput = vi.fn();
    const onSelectOutput = vi.fn();

    render(
      <PipelineDiagram
        inputMode="classify_points"
        intakeChannel="http"
        outputFormat="alerta_normalizada"
        phase="success"
        liveSource="api_real"
        connectedWsCount={1}
        activeModel={{
          id: "rf-prod-12",
          created_at: 1700000000,
          active: true,
          n_samples: 520,
          classes: ["persona", "embarcacion", "boya"],
          accuracy: 0.94,
          macro_f1: 0.92,
        }}
        lastOutput={{
          generado_en: "2026-12-04T18:00:00.000Z",
          modo_ejecucion: "api_real",
          fuente_endpoint: "/api/v1/classify",
          regla_alerta: {
            categorias: ["persona", "embarcacion"],
            solo_confiables_o_validados: true,
          },
          total: 1,
          resultados: [
            {
              evento_id: "265-208287",
              centro_id: 265,
              track_key: "265-208287",
              clase_fuente: "boatSmall",
              categoria_final: "embarcacion",
              estado_verificacion: "confiable",
              confianza_pct: 94,
              margin: 0.65,
              probs: { embarcacion: 0.94, persona: 0.04, boya: 0.02 },
              model_id: "rf-prod-12",
              alerta_robo_sugerida: true,
              evidencia_video_url: null,
              timestamp_iso: "2026-12-04T18:00:00.000Z",
            },
          ],
        }}
        onSelectInput={onSelectInput}
        onSelectOutput={onSelectOutput}
        onSelectChannel={(ch) =>
          onSelectInput(ch === "ws" ? "ws_radar" : "classify_points")
        }
      />,
    );

    expect(
      screen.getByRole("button", { name: /Vía API HTTP/i }),
    ).toHaveAttribute("aria-pressed", "true");

    // Switching primary channel to WebSocket 24/7 routes to ws_radar
    fireEvent.click(
      screen.getByRole("button", { name: /Radar WebSocket 24\/7/i }),
    );
    expect(onSelectInput).toHaveBeenCalledWith("ws_radar");

    // HTTP sub-options allow picking Ingesta en vivo cleanly
    fireEvent.click(screen.getByRole("button", { name: /Ingesta en vivo/i }));
    expect(onSelectInput).toHaveBeenCalledWith("detections");

    // Output node switches format
    const nativeOutBtn = screen.getByRole("button", {
      name: /Contrato Nativo JSON v1/i,
    });
    expect(nativeOutBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(nativeOutBtn);
    expect(onSelectOutput).toHaveBeenCalledWith("nativo_v1");

    expect(screen.getByText(/^Plataforma Analyzer$/i)).toBeInTheDocument();
    expect(screen.getByText(/rf-prod-12/i)).toBeInTheDocument();
    expect(screen.getAllByText(/94%/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/1 alerta sugerida/i)).toBeInTheDocument();
    expect(screen.getByText(/1 stream 24\/7 conectado/i)).toBeInTheDocument();
  });

  it("displays explicit demo warning badge when liveSource is simulado and handles missing ML model", () => {
    render(
      <PipelineDiagram
        inputMode="track_get"
        intakeChannel="http"
        outputFormat="nativo_v1"
        phase="success"
        liveSource="simulado"
        connectedWsCount={0}
        activeModel={null}
        lastOutput={{
          generado_en: "2026-12-04T18:00:00.000Z",
          modo_ejecucion: "simulado",
          fuente_endpoint: "/api/v1/tracks/{site_id}/{track_id}",
          regla_alerta: {
            categorias: ["persona", "embarcacion"],
            solo_confiables_o_validados: true,
          },
          total: 1,
          resultados: [
            {
              evento_id: "265-208287",
              centro_id: 265,
              track_key: "265-208287",
              clase_fuente: "boatSmall",
              categoria_final: "embarcacion",
              estado_verificacion: "confiable",
              confianza_pct: 95,
              margin: 0.72,
              probs: { embarcacion: 0.95, persona: 0.03, boya: 0.02 },
              model_id: "demo-rf-sim",
              alerta_robo_sugerida: true,
              evidencia_video_url: null,
              timestamp_iso: "2026-12-04T18:00:00.000Z",
            },
          ],
        }}
        onSelectInput={vi.fn()}
        onSelectOutput={vi.fn()}
        onSelectChannel={vi.fn()}
      />,
    );

    expect(screen.getByText(/Resultado simulado \(demo\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Sin modelo ML activo/i)).toBeInTheDocument();
  });
});
