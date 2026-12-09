import { useState } from "react";
import { IconBroadcast } from "@tabler/icons-react";
import { Button, ConfirmDialog, HelpHint, WorkflowContextBar } from "@/components/ui";
import { AnalyzerSessionBridge } from "@/features/auth";
import { OutputInspectorPanel } from "../components/OutputInspectorPanel";
import { PipelineDiagram } from "../components/PipelineDiagram";
import { PlatformFormModal } from "../components/PlatformFormModal";
import { PlatformsDirectoryCard } from "../components/PlatformsDirectoryCard";
import { WsServerStreamsCard } from "../components/WsServerStreamsCard";
import { useTrackOutputFlow } from "../hooks/useTrackOutputFlow";
import type { PlatformPipelineRecord } from "../types/trackOutput.types";

const OUTPUT_WORKFLOW_STEPS = [
  { id: "review", label: "1. Revisión", to: "/revision", preserveSite: true, preserveTrack: true },
  { id: "classcheck", label: "2. Verificación Categorías", to: "/verificacion-categorias", preserveTrack: true },
  { id: "model", label: "3. Modelo ML", to: "/modelo-ml" },
  { id: "integrations", label: "4. Integraciones", to: "/integraciones" },
  { id: "output", label: "5. Salidas API", to: "/salida-tracks" },
];

/**
 * Módulo unificado de entrada y salida en vivo de tracks clasificados (`/salida-tracks`).
 */
export function TrackOutputPage() {
  const flow = useTrackOutputFlow();
  const [platformModalOpen, setPlatformModalOpen] = useState(false);
  const [editingPlatform, setEditingPlatform] =
    useState<PlatformPipelineRecord | null>(null);
  const connectedWsCount = flow.serverStreams.filter(
    (s) => s.runtime?.connected,
  ).length;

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
            1) Recibe tracks por API HTTP o WebSocket 24/7, 2) Analyzer los categoriza y 3) visualiza abajo la salida en vivo (con JSON opcional para sistemas anti-robo).
          </p>
          <div className="mt-2">
            <HelpHint
              label="¿Cómo consumen este output otros sistemas?"
              description="Un sistema externo envía detecciones o track_keys con su X-API-Key a POST /api/v1/classify o conecta un stream multi-radar wsRadar, recibiendo categoría final, confianza y bandera alerta_robo_sugerida."
            />
          </div>
        </div>

        {flow.intakeChannel === "http" && flow.serverStreams.length > 0 && (
          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-background/70 px-3 py-2 text-xs">
            <IconBroadcast size={15} className="text-sky-600 dark:text-sky-400" />
            <span className="text-secondary">
              {connectedWsCount}/{flow.serverStreams.length} streams 24/7
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => flow.setIntakeChannel("ws")}
            >
              Ver streams WS
            </Button>
          </div>
        )}
      </header>

      {/* 1. Plataformas externas registradas (entrada cruda → salida única aislada por plataforma) */}
      <PlatformsDirectoryCard
        isAdmin={flow.isAdmin}
        canMutate={flow.canMutate}
        platforms={flow.platforms}
        selectedPlatformId={flow.selectedPlatform?.id ?? null}
        isLoading={flow.platformsLoading}
        isFetching={flow.platformsFetching}
        isDeleting={flow.isDeletingPlatform}
        isRotatingKey={flow.isRotatingPlatformKey}
        lastCreatedKey={flow.lastCreatedPlatformKey}
        onDismissCreatedKey={flow.dismissCreatedPlatformKey}
        onSelectPlatform={flow.selectPlatform}
        onOpenCreate={() => {
          setEditingPlatform(null);
          setPlatformModalOpen(true);
        }}
        onOpenEdit={(plat) => {
          setEditingPlatform(plat);
          setPlatformModalOpen(true);
        }}
        onToggle={flow.togglePlatform}
        onDelete={flow.deletePlatform}
        onRotateKey={(id) =>
          flow.rotatePlatformKey(id, { revokePrevious: false })
        }
        onRefresh={flow.refetchPlatforms}
      />

      {/* 2. Diagrama visual claro: Recepción (HTTP vs WS) -> Analyzer -> Salida */}
      <PipelineDiagram
        inputMode={flow.inputMode}
        intakeChannel={flow.intakeChannel}
        outputFormat={flow.outputFormat}
        phase={flow.phase}
        liveSource={flow.liveSource}
        connectedWsCount={connectedWsCount}
        activeModel={flow.activeModel}
        lastOutput={flow.liveOutput}
        selectedPlatform={flow.selectedPlatform}
        onSelectChannel={flow.setIntakeChannel}
        onSelectInput={flow.setInputMode}
        onSelectOutput={flow.setOutputFormat}
      />

      {/* 2. Mesa operativa unificada: Lo que entra ↔ Cómo se ve la salida en vivo + Toggle JSON */}
      <OutputInspectorPanel flow={flow} />

      {/* 3. Gestión e ingesta WebSocket 24/7 integrada dentro del canal WebSocket */}
      {flow.intakeChannel === "ws" && (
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
      )}

      <PlatformFormModal
        open={platformModalOpen}
        editingPlatform={editingPlatform}
        isSaving={flow.isCreatingPlatform || flow.isUpdatingPlatform}
        isTesting={flow.isTestingPlatform}
        onClose={() => {
          setPlatformModalOpen(false);
          setEditingPlatform(null);
        }}
        onSave={(payload, editId) =>
          editId
            ? flow.updatePlatform(editId, payload)
            : flow.createPlatform(payload)
        }
        onTest={flow.testPlatformInput}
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
