# Stream WebSocket (`wsRadar`) — Plan de Implementación Etapa 1 (Frontend)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Incorporar el 5.º nodo de entrada visual **"Stream WS (`wsRadar`)"** en `/salida-tracks` para convertir frames multi-radar (`magosRadar`, `nanoRadar`, `spotter`) al esquema `points` de Analyzer, acumular ticks en memoria por `trackId` y enviarlos al flujo real `/api/v1/classify` o `/api/v1/detections` (o simulación demo).

**Architecture:** Adaptador puro `wsRadarAdapter.ts` desacoplado de red y UI; soporte reactivo en `useTrackOutputFlow` (estado de buffer por track, cliente `WebSocket` en vivo opcional en memoria sin `localStorage`, detección preventiva de Mixed Content `https://` + `ws://`), 5.º nodo en `PipelineDiagram` y controles específicos dentro de `OutputInspectorPanel` (respetando accesibilidad de pestañas, checkboxes con `id`, contraste light/dark y `ConfirmDialog` para `detections`).

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, `@tabler/icons-react`, Vitest, React Testing Library.

**Spec:** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/superpowers/specs/2026-12-04-wsradar-pipeline-design.md`

---

## Global Constraints
- Mantener `src/index.css`, `vite.config.ts`, `tsconfig*`, `eslint.config.js`, `libs/` y `ConfirmDialog` intactos.
- No almacenar nunca tokens `X-API-Key` ni URLs `?token=...` en `localStorage` ni `sessionStorage`.
- Mantener `fetch` directo en `/api/v1/*` sin pasar por `analyzerHttp`.
- Excluir `magosRadarExcluded` y normalizar `"bolla" → "boya"` antes de clasificar.

## Review Focus
- Mensajes `wsRadar` vacíos, JSON inválido, frames donde todos los IDs están en `magosRadarExcluded` o sin `positions`.
- `positions` con 1 punto por tick: deduplicación y orden temporal al acumular múltiples ticks para el mismo `trackId`.
- Bloqueo preventivo cuando el usuario intenta conectar `ws://` desde página `https://` (Mixed Content) avisando usar pegar/simular o Etapa 2 en backend.
- Cierre y limpieza de conexión `WebSocket` en unmount/desconexión sin fugas de memoria.

---

### Task 1: Tipos + Adaptador puro `wsRadarAdapter.ts` y tests unitarios (TDD)

**Files:**
- Modify: `src/features/track-output/types/trackOutput.types.ts`
- Create: `src/features/track-output/services/wsRadarAdapter.ts`
- Modify: `src/features/track-output/services/trackOutput.service.ts`
- Create: `src/features/track-output/__tests__/wsRadarAdapter.test.ts`

- [ ] **Step 1 (RED):** Crear `src/features/track-output/__tests__/wsRadarAdapter.test.ts` probando:
  1. Conversión de `magosRadar`, `nanoRadar` y `spotter` a puntos `V1DetectionPoint` (`codigo_centro`, `track_id`, `latitud`, `longitud`, `velocidad: speed.parsedValue`, `heading`, `snr`, `rcs`, `zona`, `modulo`, `fechaDate` ISO).
  2. Exclusión estricta de `trackId` presentes en `magosRadarExcluded`.
  3. Normalización de `behaviorClass: "bolla"` → `clasificacion: "boya"`.
  4. Acumulación + deduplicación en `appendWsBuffer` preservando orden temporal hasta `maxPointsPerTrack`.
  5. `simulateTrackOutputFlow("ws_radar", ...)` y `buildIntegrationSnippets` en modo `"ws_radar"`.
- [ ] **Step 2:** Ejecutar `bunx vitest run src/features/track-output/__tests__/wsRadarAdapter.test.ts` y confirmar fallo RED.
- [ ] **Step 3 (GREEN):** Actualizar `trackOutput.types.ts` (`"ws_radar"` en `TrackOutputInputMode`, tipos `WsRadarChannel`, `WsRadarFrame`, `WsRadarParseResult`, `WsRadarTargetAction = "classify" | "detections"`), implementar `wsRadarAdapter.ts` (`WS_RADAR_CHANNELS`, `DEFAULT_WS_RADAR_SAMPLE`, `parseWsRadarFrame`, `appendWsBuffer`, `maskWsUrlToken`), y registrar `"ws_radar"` en `ENDPOINT_BY_MODE` / `simulateTrackOutputFlow` / `buildIntegrationSnippets` en `trackOutput.service.ts`.
- [ ] **Step 4:** Re-ejecutar `bunx vitest run src/features/track-output/__tests__/wsRadarAdapter.test.ts src/features/track-output/__tests__/trackOutputService.test.ts`, verificar `eslint` + `tsc`, y hacer commit.

---

### Task 2: Hook `useTrackOutputFlow` + 5.º nodo en `PipelineDiagram` y UI en `OutputInspectorPanel` (TDD)

**Files:**
- Modify: `src/features/track-output/hooks/useTrackOutputFlow.ts`
- Modify: `src/features/track-output/components/PipelineDiagram.tsx`
- Modify: `src/features/track-output/components/OutputInspectorPanel.tsx`
- Modify: `src/features/track-output/index.ts`
- Modify: `src/features/track-output/__tests__/PipelineDiagram.test.tsx`
- Modify: `src/features/track-output/__tests__/TrackOutputPage.test.tsx`

- [ ] **Step 1 (RED):** Actualizar `PipelineDiagram.test.tsx` y `TrackOutputPage.test.tsx` para verificar:
  1. Presencia e interacción del 5.º nodo **"Stream WS (`wsRadar`)"** en `PipelineDiagram`.
  2. Selección de `codigo_centro`, canales (`magosRadar`, `nanoRadar`, `spotter`), carga de frame `wsRadar` en buffer multi-tick y envío a `/api/v1/classify` sin exponer tokens en `localStorage`.
  3. Uso obligatorio de `ConfirmDialog` cuando la acción destino en modo `ws_radar` sea `/api/v1/detections`.
  4. Manejo limpio de conexión/desconexión `WebSocket` mockeado y limpieza en desmontaje.
- [ ] **Step 2:** Ejecutar `bunx vitest run src/features/track-output/` y confirmar fallos RED.
- [ ] **Step 3 (GREEN):**
  - En `useTrackOutputFlow.ts`: estado de `wsSiteId` (`265`), `wsChannels` (`["magosRadar", "nanoRadar", "spotter"]`), `wsTargetAction` (`"classify" | "detections"`), `wsUrlInput` (en memoria únicamente), `wsFrameText`, `wsStatus` (`"disconnected" | "connecting" | "connected" | "error"`), `wsBufferByTrack` + lista aplanada `wsBufferedPoints`, helpers `ingestWsFrameText`, `appendParsedWsPoints`, `clearWsBuffer`, `connectLiveWs` / `disconnectLiveWs` (con chequeo de Mixed Content `window.location.protocol === "https:" && /^ws:\/\//i` y `useEffect` de limpieza en desmontaje) y soporte en `executeRealFlowNow` + `triggerRealExecution`.
  - En `PipelineDiagram.tsx`: añadir `"ws_radar"` al arreglo `INPUT_NODES` con ícono `IconBroadcast` y badge descriptivo.
  - En `OutputInspectorPanel.tsx`: renderizar controles específicos de `inputMode === "ws_radar"` en Panel 1 (selector `codigo_centro`, checkboxes de canales con `id`, selector de acción `/v1/classify` vs `/v1/detections`, editor de frame JSON `wsRadar` + botón `"Acumular frame en buffer"`, resumen de ticks acumulados por `trackId` + preview JSON `points` resultante, y conector WS en vivo con aviso claro de Mixed Content / Etapa 2).
- [ ] **Step 4:** Ejecutar `bunx vitest run`, `bunx eslint`, `tsc`, y `bunx vite build`, actualizar `README.md` y `docs/DOCUMENTACION_GLOBAL.md`, y hacer commit de Etapa 1.
