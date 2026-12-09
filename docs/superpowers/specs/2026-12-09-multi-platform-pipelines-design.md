# Diseño: Flujo Explícito Multi-Plataforma (API Cruda → Analyzer → API Procesada Única)

**Fecha:** 2026-12-09  
**Backend:** `/Users/roco/Desktop/SystemsAST/analyzer/backend`  
**Frontend:** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front` (ruta `/salida-tracks`)

---

## 1. Intención y Alcance

Resolver la necesidad operativa de conectar **múltiples plataformas externas heterogéneas** donde cada plataforma tiene su propia fuente de tracks sin procesar y necesita consumir **su propia API procesada** con la categorización verificada por Analyzer (`persona`, `embarcacion`, `boya`, etc.) y bandera anti-robo, **operando en paralelo sin alterar las conexiones de bases de datos existentes (`/repositorio`, `connections.py`, `livesync.py`)** y **alimentando 100% de los módulos analíticos del sistema (`En vivo`, `Panorama`, `Centro 360`, `Revisión`, `Verificación Categorías`, `Modelo ML`, `Alertas`, `Casos` e `Informes`)**.

---

## 2. Enfoques Considerados

- **Enfoque 1 — Catálogo Unificado de "Plataformas" sobre el Workspace Analítico Compartido + API Dedicada por Plataforma (Elegido):**
  - Introduce la entidad **`platforms`** en backend (con `slug` único por plataforma, esquema de entrada configurable, credencial `X-API-Key` vinculada a `platform_id` y salida aislada por plataforma).
  - Un único motor compartido (`platforms.ingest_platform_docs`) inserta los puntos en `rt_detalle`, actualiza la cabecera `rt_tracks` (necesaria para `En vivo`), ejecuta `classifier.predict_keys`, indexa `(platform_id, track_key)` en `platform_tracks` para aislar la salida, y despacha Webhook Push opcional si la plataforma lo configura.
- **Enfoque 2 — Tablas aisladas por plataforma fuera de `rt_detalle`/`rt_tracks` [Descartado]:** rompería el requisito obligatorio de que todas las APIs registradas sigan aprovechando las analíticas completas del sistema (`En vivo`, `360`, `Panorama`, `Revisión`, `Modelo ML`, `Alertas`).

---

## 3. Arquitectura Backend (`analyzer/backend`)

### 3.1 Persistencia en SQLite (`app/store.py`)
1. **Tabla `platforms`:**
   - `id TEXT PRIMARY KEY`
   - `slug TEXT NOT NULL UNIQUE` (identificador estable para `/api/v1/platforms/{slug}/...`, ej. `magos-norte`)
   - `name TEXT NOT NULL`
   - `input_kind TEXT NOT NULL` (`"http_poll"` | `"ws_radar"` | `"http_push"`)
   - `input_url_enc TEXT` (URL HTTP o WS con query tokens cifrados vía `crypto.encrypt`; opcional para `http_push`)
   - `input_method TEXT DEFAULT 'GET'` (`GET` | `POST` para `http_poll`)
   - `input_headers_enc TEXT` (JSON cifrado con cabeceras externas como `Authorization` o `X-API-Key` para `http_poll` / `ws_radar`)
   - `input_body_enc TEXT` (body JSON opcional cifrado para `http_poll` con método `POST`)
   - `input_json_path TEXT` (ruta punto-separada opcional para extraer el arreglo/objeto dentro de respuestas REST externas, ej. `data.tracks`)
   - `input_format TEXT DEFAULT 'auto'` (`"auto"` | `"ws_radar"` | `"points"`)
   - `poll_interval_s INTEGER DEFAULT 15` (intervalo en segundos para `http_poll`, mínimo 5s)
   - `default_site_id INTEGER` (respaldo si las geocercas no cubren la coordenada)
   - `channels TEXT DEFAULT '["magosRadar","nanoRadar","spotter"]'` (aplicado si el origen trae formato `wsRadar`)
   - `webhook_url_enc TEXT` (URL destino cifrada opcional para enviar la salida procesada por HTTP POST)
   - `webhook_headers_enc TEXT` (cabeceras opcionales cifradas para el Webhook saliente)
   - `alert_rule TEXT DEFAULT '{"categorias":["persona","embarcacion"],"solo_confiables_o_validados":true}'`
   - `enabled INTEGER DEFAULT 1`
   - `auto_predict INTEGER DEFAULT 1`
   - `created_at REAL`, `updated_at REAL`
2. **Tabla `platform_tracks`:**
   - `platform_id TEXT NOT NULL`, `track_key TEXT NOT NULL`, `updated_at REAL`
   - `PRIMARY KEY (platform_id, track_key)` + índice `idx_platform_tracks_pid(platform_id, updated_at DESC)` para consultar de forma aislada y veloz la salida de cada plataforma.
3. **Migración en `api_keys` (`SCHEMA` + `COLUMN_MIGRATIONS`):**
   - Declarar `platform_id TEXT` en el `CREATE TABLE` de `api_keys` y añadirla también en `COLUMN_MIGRATIONS` para bases existentes (`NULL` = llave global compatible hacia atrás; no nulo = llave dedicada estricta).
   - Añadir `"alert_rule"` al conjunto `JSON_FIELDS` de `store.py` para serialización automática como objeto JSON.
4. **Compatibilidad con `ws_streams`:**
   - Las conexiones existentes en `ws_streams` siguen funcionando o se unifican sin romper `/api/ws-streams`; los workers `wsradar` siguen activos y `platforms` reutiliza `wsradar.normalize_frame` y `livesync._insert_points`.

### 3.2 Conversor Flexible de APIs Crudas + Integración Analítica (`app/services/platforms.py`)
1. **Adaptador universal `parse_external_payload(raw_data, platform)`:**
   - Si `input_json_path` está definido, navega esa ruta (ej. `payload["data"]["items"]`).
   - Si el payload tiene estructura `wsRadar` (`magosRadar` / `nanoRadar` / `spotter`), reutiliza `wsradar.normalize_frame` (`"bolla" → "boya"`, exclusión `magosRadarExcluded`, `speed.parsedValue`, geocerca + `default_site_id`).
   - Si viene como lista JSON `[...]` o dict con clave `"points"`, `"tracks"`, `"data"`, `"results"` o `"items"`, mapea automáticamente alias comunes a `POINT_COLS`:
     - ID track: `track_id` | `trackId` | `id`
     - Centro: `codigo_centro` | `site_id` | `siteId` | geocerca `(lat, lon)` | `default_site_id`
     - Coordenadas: `latitud` | `lat` | `latitude`, `longitud` | `lon` | `lng` | `longitude`
     - Cinemática: `velocidad` | `speed` (incluyendo `speed.parsedValue`), `heading` | `rumbo` | `course`, `snr`, `rcs`
     - Tiempo: `fechaDate` | `ts` | `timestamp` | `created_at` (ISO o Unix s/ms). **Antiduplicación sin timestamp en `http_poll`:** si un snapshot REST externo no trae fecha/timestamp, se calcula un hash de estado `(lat, lon, velocidad, heading, clasificacion)` por `(platform_id, track_id)` y solo se emite un nuevo punto si cambia respecto al último snapshot visto.
     - Clase origen: `clasificacion` | `behaviorClass` | `class` | `type` (normalizando vía `taxonomy.normalize`, ya con `"bolla" → "boya"`).
2. **Ingesta unificada en Workspace Analítico (`ingest_platform_docs`):**
   - Asegura tablas DuckDB (`livesync.ensure_tables()`).
   - Toda escritura en DuckDB se ejecuta bajo `with ws._write_lock:` (obligatorio porque `livesync._insert_points` y `_upsert` usan tablas temporales con nombre fijo `_rt_batch` / `_rt_up` / `_rt_up2`).
   - Inserta en `rt_detalle` con `_deterministic_oid`, `codigo_centro` entero garantizado (`fallback default_site_id or 0`) y ventana temporal acotada `(min_ts - 120s, max_ts + 120s)`.
   - **Agregación incremental y upsert de `rt_tracks`:** recalcula la cabecera desde `rt_detalle` para los `track_key` tocados (`fechaDate = max(fechaDate)`, `fechaDate_registro = min(fechaDate)`, `duracion`, `distancia` aproximada, `velocidad`, `snr`, `clasificacion`, `id_correlacion`, `artefacto_naval`, `model = platform.name`, `empresa = platform.slug`, `centro = platform.name`) pasando `extra_select=", CAST(codigo_centro AS VARCHAR) || '-' || id_correlacion AS corr_key"` a `livesync._upsert("rt_tracks", ...)`. Así los frames de 1 punto jamás sobreescriben `duracion` ni `distancia` con `0`, y alimentan **En vivo**, **Panorama**, **Centro 360**, **Revisión**, **Verificación Categorías**, **Casos**, **Alertas** e **Informes**.
   - **Solo si `inserted > 0`:** ejecuta `classifier.predict_keys(keys)` cuando `auto_predict` y `classifier.active_model()` existen, llama `ws.bump()`, actualiza `platform_tracks` y despacha el Webhook saliente en hilo independiente **fuera** de `ws._write_lock`.
   - **Limpieza de referencias:** al consultar `/api/v1/platforms/{slug}/output`, filtra por presencia real o limpia claves purgadas por retención.
3. **Workers de Entrada y Seguridad SSRF (`start()` / `stop()` + `ADMIN_PREFIXES` en `main.py`):**
   - Se registra `"/api/platforms"` en `ADMIN_PREFIXES` y `platforms.start()` / `platforms.stop()` dentro de `lifespan` en `main.py`.
   - Todos los workers (`http_poll` y `ws_radar`) usan control de concurrencia por generación (`_rt_lock`, `_workers`, `_stream_gens`, `expected_gen`, `stop_ev.wait()`), ejecutando `httpx.Client(timeout=10)` fuera de `ws._write_lock`.
   - Validación estricta de esquema (`http://`/`https://` en `input_url` de `http_poll` y `webhook_url`, `ws://`/`wss://` en `ws_radar`) y enmascaramiento de tokens/headers en logs y errores.
