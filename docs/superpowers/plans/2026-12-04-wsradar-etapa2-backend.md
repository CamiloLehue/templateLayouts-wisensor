# Stream WebSocket (`wsRadar`) — Plan de Implementación Etapa 2 (Backend Python + Conexión UI)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar en `analyzer/backend` soporte nativo para `"bolla"`, normalización directa de mensajes `wsRadar` en `/api/v1/*`, un consumidor WebSocket persistente 24/7 (`websockets`) con resolución geográfica de `codigo_centro` y API `/api/ws-streams` conectada al módulo `/salida-tracks`.

**Architecture:** Reutilizar `store`, `crypto`, `livesync._points_table`/`_insert_points`, `classifier.predict_keys`, `sites`/`zones` y `websockets 17.4` (ya instalado en `.venv`) dentro de `app/services/wsradar.py`, protegido por `ADMIN_PREFIXES` para gestión y expuesto en `/salida-tracks` e `/integraciones` con tokens cifrados y enmascarados.

**Tech Stack:** FastAPI, DuckDB, PyArrow, Shapely, `websockets 17.4`, Pydantic/pytest, React + TanStack Query.

**Spec:** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/superpowers/specs/2026-12-04-wsradar-pipeline-design.md`

---

### Task 1 (Backend): Taxonomía `"bolla" → "boya"` + Normalizador y Geocerca en `wsradar.py` + soporte en `/api/v1` (TDD)

**Files:**
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/taxonomy.py`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/wsradar.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/v1.py`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/tests/test_wsradar.py`

- [ ] **Step 1 (RED):** Escribir pruebas en `tests/test_wsradar.py` validando:
  - `taxonomy.normalize("bolla") == "boya"`.
  - `wsradar.normalize_frame(...)` convierte `magosRadar`/`nanoRadar`/`spotter` a puntos `POINT_COLS`, descarta `magosRadarExcluded`, respeta `speed.parsedValue` y `ts` Unix.
  - `wsradar.resolve_site_id(lat, lon, default_site_id)` resuelve `centro_id` desde geocercas `zones` de `store` y usa `default_site_id` en zona abierta (`Area Libre`).
  - `POST /api/v1/classify` y `POST /api/v1/detections` aceptan un frame `wsRadar` con `site_id` opcional.
- [ ] **Step 2:** Confirmar fallo con `pytest` desde `/Users/roco/Desktop/SystemsAST/analyzer/backend/.venv/bin/pytest`.
- [ ] **Step 3 (GREEN):** Implementar regla `"bolla"` en `taxonomy.py`, crear funciones puras + normalizador en `wsradar.py` e integrar rama opcional en `v1.py`.
- [ ] **Step 4:** Verificar tests verdes + commit.

---

### Task 2 (Backend): Almacenamiento cifrado, Worker WebSocket persistente y Endpoints `/api/ws-streams` (TDD)

**Files:**
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/store.py` (si requiere esquema/tabla `ws_streams`)
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/wsradar.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/main.py`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/wsradar.py`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer/backend/tests/test_wsradar.py`

- [ ] **Step 1 (RED):** Añadir pruebas de CRUD cifrado en `store`, enmascaramiento de `?token=` en respuestas GET (`sanitize_url`), RBAC admin-only en `ADMIN_PREFIXES` (`"/api/ws-streams"`), ciclo de ingesta de un mensaje WS mockeado → `livesync._insert_points` + `classifier.predict_keys`, y shutdown limpio de hilos al salir de `lifespan`.
- [ ] **Step 2:** Confirmar fallo con `pytest`.
- [ ] **Step 3 (GREEN):** Implementar `wsradar.start()`, `stop()`, worker con reconexión exponencial (`websockets.connect`), rutas `/api/ws-streams` y montaje en `main.py`.
- [ ] **Step 4:** Verificar `pytest` 100% verde + commit backend.

---

### Task 3 (Frontend): Tarjeta de estado y gestión de streams servidor en `/salida-tracks` e `/integraciones` (TDD)

**Files:**
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/types/trackOutput.types.ts`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/services/wsRadarAdapter.ts`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/hooks/useTrackOutputFlow.ts`
- Create: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/components/WsServerStreamsCard.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/pages/TrackOutputPage.tsx`
- Modify: `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/integrations/pages/IntegrationsPage.tsx`

- [ ] **Step 1 (RED):** Pruebas en Vitest verificando carga de streams desde `GET /api/ws-streams`, RBAC (lectura resumida vs creación/eliminación solo admin con `ConfirmDialog`), toggle en vivo y actualización de documentación.
- [ ] **Step 2:** Confirmar RED → implementar → verificar Vitest + ESLint + `tsc` + `vite build` → revisión final integral `pro` → commit.
