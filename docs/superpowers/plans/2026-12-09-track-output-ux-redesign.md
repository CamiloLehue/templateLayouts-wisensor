# Rediseño UX `/salida-tracks` — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplificar `/salida-tracks` en un flujo guiado continuo (`Entrada HTTP / WebSocket 24/7 → Plataforma Analyzer → Salida en vivo`) con vista previa en vivo automática y botón **«Mostrar JSON / Ocultar JSON»**, eliminando ruido técnico y bloques desconectados.

**Architecture:** Reorganizar la vista en tres capas coherentes: (1) `PipelineDiagram` simplificado con conmutador de canal **API HTTP** vs **Radar WebSocket 24/7** que enlaza con la mesa inferior; (2) mesa de trabajo en 2 columnas (`Lo que entra` ↔ `Cómo se ve la salida en vivo`) dentro de `OutputInspectorPanel` con divulgación progresiva (`<details>` para credencial `X-API-Key`, editor JSON, regla anti-robo Opción A y snippets) y toggle `aria-expanded` para mostrar/ocultar el JSON; (3) auto-preview de tracks reales recientes (`buildRecentTracksPreview`) + integración natural de `WsServerStreamsCard` en el flujo WebSocket.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, `@tabler/icons-react`, Vitest, React Testing Library, Modern Web Guidance (`content-first-noise-reduction`, `accordion`, `accessibility`).

**Spec:** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/superpowers/specs/2026-12-09-track-output-ux-redesign.md`

---

## Global Constraints
- Mantener intactos `src/index.css`, `vite.config.ts`, `tsconfig*`, `eslint.config.js`, `libs/` y contratos backend existentes.
- No persistir `X-API-Key` ni URLs `?token=...` en `localStorage` ni `sessionStorage`.
- Mantener `ConfirmDialog` antes de `POST /api/v1/detections` (incluyendo modo `ws_radar`) y al eliminar streams servidor.
- Preservar la etiqueta `"Resultado simulado (demo)"` si una ejecución real posterior falla tras una simulación.
- Seguir Modern Web Guidance: divulgación progresiva con `<details>` (sin `<h*>` dentro de `<summary>`), botón **`Mostrar JSON` / `Ocultar JSON`** con `aria-expanded`, región `aria-live="polite"` para conteo de salida, checkboxes con `id` único y contraste light/dark validado.

---

### Task 1: Auto-preview de tracks recientes + canal de entrada (`useTrackOutputFlow` + `trackOutput.service.ts`)

**Files:**
- Modify: `src/features/track-output/types/trackOutput.types.ts`
- Modify: `src/features/track-output/services/trackOutput.service.ts`
- Modify: `src/features/track-output/hooks/useTrackOutputFlow.ts`
- Modify: `src/features/track-output/__tests__/trackOutputService.test.ts`

- [ ] **Step 1 (RED):** Añadir tests unitarios en `trackOutputService.test.ts` verificando `buildRecentTracksPreview(rows, rule)` (mapeo de `ReviewTrackRow` con `label`, `pred`, `conf`, `reliable`, `probs` string/objeto, evaluación de `alerta_robo_sugerida` Opción A y marca `modo_ejecucion` / `recientes_servidor`).
- [ ] **Step 2:** Confirmar fallo RED con `bunx vitest run src/features/track-output/__tests__/trackOutputService.test.ts`.
- [ ] **Step 3 (GREEN):** Añadir `TrackOutputIntakeChannel = "http" | "ws"` y `TrackOutputLiveSource = "api_real" | "simulado" | "recientes_servidor"` en `trackOutput.types.ts`; implementar `buildRecentTracksPreview` en `trackOutput.service.ts`; exponer `intakeChannel`, `setIntakeChannel`, `recentPreviewOutput`, `liveOutput`, `liveSource`, `activeResultEndpoint` y `resetToRecentPreview` en `useTrackOutputFlow.ts`.
- [ ] **Step 4:** Re-ejecutar `trackOutputService.test.ts`, `eslint` y `tsc`, y hacer commit.

---

### Task 2: Diagrama visual de 2 canales (`PipelineDiagram`) + Mesa Entrada ↔ Salida En Vivo con Toggle JSON (`OutputInspectorPanel`) + Streams 24/7 (`TrackOutputPage`)

**Files:**
- Modify: `src/features/track-output/components/PipelineDiagram.tsx`
- Modify: `src/features/track-output/components/OutputInspectorPanel.tsx`
- Modify: `src/features/track-output/pages/TrackOutputPage.tsx`
- Modify: `src/features/track-output/__tests__/PipelineDiagram.test.tsx`
- Modify: `src/features/track-output/__tests__/TrackOutputPage.test.tsx`
- Modify: `src/features/track-output/README.md`
- Modify: `docs/DOCUMENTACION_GLOBAL.md`

- [ ] **Step 1 (RED):** Actualizar `PipelineDiagram.test.tsx` y `TrackOutputPage.test.tsx` para verificar:
  1. Conmutador claro de 2 canales en `PipelineDiagram` (**API HTTP** vs **Radar WebSocket 24/7**) mostrando sus variantes sin saturar la vista inicial.
  2. Precarga automática de **«Cómo se ve la salida en vivo»** con los tracks recientes (`En vivo · Recientes del centro`), mostrando categoría `Radar → Analyzer`, confianza `%` y chip de alerta.
  3. Botón **`Mostrar JSON` / `Ocultar JSON`** con `aria-expanded` ocultando por defecto el JSON y desplegándolo al hacer clic (con selector `Payload Alerta Anti-Robo` vs `Contrato Nativo JSON v1` y `Copiar JSON`).
  4. Controles secundarios (`X-API-Key`, regla Opción A, payload crudo y código `cURL/TS/Python`) accesibles dentro de bloques `<details>`, actualizando reactivamente la salida en vivo al cambiar la regla anti-robo.
  5. Integración de `WsServerStreamsCard` dentro del flujo **Radar WebSocket 24/7** (con barra resumen visible arriba para streams activos + RBAC + `ConfirmDialog`), manteniendo todas las pruebas existentes de simulación demo, `/v1/classify`, `/v1/detections`, `ws_radar` y `localStorage.length === 0`.
- [ ] **Step 2:** Ejecutar `bunx vitest run src/features/track-output/` y confirmar fallos RED.
- [ ] **Step 3 (GREEN):** Refactorizar `PipelineDiagram.tsx`, `OutputInspectorPanel.tsx` (mesa 2 columnas Entrada ↔ Salida en vivo + Toggle JSON + `<details>`) y `TrackOutputPage.tsx` (conectando barra de streams 24/7 + modo WS + scroll/enfoque entre diagrama y secciones), manteniendo estilos de marca e indicadores light/dark.
- [ ] **Step 4:** Ejecutar `bunx vitest run src/features/track-output/ src/config/__tests__/ConfigServer.test.ts src/features/integrations/__tests__/IntegrationsPage.test.tsx src/features/home/__tests__/HomePage.test.tsx`, `eslint`, `tsc` y `vite build`, actualizar docs y hacer commit.

---

### Task 3: Revisión Final (`Model: pro`) y Cierre

- [ ] Ejecutar subagente de revisión en solo lectura sobre el diff completo del rediseño UX, corregir si hubiera algún hallazgo Crítico o Importante, re-verificar tests/lint/tsc/build y reportar resultados exactos al usuario.
