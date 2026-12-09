# Feature `track-output` (`/salida-tracks`)

## 1. Propósito y alcance
Representar visualmente y operar de extremo a extremo el pipeline de **entrada → verificación/clasificación Analyzer → salida JSON lista para consumo externo** de tracks categorizados contra robo de cultivo.

## 2. Arquitectura y archivos clave
- `types/trackOutput.types.ts`: contratos de entrada (`classify_points`, `classify_tracks`, `detections`, `track_get`, `ws_radar`), regla de alerta Opción A y sobre normalizado de salida.
- `services/wsRadarAdapter.ts`: adaptador multi-radar (`magosRadar`, `nanoRadar`, `spotter`) que filtra `magosRadarExcluded`, normaliza `"bolla" → "boya"`, mantiene un buffer móvil por `trackId` en memoria y enmascara tokens WS.
- `services/trackOutput.service.ts`: llamadas `fetch` directas a `/api/v1/classify`, `/api/v1/detections` y `/api/v1/tracks/{site_id}/{track_id}` con cabecera `X-API-Key` (sin efectos secundarios en `analyzerHttp`), normalizador `normalizeTrackOutputs`, simulador demo (`simulateTrackOutputFlow`) y generador de código (`cURL`, `TypeScript`, `Python`).
- `hooks/useTrackOutputFlow.ts`: estado reactivo del flujo, carga de modelo activo (`/ml/models`), sugerencias de tracks reales recientes (`/review/tracks`) y resumen de llaves para roles `admin`.
- `components/PipelineDiagram.tsx`: diagrama visual interactivo de 3 pasos con selector dual (**API HTTP** vs **Radar WebSocket 24/7**) → **Plataforma Analyzer** → **Salida categorizada**.
- `components/OutputInspectorPanel.tsx`: mesa operativa unificada de 2 columnas (**Lo que entra** ↔ **Cómo se ve la salida en vivo**) con auto-preview de tracks recientes, divulgación progresiva `<details>` (regla Opción A, payload JSON manual y código) y botón **`Mostrar JSON` / `Ocultar JSON`** (`aria-expanded`).
- `components/WsServerStreamsCard.tsx`: tarjeta de gestión y telemetría en vivo para streams WebSocket 24/7 integrada al elegir el canal **Radar WebSocket 24/7** (`/api/ws-streams`).
- `pages/TrackOutputPage.tsx`: vista `/salida-tracks` con indicador compacto de streams 24/7 activos y `<ConfirmDialog>` obligatorio antes de mutar mediante `/v1/detections` o eliminar streams WS.

## 3. Pruebas
- `src/features/track-output/__tests__/trackOutputService.test.ts`
- `src/features/track-output/__tests__/wsRadarAdapter.test.ts`
- `src/features/track-output/__tests__/PipelineDiagram.test.tsx`
- `src/features/track-output/__tests__/TrackOutputPage.test.tsx`
