import { ConfirmDialog, HelpHint, WorkflowContextBar } from "@/components/ui";
import { AnalyzerSessionBridge } from "@/features/auth";
import { OutputInspectorPanel } from "../components/OutputInspectorPanel";
import { PipelineDiagram } from "../components/PipelineDiagram";
import { WsServerStreamsCard } from "../components/WsServerStreamsCard";
import { useTrackOutputFlow } from "../hooks/useTrackOutputFlow";

const OUTPUT_WORKFLOW_STEPS = [
  { id: "review", label: "1. Revisión", to: "/revision", preserveSite: true, preserveTrack: true },
  { id: "classcheck", label: "2. Verificación Categorías", to: "/verificacion-categorias", preserveTrack: true },
  { id: "model", label: "3. Modelo ML", to: "/modelo-ml" },
  { id: "integrations", label: "4. Integraciones", to: "/integraciones" },
  { id: "output", label: "5. Salidas API", to: "/salida-tracks" },
];

/**
 * Módulo de salida e integración visual de tracks clasificados (`/salida-tracks`).
 */
export function TrackOutputPage() {
  const flow = useTrackOutputFlow();

  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <AnalyzerSessionBridge />

      <WorkflowContextBar
        title="Flujo de categorización API"
        currentStep="output"
        steps={OUTPUT_WORKFLOW_STEPS}
        nextStep={{ label: "Revisar tracks", to: "/revision" }}
      />

      <header className="flex flex-col gap-2 rounded-2xl border border-border bg-foreground p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-primary">
            Salidas API de tracks clasificados
          </h1>
          <p className="mt-0.5 text-xs text-secondary">
            Visualiza y prueba cómo ingresan tracks crudos al motor Analyzer, se verifican contra el modelo activo y salen listos en JSON para sistemas externos contra robo de cultivo.
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo consumen este output otros sistemas?"
              description="Un sistema externo envía detecciones o track_keys con su X-API-Key a POST /api/v1/classify (sin guardar) o POST /api/v1/detections (ingesta + clasificación), recibiendo la categoría final, confianza y bandera alerta_robo_sugerida."
            />
          </div>
        </div>
      </header>

      {/* Representación visual interactiva primero */}
      <PipelineDiagram
        inputMode={flow.inputMode}
        outputFormat={flow.outputFormat}
        phase={flow.phase}
        executionMode={flow.executionMode}
        activeModel={flow.activeModel}
        lastOutput={flow.normalizedOutput}
        onSelectInput={flow.setInputMode}
        onSelectOutput={flow.setOutputFormat}
      />

      {/* Lógica completa: API Input, Verificación ML, JSON Output y Snippets */}
      <OutputInspectorPanel flow={flow} />

      {/* Etapa 2: Streams WebSocket persistentes 24/7 gestionados en backend */}
      <WsServerStreamsCard
        isAdmin={flow.isAdmin}
        canMutate={flow.canMutate}
        streams={flow.serverStreams}
        isLoading={flow.serverStreamsLoading}
        isFetching={flow.serverStreamsFetching}
        isCreating={flow.isCreatingServerStream}
        isDeleting={flow.isDeletingServerStream}
        isTesting={flow.isTestingServerStream}
        onRefresh={flow.refetchServerStreams}
        onCreate={flow.createServerStream}
        onToggle={flow.toggleServerStream}
        onDelete={flow.deleteServerStream}
        onTest={flow.testServerStream}
      />

      <ConfirmDialog
        open={flow.confirmIngestOpen}
        title="Confirmar ingesta real en /api/v1/detections"
        description="Este endpoint inserta los puntos enviados dentro de la tabla en vivo rt_detalle del servidor antes de clasificarlos. Para pruebas sin persistencia usa POST /api/v1/classify."
        confirmLabel="Sí, ingerir y clasificar"
        variant="warning"
        isConfirming={flow.phase === "running"}
        onCancel={() => flow.setConfirmIngestOpen(false)}
        onConfirm={() => {
          flow.setConfirmIngestOpen(false);
          void flow.executeRealFlowNow();
        }}
      />
    </div>
  );
}

export default TrackOutputPage;
