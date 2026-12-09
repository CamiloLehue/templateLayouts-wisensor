# Flujo Explícito Multi-Plataforma (`API Cruda → Analyzer → API Procesada Única`) — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir registrar múltiples plataformas externas (API REST polling, WebSocket 24/7 o Push HTTP) funcionando en paralelo con las conexiones BD actuales, alimentando todas las analíticas de Analyzer (`rt_detalle`, `rt_tracks`, `rt_pred`) y entregando por cada plataforma una API de salida única procesada (`GET /api/v1/platforms/{slug}/output` + `X-API-Key` dedicada y Webhook opcional).

**Architecture:** Persistencia en SQLite (`platforms`, `platform_tracks`, `api_keys.platform_id`) con URLs y cabeceras cifradas por `crypto.encrypt`, motor compartido `app/services/platforms.py` bajo `ws._write_lock` con agregación incremental de `rt_tracks` desde `rt_detalle`, aislamiento de llaves dedicadas en `app/routers/v1.py`, y catálogo visual unificado en `/salida-tracks` conectado a `GET/POST/PUT/DELETE /api/platforms` y `/api/v1/platforms/{slug}/output`.

**Tech Stack:** FastAPI, DuckDB, PyArrow, Shapely, `httpx`, `websockets 17.4`, SQLite/Fernet, React 19, TypeScript, TanStack Query v5, Vitest, Python `unittest`.