4. **Seguridad y aislamiento estricto de `api_keys` (`app/services/apikeys.py` + `app/routers/v1.py`):**
   - `apikeys.create(name, scopes, platform_id=None)`: crea llaves dedicadas a una plataforma.
   - **Aislamiento en rutas globales y por plataforma:** toda llave vinculada a una plataforma (`platform_id != None`) queda **restringida exclusivamente a `/api/v1/platforms/{slug}/*` de su plataforma** — recibe HTTP `403` si intenta usar otra plataforma o los endpoints globales (`/api/v1/classify`, `/api/v1/detections`, `/api/v1/tracks/*`, `/api/v1/labels`, `/api/v1/evidence/*`). Las llaves globales (`platform_id=None`) mantienen acceso completo.
   - **Comportamiento de `alerta_robo_sugerida` sin modelo activo:** cuando no hay modelo entrenado (`status == "sin_modelo"`), `alerta_robo_sugerida` permanece en `false` si `solo_confiables_o_validados=true` (Opción A estricta evita falsas alarmas sin clasificación confiable).

### 3.3 Nuevos Endpoints
- **Gestión UI (`/api/platforms*`, protegidos bajo `ADMIN_PREFIXES` para mutaciones/pruebas; `GET` enmascarado para usuarios con sesión):**
  - `GET /api/platforms` (lista plataformas con `input_url_masked`, `has_input_headers`, `webhook_url_masked`, rutas de entrada/salida procesada, contador de tracks, telemetría en vivo `frames_rx`, `points_ingested`, `last_error`, `last_track_keys`).
  - `POST /api/platforms` (crea plataforma y opcionalmente genera su `api_key` dedicada one-time devuelta una sola vez).
  - `PUT /api/platforms/{id}`, `POST /api/platforms/{id}/toggle`, `DELETE /api/platforms/{id}`.
  - `POST /api/platforms/{id}/rotate-key` (revoca opcionalmente llaves dedicadas previas o emite nueva `X-API-Key` vinculada a `platform_id`).
  - `POST /api/platforms/test-input` (consulta 1 vez la URL HTTP/WS sin guardar o evalúa un JSON pegado para previsualizar cuántos puntos/tracks extrae el adaptador).
