# Rediseño UX: Flujo Guiado y Vista "Salida En Vivo" en `/salida-tracks`

**Fecha:** 2026-12-09  
**Rama Frontend:** `fase-03` (`/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front`)  
**Feature:** `src/features/track-output/` (ruta `/salida-tracks`)

---

## 1. Intención y Diagnóstico Actual

Actualmente [TrackOutputPage.tsx](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/pages/TrackOutputPage.tsx) apila tres bloques grandes que se perciben desconectados:
1. Un diagrama visual (`PipelineDiagram.tsx`) con 5 nodos técnicos de endpoints que compite en atención con el panel inferior.
2. Un inspector denso de 4 pestañas (`OutputInspectorPanel.tsx`) donde la trazabilidad (`Verificación Analyzer`) y el `Output JSON` están ocultos detrás de pestañas distintas y la pantalla arranca vacía sin mostrar un ejemplo comprensible en vivo.
3. Una tercera tarjeta al final (`WsServerStreamsCard.tsx`) para streams WebSocket 24/7 que parece separada del diagrama principal.

**Objetivo:** Lograr que cualquier operador técnico comprenda en 2 segundos **cómo entran los tracks (API HTTP o WebSocket multi-radar 24/7) → cómo los categoriza Analyzer → cómo se ve la salida en vivo para sistemas externos**, reduciendo ruido visual mediante divulgación progresiva y añadiendo un botón directo **«Mostrar JSON / Ocultar JSON»** sobre la propia salida en vivo.

---

## 2. Enfoques Considerados

- **Enfoque 1 — Flujo Unificado Guiado (3 pasos + Mesa Entrada/Salida En Vivo + Toggle JSON) [Elegido]:**
  - Simplifica la entrada superior en **2 canales claros** (**API HTTP `/api/v1`** y **Radar en Vivo 24/7 `wsRadar`**) manteniendo acceso a sus sub-modos (`Puntos JSON`, `Lista Track ID`, `Ingesta en vivo`, `Consultar track`, `Stream WS`), con foco visual sobre un flujo continuo de 3 pasos.
  - Sustituye el apilamiento desconectado inferior por una **mesa de trabajo Bento en 2 columnas (`Lo que entra` ↔ `Cómo se ve la salida en vivo`)**:
    - **Columna Izquierda (`Lo que entra`):** controles esenciales arriba (track real reciente o payload de entrada + botones **«Simular (demo)»** y **«Enviar a API real»**) y configuraciones secundarias (`X-API-Key`, payload JSON crudo, regla anti-robo Opción A, snippets de código `cURL/TS/Python` y streams 24/7 del servidor) organizadas bajo divulgación progresiva (`<details>` / sección acordeón clara) para no saturar la vista principal.
    - **Columna Derecha (`Cómo se ve la salida en vivo` — siempre visible):** tarjetas visuales tipo monitoreo en vivo (track, centro, `Radar → Categoría final`, chip **Alerta de robo**, barra de confianza `%`, estado `validado/confiable`, modelo usado, enlace a `/revision`) pre-cargadas automáticamente con los tracks reales más recientes del centro cuando existe sesión (`reviewService.queryTracks` etiquetado como **`En vivo · Recientes del centro`**) — o con una muestra demo marcada si aún no hay sesión/datos — actualizándose inmediatamente tras cada simulación o ejecución real.
    - **Toggle JSON directo:** botón explícito **`Mostrar JSON` / `Ocultar JSON`** (`aria-expanded`) junto a la cabecera de «Salida en vivo» que despliega o colapsa el bloque JSON exacto (`Payload Alerta Anti-Robo` o `Contrato Nativo /api/v1`) con acciones `Copiar JSON` y `Descargar .json`.
- **Enfoque 2 — Ajuste mínimo sobre las 3 tarjetas actuales [Descartado]:** solo agregaría un botón para ocultar/mostrar JSON sin resolver la desconexión entre el diagrama, las 4 pestañas y los streams WebSocket 24/7.

---

## 3. Arquitectura de Componentes y Estado

### 3.1 Preservación de lógica y contratos
- No se modifica el backend ni los contratos de [trackOutput.service.ts](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/services/trackOutput.service.ts) ni [wsRadarAdapter.ts](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/src/features/track-output/services/wsRadarAdapter.ts).
- Se conservan intactas las protecciones de seguridad y accesibilidad:
  - `X-API-Key` y URLs WS `?token=...` solo en memoria React (nunca `localStorage`).
  - `fetch` directo aislado en `/api/v1/*`.
  - `<ConfirmDialog>` obligatorio antes de ingestar en `POST /api/v1/detections` o eliminar streams servidor.
  - Guardias RBAC (`isAdmin`, `canMutate`) y preservación de aviso `"Resultado simulado (demo)"` si una prueba real posterior falla.