**Spec:** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/superpowers/specs/2026-12-09-multi-platform-pipelines-design.md`

---

## Global Constraints
- Mantener intactas las conexiones BD existentes (`/repositorio`, `connections.py`, `livesync.py`), `/api/ws-streams`, `src/index.css`, `vite.config.ts`, `tsconfig*`, `eslint.config.js` y `libs/`.
- Toda escritura en DuckDB va dentro de `with ws._write_lock:`. HTTP polling (`httpx`), WebSocket (`websockets`) y Webhooks corren fuera del lock.
- Llaves con `platform_id != None` solo acceden a su propia plataforma (HTTP 403 en otras plataformas y endpoints globales `/api/v1/*`).
- Secretos (`X-API-Key`, tokens/headers externos, webhooks) nunca se almacenan en `localStorage`/`sessionStorage` y siempre se enmascaran en `GET /api/platforms` y mensajes de error.

---

### Task 1 (Backend): Esquema `store.py` + `apikeys.py` (`platform_id`) + Aislamiento en `routers/v1.py`

**Files:**
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/store.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/apikeys.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/detection.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/v1.py`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/tests/test_platforms.py`

- [ ] **Step 1 (RED):** Escribir pruebas en `tests/test_platforms.py` verificando creación de llave con `platform_id`, rechazo `403` de llave dedicada en rutas globales (`/api/v1/classify`, `/api/v1/detections`, `/api/v1/tracks/*`, `/api/v1/labels`) y compatibilidad total de llaves globales (`platform_id=None`).
- [ ] **Step 2:** Confirmar fallo RED con `.venv/bin/python -m unittest discover -s tests -p "test_*.py" -v`.
- [ ] **Step 3 (GREEN):** Añadir tablas `platforms` y `platform_tracks`, columna `api_keys.platform_id` (`SCHEMA` + `COLUMN_MIGRATIONS`), `"alert_rule"` en `JSON_FIELDS` en `store.py`; actualizar `apikeys.create(..., platform_id=None)` y `require()` / rutas globales en `v1.py` + `detection.py`.
- [ ] **Step 4:** Confirmar tests verdes (`test_wsradar.py` + `test_platforms.py`).

---

### Task 2 (Backend): Motor `app/services/platforms.py` (Conversor Universal, Workspace `rt_detalle` + `rt_tracks`, Workers y Webhooks)

**Files:**
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/platforms.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/tests/test_platforms.py`

- [ ] **Step 1 (RED):** Añadir pruebas en `test_platforms.py` verificando:
  - `parse_external_payload` para: (a) API REST con `input_json_path="data.tracks"` + alias `trackId`/`lat`/`lng`/`speed`/`ts`, (b) lista JSON directa `[...]` sin timestamp (antiduplicación por hash de estado), y (c) frame `wsRadar` (`magosRadar`, `bolla → boya`, `magosRadarExcluded`).
  - `ingest_platform_docs`: inserta en `rt_detalle`, agrega/upsertea `rt_tracks` (`empresa=slug`, `centro=name`, `corr_key`, `duracion` acumulada tras múltiples ticks), actualiza `platform_tracks`, verifica aparición en `live.overview()` / `review.query_tracks()` y valida que `inserted == 0` no dispara predictor ni Webhook.
  - CRUD cifrado, enmascaramiento de tokens/headers, validación SSRF (`http/https` para `http_poll` y `webhook_url`, `ws/wss` para `ws_radar`), aislamiento entre plataformas y `alerta_robo_sugerida: false` cuando no hay modelo activo con `solo_confiables_o_validados=True`.
- [ ] **Step 2:** Confirmar fallo RED con `unittest`.
- [ ] **Step 3 (GREEN):** Implementar `platforms.py` completo (reutilizando helpers de `wsradar.py` y `livesync._upsert` bajo `ws._write_lock`, más `_rt_lock` / `_workers` / `_stream_gens` para workers `http_poll` y `ws_radar` + despacho Webhook asíncrono).
- [ ] **Step 4:** Confirmar todos los tests backend verdes.

---

### Task 3 (Backend): Endpoints `/api/platforms*`, `/api/v1/platforms/{slug}/ingest|output` y `main.py`

**Files:**
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/platforms.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/v1.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/main.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/tests/test_platforms.py`

- [ ] **Step 1 (RED):** Pruebas HTTP con `TestClient(main.app)` verificando:
  - RBAC `/api/platforms`: `401` sin sesión, `403` no-admin en `POST/PUT/DELETE/toggle/rotate-key/test-input`, `200` enmascarado en `GET` autenticado.
  - `POST /api/platforms` devolviendo llave dedicada one-time (`platform_id` correcto).
  - Aislamiento por plataforma: `POST /api/v1/platforms/alfa/ingest` + `GET /api/v1/platforms/alfa/output` funcionan con llave de `alfa` y llave global, pero devuelven `403` con llave de `beta`; además la salida de `alfa` nunca incluye tracks de `beta`.
- [ ] **Step 2:** Confirmar fallo RED.
- [ ] **Step 3 (GREEN):** Implementar `routers/platforms.py`, añadir endpoints de plataforma en `routers/v1.py` y montar `platforms.router` + `"/api/platforms"` en `ADMIN_PREFIXES` + `platforms.start()`/`stop()` en `main.py`.
- [ ] **Step 4:** Verificar suite Python completa (`unittest discover`).

---

### Task 4 (Frontend): Servicios, Tipos y Estado de Plataformas en `track-output`

**Files:**
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/types/trackOutput.types.ts`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/services/platforms.service.ts`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/hooks/useTrackOutputFlow.ts`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/index.ts`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/__tests__/platformsService.test.ts`

- [ ] **Step 1 (RED):** Escribir tests unitarios de `platformsService` (CRUD `/platforms`, `testInput`, `rotateKey`, `ingestPlatformV1`, `fetchPlatformOutputV1` vía `fetch` directo aislando `401`/`403`).
- [ ] **Step 2:** Confirmar fallo RED con `vitest`.
- [ ] **Step 3 (GREEN):** Implementar tipos (`PlatformPipelineRecord`, `PlatformPipelineInput`, `PlatformInputKind`), `platformsService` (`analyzerHttp` para `/platforms*`, `fetch` directo para `/api/v1/platforms/{slug}/*`), e integrar en `useTrackOutputFlow` la plataforma seleccionada (`selectedPlatformId`, carga automática de `GET /api/v1/platforms/{slug}/output` cuando no hay simulación manual, creación/edición/prueba/rotación de llave/toggle/eliminación).
- [ ] **Step 4:** Confirmar tests + `eslint` + `tsc` verdes y hacer commit.

---

### Task 5 (Frontend): Directorio de Plataformas + UI Explícita Entrada Cruda → Salida Procesada en `/salida-tracks` + Docs + Review Final

**Files:**
- Create: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/components/PlatformsDirectoryCard.tsx`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/components/PlatformFormModal.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/components/PipelineDiagram.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/components/OutputInspectorPanel.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/pages/TrackOutputPage.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/__tests__/PipelineDiagram.test.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/__tests__/TrackOutputPage.test.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/README.md`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md`

- [ ] **Step 1 (RED):** Añadir tests en `TrackOutputPage.test.tsx` y `PipelineDiagram.test.tsx` cubriendo: selección entre múltiples plataformas conectadas (`Multi-Radar Norte` vs `Bahía Sur`), alta de plataforma HTTP Polling (`+ Registrar plataforma`, mostrando 1 vez la `X-API-Key` generada y su endpoint de salida `GET /api/v1/platforms/{slug}/output`), actualización automática de la salida en vivo al cambiar de plataforma con toggle **`Mostrar JSON` / `Ocultar JSON`**, eliminación con `<ConfirmDialog>`, RBAC no-admin, cero secretos en `localStorage` y preservación de pruebas previas.
- [ ] **Step 2:** Confirmar fallo RED.
- [ ] **Step 3 (GREEN):** Implementar `PlatformsDirectoryCard`, `PlatformFormModal` (con prueba en vivo `testInput` + generación/copia de llave one-time en memoria), reflejar la plataforma seleccionada en `PipelineDiagram` (`Entrada de [Plataforma] → Analyzer + En Vivo/360/Revisión → Salida /api/v1/platforms/{slug}/output`) y `OutputInspectorPanel` (snippets dinámicos para ingest/output de esa plataforma).
- [ ] **Step 4:** Ejecutar suite backend (`unittest`), frontend (`vitest`, `eslint`, `tsc`, `vite build`), commit y revisión integral final `Model: pro`.