- **Integración Externa `/api/v1/platforms/{slug}/*` (autenticación `X-API-Key`):**
  - `POST /api/v1/platforms/{slug}/ingest`: recibe un payload crudo (formato estándar, `wsRadar`, lista o ruta configurada en la plataforma), procesa/clasifica en el workspace completo y responde con la salida ya procesada.
  - `GET /api/v1/platforms/{slug}/output`: devuelve **únicamente los tracks ya procesados de esa plataforma** (`limit`, `since`, `only_alerts`, `format=normalized|raw`), listos para consumo externo con `categoria_final`, `estado_verificacion`, `alerta_robo_sugerida`, `confianza_pct`, `probs` y `evidencia_video_url`.

---

## 4. Diseño Frontend (`/salida-tracks` — `src/features/track-output/`)

Reemplazar la confusión actual por una interfaz centrada explícitamente en **Plataformas Conectadas (Entrada cruda → Analyzer → Salida procesada)**:

1. **Barra superior / Directorio de Plataformas Registradas (`PlatformsDirectoryCard`):**
   - Tarjetas compactas de cada plataforma integrada (ej. `Multi-Radar Norte`, `Sistema Bahía Sur`, plus chip `"Entrada Global /api/v1"` para pruebas generales sin plataforma específica), mostrando estado del conector (`API HTTP polling`, `WebSocket 24/7`, `Push HTTP`), cuántos tracks procesados tiene, y botón **`+ Registrar API de Plataforma`**.
   - Un usuario no-admin ve todas las plataformas y sus salidas en vivo, sin controles de alta/edición/eliminación.
