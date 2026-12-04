# Track Output & Interactive API Pipeline (`/salida-tracks`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the new `src/features/track-output/` module (`/salida-tracks`) that visually represents and operationally executes how raw radar tracks enter Analyzer (`POST /api/v1/classify`, `POST /api/v1/detections`, `GET /api/v1/tracks/{site_id}/{track_id}`), get verified/classified against the active ML model & human taxonomy, and exit formatted in JSON ready for anti-theft external systems.

**Architecture:** Clean domain-sliced feature module (`types/`, `services/`, `hooks/`, `components/`, `pages/`, `index.ts`, `README.md`) reusing `<BentoTile>`, `<WorkflowContextBar>`, `<HelpHint>`, `<ConfirmDialog>`, existing CSS tokens (`src/index.css`), direct `fetch` calls to `/api/v1/*` with in-memory `X-API-Key` isolation, pure output transformers (`normalizeTrackOutputs` implementing Option A anti-theft rule), and an animated SVG + Bento interactive node pipeline diagram paired with an accessible 4-tab technical inspector.

**Tech Stack:** React 19, TypeScript, React Router v7, TanStack Query v5, Tailwind CSS v4 (existing palette tokens only), Tabler Icons, Vitest + Testing Library, ESLint.

**Spec:** `docs/superpowers/specs/2026-12-04-track-output-module-design.md` (approved 2026-12-04)

## Global Constraints

- Preserve `src/index.css` untouched; do not invent `brand-300..500`; wrap landmarks with `aria-label` or `<BentoTile>` (`<article>`); follow light/dark WCAG contrast (`dark:*` variants).
- Keep `X-API-Key` strictly in React component state in memory — never read/write secrets from `localStorage` or `sessionStorage`.
- Direct `/api/v1/*` calls MUST use `fetch(`${apiBase}/v1/...`)` rather than `analyzerHttp` so 401/403 API key failures stay local without opening `AnalyzerSessionModal`.
- `POST /api/v1/detections` real execution MUST be gated behind `<ConfirmDialog>` because it persists points into `rt_detalle`.
- Non-admin users MUST NOT trigger `GET /api/apikeys` (`useApiKeysList(isAdmin)` only) and can paste an external `X-API-Key` or run the explicitly labeled Demo Simulation mode.

## Review Focus

- `normalizeTrackOutputs` must handle all 4 backend shapes uniformly: (a) `POST /v1/classify` (`tracks` array returning `final_class`, `status`, `prediction`, `validated`, `source`, `evidence`), (b) `POST /v1/classify` (`points` returning `{ track_key, class, confidence, reliable, probs }`), (c) `GET /v1/tracks/{site_id}/{track_id}` (single `_classification` object), and (d) `POST /v1/detections` with `classify: false` or no active model (`{ received, inserted, tracks }` without `results`).
- Option A default rule for `alerta_robo_sugerida`: `(categoria_final === "persona" || categoria_final === "embarcacion") && (estado_verificacion === "validado" || estado_verificacion === "confiable")`, reactive to operator checkboxes (`categorias`, `incluirRevisar`).
- `PipelineDiagram` must avoid nested interactive elements inside `<button>`, stay keyboard accessible, use `prefers-reduced-motion: reduce` safely for SVG dash animations, and keep clear simulated-vs-real distinction (`modo_ejecucion === "simulado"`).
- `TrackOutputPage` must handle invalid JSON, empty `tracks`/`points`, invalid `site_id`/`track_id`, `401`/`403`/`409` backend details, and missing `navigator.clipboard`.
- Navigation integration must update `ConfigServer.test.ts` cleanly and leave `DEFAULT_API_PIPELINE_STEPS` untouched for existing pages while linking `/salida-tracks` from `IntegrationsPage` and `HomePage`.

---

### Task 1: Domain Types, HTTP `/v1/*` Client, Pure Output Transformers & Demo Simulation (`types/` + `services/`)

- [ ] **Step 1 (RED):** Write `src/features/track-output/__tests__/trackOutputService.test.ts` testing:
  1. `executeClassifyV1`, `executeDetectionsV1`, and `fetchTrackV1` calling `${apiBase}/v1/...` with `X-API-Key`, throwing backend `detail` cleanly on 401/403/409 without triggering `analyzerHttp` `onUnauthorized`.
  2. `normalizeTrackOutputs` across all 4 response shapes (`classify:tracks`, `classify:points`, `get:track`, `detections:no_results`), enforcing Option A rule (`alerta_robo_sugerida` true for `persona`/`embarcacion` when `validado`/`confiable`, false when `boya` or `revisar` unless operator overrides rule), normalizing `/v1/evidence/...` relative paths with active `apiBase`.
  3. `simulateTrackOutputFlow` returning explicitly marked `modo_ejecucion: "simulado"` envelopes for each input mode and `buildIntegrationSnippets` generating valid `cURL`, `TypeScript`, and `Python` snippets without persisting secrets.
