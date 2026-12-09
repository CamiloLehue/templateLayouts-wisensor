# Feature `track-output` (`/salida-tracks`)

## 1. Propósito y alcance
Representar visualmente y operar de extremo a extremo el pipeline de **entrada → verificación/clasificación Analyzer → salida JSON lista para consumo externo** de tracks categorizados contra robo de cultivo.

## 2. Arquitectura y archivos clave
- `types/trackOutput.types.ts`: contratos de entrada (`classify_points`, `classify_tracks`, `detections`, `track_get`, `ws_radar`), regla de alerta Opción A y sobre normalizado de salida.
- `services/wsRadarAdapter.ts`: adaptador multi-radar (`magosRadar`, `nanoRadar`, `spotter`) que filtra `magosRadarExcluded`, normaliza `"bolla" → "boya"`, mantiene un buffer móvil por `trackId` en memoria y enmascara tokens WS.
- `services/trackOutput.service.ts`: llamadas `fetch` directas a `/api/v1/classify`, `/api/v1/detections` y `/api/v1/tracks/{site_id}/{track_id}` con cabecera `X-API-Key` (sin efectos secundarios en `analyzerHttp`), normalizador `normalizeTrackOutputs`, simulador demo (`simulateTrackOutputFlow`) y generador de código (`cURL`, `TypeScript`, `Python`).
- `services/platforms.service.ts`: cliente CRUD/test/rotación de llaves para `/api/platforms*`, llamadas directas `/api/v1/platforms/{slug}/ingest|output` con `X-API-Key` aislada y adaptador a `NormalizedTrackOutputEnvelope`.
- `hooks/useTrackOutputFlow.ts`: estado reactivo del flujo, carga de modelo activo (`/ml/models`), plataformas externas registradas y su vista previa aislada (`/api/platforms/{id}/preview-output`), sugerencias de tracks reales recientes (`/review/tracks`) y resumen de llaves para roles `admin`.
- `components/PlatformsDirectoryCard.tsx` y `components/PlatformFormModal.tsx`: directorio de plataformas externas conectadas (`http_poll`, `ws_radar`, `http_push`) con creación/edición, prueba de conexión, rotación y aviso de único uso de `X-API-Key` en memoria, copia del endpoint único `GET /api/v1/platforms/{slug}/output` y confirmación `<ConfirmDialog>` al eliminar.
- `components/PipelineDiagram.tsx`: diagrama visual interactivo de 3 pasos con selector dual (**API HTTP** vs **Radar WebSocket 24/7**) → **Plataforma Analyzer** → **Salida categorizada** (destacando el endpoint único de la plataforma seleccionada).
- `components/OutputInspectorPanel.tsx`: mesa operativa unificada de 2 columnas (**Lo que entra** ↔ **Cómo se ve la salida en vivo**) con auto-preview de plataforma aislada o tracks recientes, divulgación progresiva `<details>` (regla Opción A, payload JSON manual y código dedicado por plataforma) y botón **`Mostrar JSON` / `Ocultar JSON`** (`aria-expanded`).
- `components/WsServerStreamsCard.tsx`: tarjeta de gestión y telemetría en vivo para streams WebSocket 24/7 integrada al elegir el canal **Radar WebSocket 24/7** (`/api/ws-streams`).
- `pages/TrackOutputPage.tsx`: vista `/salida-tracks` con directorio multi-plataforma en paralelo a `/repositorio`, indicador compacto de streams 24/7 activos y `<ConfirmDialog>` obligatorio antes de mutar mediante `/v1/detections` o eliminar plataformas/streams.

## 3. Pruebas
- `src/features/track-output/__tests__/platformsService.test.ts`
- `src/features/track-output/__tests__/trackOutputService.test.ts`
- `src/features/track-output/__tests__/wsRadarAdapter.test.ts`
- `src/features/track-output/__tests__/PipelineDiagram.test.tsx`
- `src/features/track-output/__tests__/TrackOutputPage.test.tsx`