2. **Modal o Drawer claro `+ Registrar / Editar Plataforma` (Entrada ↔ Salida en lenguaje claro):**
   - **Paso 1 — Cómo recibimos los tracks sin procesar:** elegir entre `Consultar API HTTP externa (Polling)`, `Conectar WebSocket (wsRadar)` o `La plataforma nos envía datos (Push HTTP)`, ingresando URL/token/headers (solo cifrados en backend, nunca en `localStorage`), centro de respaldo y prueba rápida `"Probar lectura en crudo"`.
   - **Paso 2 — Cómo entrega Analyzer la API procesada:** muestra automáticamente el endpoint dedicado generado **`GET /api/v1/platforms/{slug}/output`**, opción de emitir su **`X-API-Key` exclusiva** (mostrada 1 vez para copiar), regla anti-robo Opción A de esa plataforma y **Webhook destino opcional**.
3. **Flujo visual unificado de la plataforma seleccionada (`PipelineDiagram` + `OutputInspectorPanel`):**
   - Muestra exactamente **Entrada de `[Nombre Plataforma]` → Motor Analyzer (ML + En Vivo + 360 + Revisión) → Salida única `/api/v1/platforms/{slug}/output`**.
   - Mantiene en **Cómo se ve la salida en vivo** la vista visual legible de los tracks recién categorizados de esa plataforma + el botón **`Mostrar JSON` / `Ocultar JSON`** (`aria-expanded`) mostrando el payload exacto de `GET /api/v1/platforms/{slug}/output`, junto con un probador rápido para simular o probar inyección contra esa plataforma y enlaces directos a **En vivo (`/live`)** y **Revisión (`/revision`)** para demostrar la continuidad analítica.

---

## 5. Verificación Requerida
- **Backend (`unittest`):**
  - Coexistencia intacta de `/api/repo` (`livesync` BD) y `platforms`.
  - Conversión de payload HTTP externo (`data.tracks`, lista directa, `wsRadar`, alias `lat`/`lng`/`trackId`/`speed`), inserción en `rt_detalle` **y upsert en `rt_tracks`** (verificado consultando `live.overview()` / `review.query_tracks()`!).
  - Aislamiento estricto por `platform_id` en `api_keys`: llave de Plataforma A recibe `403` al intentar leer/ingestar Plataforma B, mientras llaves globales (`platform_id=None`) mantienen acceso y cada plataforma devuelve únicamente sus propios tracks en `GET /api/v1/platforms/{slug}/output`.
  - Cifrado de `input_url_enc` / `input_headers_enc` / `webhook_url_enc`, enmascaramiento de secretos en `GET /api/platforms`, y RBAC `401`/`403`.
- **Frontend (`vitest` + `eslint` + `tsc` + `vite build`):**
  - Selección entre múltiples plataformas actualizando el diagrama Entrada → Salida única, auto-preview de la salida de esa plataforma, toggle `Mostrar/Ocultar JSON`, creación/prueba/rotación de llave/eliminación con `<ConfirmDialog>` para `admin`, bloqueo de mutaciones para no-admin, y cero secretos en `localStorage`.