- [ ] **Step 2:** Verify `trackOutputService.test.ts` fails RED.
- [ ] **Step 3:** Implement `src/features/track-output/types/trackOutput.types.ts` and `src/features/track-output/services/trackOutput.service.ts`.
- [ ] **Step 4 (GREEN):** Verify `trackOutputService.test.ts` + `eslint` + `tsc` pass cleanly.
- [ ] **Step 5:** Commit Task 1.

---

### Task 2: Flow Coordinator Hook & Visual Interactive Pipeline Diagram (`hooks/` + `PipelineDiagram.tsx`)

- [ ] **Step 1 (RED):** Write `src/features/track-output/__tests__/PipelineDiagram.test.tsx` verifying:
  1. Visual 3-column node rendering (`Entrada`, `Núcleo Analyzer`, `Salida clasificada`) with active vs dashed inactive nodes matching all 3 input endpoints and both output formats (`nativo_v1` vs `alerta_normalizada`).
  2. Clicking input/output nodes fires callbacks cleanly (`aria-pressed`), displays active ML model badge (`model.id`, `accuracy`), and marks `"Resultado simulado (demo)"` when running in simulated mode.
- [ ] **Step 2:** Verify `PipelineDiagram.test.tsx` fails RED.
- [ ] **Step 3:** Implement `src/features/track-output/hooks/useTrackOutputFlow.ts` (coordinating `mlModelService.listModels`, `reviewService.queryTracks` recent track suggestions, `useApiKeysList(isAdmin)`, `useApiKeyActions()`, JSON parsing validation, real vs simulated execution, and normalized output recalculation when alert rule changes) and `src/features/track-output/components/PipelineDiagram.tsx` (animated orthogonal SVG connectors + `motion-reduce:animate-none` + interactive Bento node cards).
- [ ] **Step 4 (GREEN):** Verify `PipelineDiagram.test.tsx` + `eslint` + `tsc` pass cleanly.
- [ ] **Step 5:** Commit Task 2.

---

### Task 3: Accessible 4-Tab Inspector Panel & `TrackOutputPage` (`components/OutputInspectorPanel.tsx` + `pages/TrackOutputPage.tsx` + Feature Exports)

- [ ] **Step 1 (RED):** Write `src/features/track-output/__tests__/TrackOutputPage.test.tsx` covering:
  1. Rendering `/salida-tracks` with `PipelineDiagram` first, `WorkflowContextBar` (5 steps), and `role="tablist"` 4-tab inspector (`Entrada y API Key`, `Verificación Analyzer`, `Output JSON`, `Código de integración`).
  2. Running **Simular flujo visual (demo)** without API key -> marks demo banner, populates `Verificación Analyzer` probabilities & `Output JSON` normalized payload, updates `alerta_robo_sugerida` live when toggling rule checkboxes.
  3. Executing real `POST /api/v1/classify` (both `points` and `tracks` with real track autocomplete), executing `GET /api/v1/tracks/{site}/{id}`, requiring `<ConfirmDialog>` confirmation before calling `POST /api/v1/detections`, handling `401`/`409` errors and invalid JSON cleanly, and guaranteeing `localStorage` remains empty.
  4. Non-admin access: does NOT call `/apikeys`, disables admin key creation while still allowing pasted key + demo simulation.
- [ ] **Step 2:** Verify `TrackOutputPage.test.tsx` fails RED.
- [ ] **Step 3:** Implement `src/features/track-output/components/OutputInspectorPanel.tsx`, `src/features/track-output/pages/TrackOutputPage.tsx`, `src/features/track-output/index.ts`, and `src/features/track-output/README.md`.
- [ ] **Step 4 (GREEN):** Verify `TrackOutputPage.test.tsx` + `eslint` + `tsc` pass cleanly.
- [ ] **Step 5:** Commit Task 3.

---

### Task 4: App Navigation Registration, Cross-Links, Global Docs & Final Review Gate

- [ ] **Step 1 (RED):** Update `src/config/__tests__/ConfigServer.test.ts` (including `/salida-tracks` — `"Salidas API"` in `api y modelo` sidebar group), `src/features/integrations/__tests__/IntegrationsPage.test.tsx` (link to `/salida-tracks`), and `src/features/home/__tests__/HomePage.test.tsx` (link/quick action for `/salida-tracks` for non-admin & `QUICK_ACTIONS`).
- [ ] **Step 2:** Verify updated navigation/integration tests fail RED.
- [ ] **Step 3:** Register `/salida-tracks` in `src/config/ConfigServer.tsx` (id `13`, `TrackOutputPage`), add cross-link button in `IntegrationsPage.tsx`, add non-admin fallback / quick action in `HomePage.tsx`, and document the new feature in `docs/DOCUMENTACION_GLOBAL.md`.
- [ ] **Step 4 (GREEN):** Run full `bunx vitest run`, `bunx eslint`, `bunx tsc -p tsconfig.app.json --noEmit`, and `bunx vite build`, commit Task 4, then dispatch ONE fresh-context `pro` final whole-branch reviewer and address any Critical/Important findings cleanly.
