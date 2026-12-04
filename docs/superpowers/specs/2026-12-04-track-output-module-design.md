# Módulo de Salida y Pipeline API de Tracks Clasificados (`/salida-tracks`)

**Fecha:** 2026-12-04
**Estado:** Pendiente de aprobación
**Alcance:** `analyzer-front` — Nueva feature `src/features/track-output/`, integrada en `ConfigServer.tsx` (categoría `api y modelo`), `HomePage.tsx` y `IntegrationsPage.tsx`. Sin cambios al backend (`analyzer/backend` ya expone `/api/v1/*`, `/api/ml/*` y `/api/review/*`).

---

## 1. Propósito y Contexto

Representar visualmente y ejecutar de punta a punta cómo un track entra al sistema **Analyzer**, es verificado y categorizado automáticamente (por etiqueta validada o modelo ML RandomForest/GradientBoosting + umbral de confianza), y sale formateado en JSON listo para ser consumido por sistemas externos de monitoreo contra robo de cultivo.

## 2. Enfoque Seleccionado

- **Enfoque A (Seleccionado):** Módulo completo en Frontend (`src/features/track-output/`) conectado a los contratos reales del backend (`/api/v1/classify`, `/api/v1/detections`, `/api/v1/tracks/{site_id}/{track_id}`, `/api/ml/models`, `/api/apikeys`, `/api/review/tracks`).
- **Enfoque B (Postergado):** Persistencia de destinos webhook y colas de despacho push en `analyzer/backend` — diferido hasta validar en operación qué campos/destinos reales requieren los sistemas terceros.

## 3. Restricciones y Diseño Visual

- **Paleta original intacta:** reutilizar estrictamente tokens de `src/index.css` (`bg-background`, `bg-foreground`, `bg-contrast`, `text-contrast-100`, `text-primary`, `text-secondary`, `border-border`, `brand-100`, `brand-200`, `accent`) más semánticos existentes (`emerald`, `sky`, `amber`, `rose`, `cyan`) con variantes `dark:*` WCAG AA.
- **Primitivas compartidas:** usar `<BentoTile>`, `<WorkflowContextBar>`, `<HelpHint>`, `<ConfirmDialog>` y `<Tabs>` accesibles (`role="tablist"`/`role="tab"`/`role="tabpanel"`).
- **Seguridad, llaves API y permisos:**
  - Las llaves `X-API-Key` ingresadas o recién generadas permanecen **únicamente en estado React en memoria** (nunca en `localStorage` ni `sessionStorage`). *(Decisión de diseño: el listado `/api/apikeys` solo retorna `id`, `name`, `prefix` y `scopes`, nunca la clave secreta).*
  - Si `isAdmin` es `true`, `/salida-tracks` carga `useApiKeysList(true)` como referencia (nombres/prefijos/scopes) y permite generar una llave rápida en memoria (si `canMutate`) o ir a `/integraciones`; si no es `admin`, no llama a `/apikeys`, oculta la gestión admin, y permite pegar una `X-API-Key` manual o correr el **Modo Simulación Visual (Demo)** sin provocar 403.
  - Las llamadas reales a `/api/v1/*` usan `fetch` directo con `X-API-Key` (sin `analyzerHttp`) para aislar errores `401`/`403` localmente sin disparar `AnalyzerSessionModal`.
  - Si se ejecuta `POST /api/v1/detections` contra la API real (persiste en `rt_detalle`), se solicita confirmación previa mediante `<ConfirmDialog>`.
- **Convivencia con flujos existentes (sin regresiones):**
  - `WorkflowContextBar` conserva intactos sus 4 pasos por defecto (`DEFAULT_API_PIPELINE_STEPS`) para no alterar `/revision`, `/verificacion-categorias`, `/modelo-ml` e `/integraciones`; `/salida-tracks` usa su propia lista local de 5 pasos (`Revisión → Verificación → Modelo ML → Integraciones → Salidas API`).
  - `IntegrationsPage` conserva `<ApiClassifySandbox />` y suma enlace directo **Abrir flujo visual en Salidas API →** (`/salida-tracks`); `HomePage` enlaza `/salida-tracks` desde `QUICK_ACTIONS` (y para operadores no-admin en reemplazo del CTA hacia `/integraciones`).

## 4. Arquitectura de la Experiencia (Primeramente Visual → Luego Lógica Completa)

### 4.1 Ruta y Navegación
- **Nueva ruta:** `/salida-tracks` (`Salidas API`, categoría `api y modelo` en `NAVIGATION_DATA` dentro de `src/config/ConfigServer.tsx`).
- **Continuidad:** `WorkflowContextBar` actualizado o barra contextual conectando `Revisión → Verificación → Modelo ML → API /v1/classify → Salidas API`, además de acceso directo desde `HomePage` y `IntegrationsPage`.