### 3.2 Auto-preview real en «Salida en vivo» (`useTrackOutputFlow`)
- Si el usuario aún no ejecutó manualmente una simulación ni una llamada real (`rawResult === null`) y `sampleTracks` devuelve filas reales desde `reviewService.queryTracks`:
  - Se deriva en memoria una vista previa normalizada mediante `normalizeTrackOutputs` marcada explícitamente como **`feed_fuente: "recientes_servidor"`** (sin sobrescribir `rawResult` hasta que el operador ejecute una prueba).
  - Mapear campos reales verificados de `ReviewTrackRow`: `track_key`, `clase_fuente`, `pred` → `prediction.class`, `conf` → `prediction.confidence`, `reliable` → `prediction.reliable`, `label` → `validated` + `status` (`validado` / `confiable` / `revisar`).
  - Al pulsar «Simular (demo)» o «Ejecutar en API real», la columna derecha pasa automáticamente a mostrar el resultado de esa ejecución con su origen (`simulado` o `api_real`). Si no hay sesión ni tracks recientes, muestra una vista vacía amigable con CTA directo de 1 clic (`Ver ejemplo simulado`).

### 3.3 Flujo Visual, Accesibilidad y Divulgación Progresiva (Modern Web Guidance)
- **`PipelineDiagram.tsx` (compacto y conectado):**
  - Arriba del diagrama o integrado en la columna 1: selector dual de canal (**1. API HTTP (`/api/v1`)** vs **2. Radar WebSocket 24/7**), mostrando los sub-modos relevantes del canal activo y reflejando en la columna 3 el estado real/live de la salida.
  - Cada columna del diagrama (`1. Entrada`, `2. Analyzer`, `3. Salida`) actúa como acceso directo que enfoca o despliega la sección correspondiente abajo.
- **`OutputWorkspacePanel.tsx` / `OutputInspectorPanel.tsx` (Mesa Entrada ↔ Salida En Vivo):**
  - Layout responsive `grid-cols-1 xl:grid-cols-12` (`xl:col-span-5` Entrada + `xl:col-span-7` Salida en vivo).
  - En la columna derecha, cada track categorizado se presenta como una tarjeta visual clara estilo En Vivo (`track_key`, `Radar: X → Categoría Analyzer: Y`, `% confianza`, badge alerta anti-robo, evidencia/link `/revision`), con región `aria-live="polite"` sutil para el contador de tracks emitidos.
  - Botón **`Mostrar JSON` / `Ocultar JSON`** con `aria-expanded={showJson}`: por defecto oculto (`false`) para priorizar la lectura visual humana; al activarlo revela debajo la vista previa JSON con selector de formato (`Payload Alerta Anti-Robo` vs `Contrato Nativo JSON v1`), Copiar y Descargar.
  - Configuraciones avanzadas en bloques `<details>` nativos (accesibles por teclado, sin colocar encabezados `<h*>` dentro de `<summary>`):
    - *Credencial `X-API-Key` y regla anti-robo Opción A*
    - *Payload JSON / Buffer WebSocket manual*
    - *Código de integración (`cURL`, `TypeScript`, `Python`)*
- **`WsServerStreamsCard.tsx` integrado en el canal WebSocket 24/7:**
  - En la vista unificada, un indicador compacto arriba muestra cuántos streams 24/7 están conectados en el servidor; al seleccionar el canal **Radar WebSocket 24/7** (o hacer clic en gestionar streams), se despliega directamente la gestión y telemetría de `WsServerStreamsCard` dentro del flujo principal en vez de quedar aislado al pie de la página.

---

## 4. Verificación Esperada
- Pruebas en Vitest verificando: auto-preview de tracks reales recientes en «Salida en vivo», conmutación del botón **`Mostrar JSON` / `Ocultar JSON`** (`aria-expanded`), conmutación entre canal **API HTTP** y **WebSocket 24/7** integrando `WsServerStreamsCard`, `<ConfirmDialog>` para `detections`, preservación demo tras fallo real, zero `localStorage` y contraste light/dark.
- `eslint`, `tsc --noEmit` limpio en `track-output/`, y `vite build` verde.
