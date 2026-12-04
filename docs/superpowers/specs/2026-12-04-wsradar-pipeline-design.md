# Diseño: Integración Multi-Radar WebSocket (`wsRadar`) en Salidas API y Backend (2 Etapas)

**Fecha:** 2026-12-04  
**Rama Frontend:** `fase-03` (`/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front`)  
**Backend:** `/Users/roco/Desktop/SystemsAST/analyzer/backend`  
**Módulo conectado:** `/salida-tracks` (`src/features/track-output/`) + `/api/ws-streams` + `/api/v1/*`

---

## 1. Contexto y Problema Real

La plataforma multi-radar externa emite un stream WebSocket (`/api-system/wsRadar?token=...`) con mensajes JSON que agrupan tracks de distintos radares en un mismo frame:

- **Canales incluidos:** `nanoRadar`, `magosRadar`, `spotter` (y metadatos auxiliares como `actividad.camaras`).
- **Exclusiones explícitas:** `magosRadarExcluded` lista `trackId` descartados (por ruido o filtro del origen).
- **Forma de cada track:** `{ trackId, mergedTrackIds, trackColor, positions: [{ lat, lon, speed: { source, parsedValue }, heading, snr, zona, nivel, ts }], behaviorClass, behaviorConfidence, behaviorSource, rcs }`.
- **Diferencias frente al esquema actual de Analyzer (`POINT_COLS` / `/api/v1/*`):**
  1. `wsRadar` no incluye `codigo_centro` explícito dentro del frame.
  2. `positions` suele traer **1 punto por mensaje** (`ts` Unix en segundos con decimales). El modelo ML cinemático (`trackfeatures`) necesita múltiples puntos consecutivos por track para calcular `duracion`, `desplazamiento`, `velocidad`, `tasa_giro`, etc.
  3. `"behaviorClass": "bolla"` no existe hoy en las reglas de [taxonomy.py](file:///Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/taxonomy.py) (solo reconoce `boya|buoy|immobile|inmovil`), por lo que caería en `"desconocido"`.
  4. Los navegadores bajo `https://` bloquean conexiones `ws://` sin TLS (Mixed Content), por lo que en producción el consumo continuo 24/7 debe hacerlo el servidor Python.

---

## 2. Enfoque Elegido vs Alternativa Descartada

### Enfoque elegido: Adaptador común `wsRadar → points` + Buffer multi-tick + Worker Backend (2 etapas)
- **Etapa 1 (Frontend `/salida-tracks`, sin cambios en backend):**
  - Nuevo 5.º nodo de entrada visual **"Stream WS (`wsRadar`)"** (`inputMode: "ws_radar"`).
  - Permite pegar mensajes JSON crudos de `wsRadar` o probar un stream `ws://`/`wss://` compatible desde entorno LAN/dev, seleccionando qué radares incluir (`magosRadar`, `nanoRadar`, `spotter`), ignorando `magosRadarExcluded`, fijando `codigo_centro` y mapeando `"bolla" → "boya"`.
  - Mantiene un **buffer en memoria por `trackId`** para acumular frames sucesivos (evitando clasificar a ciegas con un solo punto) y muestra en vivo el JSON convertido a `points` antes de enviarlo a `/api/v1/classify` o `/api/v1/detections` (confirmado con `ConfirmDialog`).
- **Etapa 2 (Backend `analyzer/backend` + UI conectada para 24/7):**
  - Servicio persistente `app/services/wsradar.py` apoyado en `websockets` (`17.4`, ya instalado en `.venv`) que mantiene conexiones WebSocket en segundo plano con reconexión exponencial, credenciales/token cifrados en `store` (igual que `connections`/`nvrs`) y sin problemas de Mixed Content.
  - Resolución automática de `codigo_centro` por `(lat, lon)` contra las geocercas/zonas de `sites` + `fallback_site_id` configurado en cada stream.
  - Regla `"bolla"` agregada a `taxonomy.py` + helper compartido de conversión `wsradar_to_points` utilizable tanto por el worker como opcionalmente por `POST /api/v1/classify` y `POST /api/v1/detections` cuando reciban frames `wsRadar` con `site_id`.
  - Endpoints `/api/ws-streams` protegidos por `ADMIN_PREFIXES` y visibles en `/salida-tracks` e `/integraciones`.

### Alternativa descartada: Ingestor rígido sin adaptador visual ni soporte `wsRadar` en `/api/v1`
- No permitiría auditar la conversión `wsRadar → Output` antes del despliegue backend ni consumir payloads multi-radar por HTTP desde sistemas intermedios.

---

## 3. Diseño Detallado — Etapa 1 (Frontend `/salida-tracks`)

### 3.1 Tipos y Servicio (`trackOutput.types.ts`, `wsRadarAdapter.ts`)
- Extender `TrackOutputInputMode` con `"ws_radar"`.
- Nuevo archivo puro `src/features/track-output/services/wsRadarAdapter.ts`:
  - **`parseWsRadarFrame(frame, options)`**:
    - Valida objeto con al menos uno de `magosRadar`, `nanoRadar`, `spotter` o `magosRadarExcluded`.
    - Construye un `Set` con `magosRadarExcluded` para descartar IDs excluidos.
    - Para cada canal habilitado (`channels: Array<"magosRadar" | "nanoRadar" | "spotter">`):
      - Normaliza `behaviorClass`: `"bolla"` → `"boya"` (respetando demás clases crudas).
      - Convierte cada elemento de `positions` en un punto compatible con `V1DetectionPoint`:
        - `codigo_centro`: `options.siteId` numérico elegido.
        - `track_id`: `track.trackId` (propagando metadatos `artefacto_naval: channelName`, `rcs`, `id_correlacion` si existe `mergedTrackIds[0]`).
        - `fechaDate`: `new Date(pos.ts * 1000).toISOString()` (tolerando segundos o milisegundos).
        - `latitud: pos.lat`, `longitud: pos.lon`, `velocidad: pos.speed?.parsedValue ?? Number(pos.speed?.source ?? 0)`, `heading: pos.heading`, `snr: pos.snr`, `zona: pos.zona`, `modulo: channelName`, `clasificacion: normalizedSourceClass`.
  - **`appendWsBuffer(prevBuffer, incomingPoints, maxPointsPerTrack = 60)`**:
    - Acumula ticks ordenados por `fechaDate` deduplicando `(track_id, fechaDate)` para construir trayectorias cinemáticas completas en memoria.
  - **`DEFAULT_WS_RADAR_SAMPLE`**: preset editable basado en el frame multi-radar real (`magosRadar` con `T4497278`, `magosRadarExcluded`, `nanoRadar`, `spotter`) con coordenadas anonimizadas/reales listas para simular o clasificar.

### 3.2 Flujo en `useTrackOutputFlow` + UI
- `PipelineDiagram`: agrega el 5.º nodo de entrada **"Stream WS (`wsRadar`)"** (`POST /api/v1/classify` o `detections` tras adaptación).
- `OutputInspectorPanel` (cuando `inputMode === "ws_radar"`):
  - Selector de `codigo_centro` destino (con autocompletado de sitios conocidos cuando hay sesión o input numérico) y checkboxes de canales (`magosRadar`, `nanoRadar`, `spotter`).
  - Modo de alimentación dual en el panel **Entrada y API Key**:
    1. **Pegar/Inyectar frame JSON `wsRadar` + "Acumular al buffer"** (funciona 100% sin red WS ni Mixed Content, incluso en simulación demo).
    2. **Conexión WebSocket en vivo (`ws://` / `wss://` en memoria, nunca `localStorage`)** con botón `Conectar` / `Desconectar`, alerta clara si el sitio está en `https://` y se ingresa `ws://` (Mixed Content → usar backend de Etapa 2), contador de ticks en buffer por `trackId`, y elección de acción real (`Clasificar en /v1/classify` vs `Ingestar en /v1/detections` con `ConfirmDialog`).
- **Seguridad:** la URL/token WS ingresados por el usuario permanecen estrictamente en estado React en memoria y nunca se graban en `localStorage` ni se interpolan sin sanitizar en snippets.

---

## 4. Diseño Detallado — Etapa 2 (Backend `analyzer/backend` + Conexión UI)

### 4.1 Taxonomía y Conversor Backend
- [taxonomy.py](file:///Users/roco/Desktop/SystemsAST/analyzer/backend/app/services/taxonomy.py): incluir `bolla` en el regex de `"boya"`: `r"^(boya|bolla|buoy|immobile|inmovil)$"`.
- Nuevo servicio `analyzer/backend/app/services/wsradar.py`:
  - **`resolve_site_id(lat, lon, zona, default_site_id)`**: busca en las geocercas cacheadas de `store.list_rows("zones")` si `(lon, lat)` cae dentro de un polígono o radio con `centro_id`; si no coincide con ninguno, usa `default_site_id` del stream (permitiendo streams multi-centro en una misma conexión multi-radar).
  - **`normalize_ws_payload(data, default_site_id, channels=None)`**: extrae puntos de `magosRadar`/`nanoRadar`/`spotter`, omite `magosRadarExcluded`, mapea todos los campos a `POINT_COLS`, y devuelve puntos listos para `livesync._points_table`.
  - **Worker asíncrono / hilo `wsradar`**:
    - Al arrancar `lifespan` en `main.py`, conecta cada stream habilitado (`enabled: True`) usando `websockets.connect(...)` en su propio bucle con reconexión exponencial (`2s → 30s`), enmascarando el `?token=...` en logs y respuestas API públicas.
    - Inserta lotes en `rt_detalle` mediante `livesync._points_table` + `livesync._insert_points` (`with ws._write_lock`), llama a `ws.bump()`, y cuando `auto_predict` y `classifier.active_model()` están activos ejecuta `classifier.predict_keys(keys)` manteniendo un anillo reciente de últimos tracks clasificados y errores del stream.

### 4.2 Almacenamiento Cifrado y Endpoints `/api/ws-streams` & `/api/v1`
- Tabla en `store` (`ws_streams`): `{ id, name, url_enc, default_site_id, channels_json, enabled, auto_predict, created_at, updated_at }` usando el mismo cifrado de `crypto` aplicado a `connections` (`url_enc` oculta `?token=...` en las respuestas GET mostrando solo host/ruta sanitizada + `has_token: true`).
- Agregar `"/api/ws-streams"` a `ADMIN_PREFIXES` en `main.py` (solo rol `admin` muta o consulta configuración; operadores no-admin pueden consultar estado resumido o probar el adaptador sin ver tokens).
- Endpoints en nuevo router o `detection.py`:
  - `GET /api/ws-streams` (lista sanitizada + estado en vivo: `connected`, `last_message_at`, `frames_rx`, `points_ingested`, `last_error`).
  - `POST /api/ws-streams`, `PUT /api/ws-streams/{id}`, `DELETE /api/ws-streams/{id}`.
  - `POST /api/ws-streams/{id}/toggle` (iniciar/detener worker en caliente).
  - `POST /api/ws-streams/test` (prueba temporal de conexión WS por pocos segundos o validación de frame sin persistir).
- En [v1.py](file:///Users/roco/Desktop/SystemsAST/analyzer/backend/app/routers/v1.py):
  - `POST /api/v1/classify` y `POST /api/v1/detections` aceptan opcionalmente formato `wsRadar` directo (`magosRadar` / `nanoRadar` / `spotter` + optional `site_id`), convirtiéndolo vía `wsradar.normalize_ws_payload` antes de extraer features/guardar.

### 4.3 Integración Visual Etapa 2 en Frontend (`/salida-tracks` + `/integraciones`)
- Mostrar tarjetas compactas de **Streams WS activos en servidor** (estado en vivo, último veredicto multi-radar, botón conectar/pausar para admins y `ConfirmDialog` antes de eliminar).
- En `IntegrationsPage` (`/integraciones`) añadir panel o acceso directo para administrar los streams WebSocket junto a NVRs y API keys.

---

## 5. Criterios de Verificación por Etapa

- **Etapa 1:** Vitest unitarios de `wsRadarAdapter` (`magosRadarExcluded`, `"bolla" → "boya"`, deduplicación/buffer multi-tick, extracción de `speed.parsedValue` y `ts`), pruebas de componente en `PipelineDiagram` y `TrackOutputPage` (modo `ws_radar` + simulación + envío a `/api/v1/classify` y `ConfirmDialog` en `/api/v1/detections`), ESLint, TypeScript `--noEmit` y `vite build`.
- **Etapa 2:** `pytest` backend (`wsradar.normalize_ws_payload`, `taxonomy.normalize("bolla") == "boya"`, resolución geográfica por `centro_id` + fallback, RBAC admin-only en `/api/ws-streams`, enmascaramiento de `?token=` en respuestas API, y aceptación de payload `wsRadar` en `/api/v1/classify` y `/api/v1/detections`) + pruebas frontend de gestión/estado en vivo de streams.