### 4.2 Lienzo Visual Principal (Inspirado en diagrama Input → Analyzer → Output)
Un `<BentoTile variant="spotlight">` protagónico al inicio de `/salida-tracks` mostrando el flujo interactivo SVG + tarjetas redondeadas de 3 etapas con conectores discontinuos animados (`stroke-dasharray` animado suave respetando `prefers-reduced-motion: reduce`):

1. **Columna Izquierda — Entradas de API (`Input`):**
   - **Nodo 1 (Activo por defecto): `POST /api/v1/classify` (`points` o `tracks`)** — Clasificación bajo demanda sin persistencia.
   - **Nodo 2 (Alternable): `POST /api/v1/detections` (`points` + `classify: true`)** — Ingesta en tiempo real desde radar/sistema origen con guardado en `rt_detalle` + salida inmediata.
   - **Nodo 3 (Alternable): `GET /api/v1/tracks/{site_id}/{track_id}`** — Consulta directa de un track ya replicado en Analyzer (permite elegir un track real reciente cargado vía `/review/tracks`).
   - Cada nodo es seleccionable (`aria-pressed`) e ilumina su ruta ortogonal discontinua hacia el nodo central de Analyzer; los inactivos lucen con borde discontinuo punteado tal como el boceto de referencia.

2. **Columna Central — Núcleo Analyzer (`Verificación & Clasificación`):**
   - Tarjeta central con anillos concéntricos suaves (`rounded-2xl`), estado real del **Modelo ML activo** (`id`, `classes`, `accuracy`, `threshold`), estado del último procesamiento (`idle | running | success | error`) y animación visual paso a paso:
     1. Extracción de rasgos cinemáticos y señal (`velocidad`, `snr`, `rcs`, `tasa_giro`, `varianza_doppler`).
     2. Regla de veredicto: etiqueta humana validada (`validado`) → predicción ML sobre umbral (`confiable`) → revisión requerida (`revisar`) o `sin_modelo`.
     3. Emisión hacia los consumidores de salida.

3. **Columna Derecha — Destinos / Formatos de Output (`Output`):**
   - **Destino 1 (Activo): `Contrato Nativo Analyzer JSON v1`** — Estructura exacta devuelta por backend (`track_key`, `final_class`, `status`, `confidence` / `prediction`, `probs`, `validated`, `source`, `evidence`).
   - **Destino 2 (Alternable): `Payload Alerta / Sistema Externo (Normalizado)`** — Transformador cliente puro (`normalizeTrackOutputs`) que unifica la respuesta de cualquiera de los 3 endpoints bajo un sobre JSON único:
     ```json
     {
       "generado_en": "2026-12-04T18:00:00.000Z",
       "modo_ejecucion": "api_real | simulado",
       "fuente_endpoint": "/api/v1/classify | /api/v1/detections | /api/v1/tracks/{site_id}/{track_id}",
       "regla_alerta": { "categorias": ["persona", "embarcacion"], "solo_confiables_o_validados": true },
       "total": 1,
       "resultados": [
         {
           "evento_id": "265-208287",
           "centro_id": 265,
           "track_key": "265-208287",
           "categoria_final": "embarcacion",
           "estado_verificacion": "confiable",
           "confianza_pct": 94,
           "alerta_robo_sugerida": true,
           "evidencia_video_url": "/api/v1/evidence/ev-1/video",
           "timestamp_iso": "2026-12-04T18:00:00.000Z"
         }
       ]
     }
     ```
     - **Regla anti-robo (`alerta_robo_sugerida` — Opción A aprobada):** por defecto evalúa `(categoria_final === "persona" || categoria_final === "embarcacion") && (estado_verificacion === "validado" || estado_verificacion === "confiable")`, configurable en vivo con controles del operador en pantalla (qué categorías alertan y si incluye `revisar`).
     - **Compatibilidad entre endpoints:** en modo `points` (`POST /api/v1/classify`), donde el backend devuelve `{ track_key, class, confidence, reliable, probs }`, se deriva `categoria_final = class`, `estado_verificacion = reliable ? "confiable" : "revisar"`, `evidencia_video_url = null` y `timestamp_iso` desde la ejecución o último punto; en `POST /api/v1/detections` con `classify: false` o sin modelo activo (`results` ausente), emite `estado_verificacion = "sin_modelo"` / resumen de ingesta (`received`, `inserted`, `tracks`). El clip `evidencia_video_url` normaliza rutas relativas `/v1/...` anteponiendo el prefijo API activo del entorno para el primer clip disponible (o `null`).
   - **Modo Simulación Visual (Demo) vs. Ejecución Real:** además de **Ejecutar contra API real** (`X-API-Key` requerida), incluye un botón explícito **Simular flujo visual (demo)** que anima Entrada → Analyzer → Salida generando datos de ejemplo etiquetados claramente con `"modo_ejecucion": "simulado"` y un banner visual `"Resultado simulado (demo)"` para no confundirlo nunca con datos reales del backend.
   - Conectores discontinuos bifurcados animan la llegada desde Analyzer hacia el destino seleccionado cuando hay clasificación lista (o muestran estado latente punteado mientras está en espera).

### 4.3 Panel Técnico Bento Inferior (`7 + 5` o Tabs interactivos)
Debajo del diagrama visual interactivo, un bloque operativo completo con **4 pestañas accesibles (`role="tablist"` / `role="tab"` / `role="tabpanel"`)**:

1. **Entrada y Ejecución en Vivo (Input + API Key):**
   - Selector de modo de entrada sincronizado con los nodos del diagrama (`points`, `tracks`, `track_id` GET o `detections`).
   - Selector rápido de un track real reciente del sistema (via `reviewService.queryTracks` para autocompletar `265-208287` reales sin escribir a mano) o presets JSON basados en columnas reales de `rt_detalle` (`codigo_centro`, `track_id`, `fechaDate`, `clasificacion`, `latitud`, `longitud`, `velocidad`, `snr`, `heading`, `rcs`, `zona`, `modulo`).
   - Campo en memoria para `X-API-Key` + indicador de permiso requerido (`read` o `ingest`) y enlace rápido a `/integraciones` para crear llave.
   - Botón **Ejecutar flujo** (con validación JSON estricta antes de llamar a backend y `ConfirmDialog` si el nodo elegido es `POST /api/v1/detections`).
2. **Trazabilidad de Verificación (Pipeline interno):**
   - Desglose visual por cada track devuelto: `clase_fuente` (lo que decía el radar) vs `final_class` (lo que determinó Analyzer), barra comparativa de probabilidades (`probs` por clase `embarcacion`, `persona`, `boya`), `margin`, `reliable`, motivo de estado (`validado` / `confiable` / `revisar` / `sin_modelo`) y acceso directo a inspeccionarlo en `/revision?track=...`.
3. **Output Formateado (JSON Listo para Consumir):**
   - Vista lado a lado o alternable entre **JSON Nativo `/api/v1`** y **JSON Adaptado Anti-Robo (Normalizado)** + botones **Copiar JSON** y **Descargar `.json`**.
4. **Contrato y Snippets de Integración (`cURL`, `TypeScript / fetch`, `Python`):**
   - Documentación interactiva generada dinámicamente con el endpoint, headers (`X-API-Key`), payload actual y esquema esperado de respuesta HTTP `200`, `400`, `401`, `403` y `409`.

## 5. Estructura de Archivos de la Feature (`src/features/track-output/`)

- `types/trackOutput.types.ts`: tipos de nodos de entrada/salida, estado del pipeline, formato normalizado anti-robo y respuestas de `/v1/classify`, `/v1/detections` y `/v1/tracks/{site}/{id}`.
- `services/trackOutput.service.ts`: funciones cliente `fetch` puras para `/v1/classify`, `/v1/detections` y `/v1/tracks/{site_id}/{track_id}` (usando `VITE_API_BASE_URL || "/api"`), más transformadores puros (`normalizeTrackOutputs`, `buildIntegrationSnippets`) fácilmente testeables.
- `hooks/useTrackOutputFlow.ts`: hook coordinador con TanStack Query (`mlModelService.listModels`, `reviewService.queryTracks` opcional de solo lectura para autocompletar tracks reales) y mutación controlada del flujo.
- `components/PipelineDiagram.tsx`: representación visual SVG + tarjetas Bento interactivas estilo nodos/conectores animados (Entrada → Analyzer → Salidas).
- `components/OutputInspectorPanel.tsx`: panel con las 4 pestañas operativas (Input/API Key, Trazabilidad ML, JSON Output Formateado, Código de Integración).
- `pages/TrackOutputPage.tsx`: página `/salida-tracks` combinando `WorkflowContextBar`, `<HelpHint>`, `<PipelineDiagram>`, `<OutputInspectorPanel>` y `<ConfirmDialog>`.
- `index.ts`, `README.md`, y suite de pruebas unitarias/integración (`trackOutputService.test.ts`, `TrackOutputPage.test.tsx`).

## 6. Criterios de Verificación

- Al abrir `/salida-tracks`, lo primero visible es el diagrama interactivo **Entrada → Analyzer → Output** funcionando visualmente al hacer clic entre nodos y al ejecutar el flujo.
- Soporta los 3 endpoints reales (`POST /api/v1/classify`, `POST /api/v1/detections` con `ConfirmDialog`, `GET /api/v1/tracks/{site_id}/{track_id}`), valida JSON inválido en cliente antes de enviar, aísla errores `401`/`403`/`409` sin disparar re-login interno, y nunca escribe `X-API-Key` en `localStorage`.
- Pruebas completas pasando en `vitest run`, `eslint` limpio, `tsc --noEmit` limpio en todos los archivos nuevos/modificados y `vite build` sin errores.
