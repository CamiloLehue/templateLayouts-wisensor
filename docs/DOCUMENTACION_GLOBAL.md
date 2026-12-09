# Documentación Global de Arquitectura — `analyzer-front`

> Documento vivo del frontend **Wisensor Analyzer** en React + TypeScript (`/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front`). Se actualiza al cerrar cada fase de [PLAN_MIGRACION_FRONTEND.md](/Users/roco/Desktop/SystemsAST/analyzer/PLAN_MIGRACION_FRONTEND.md).

**Última fase completada (Cierre Total):** Fase 7 — Fuentes, Workspace SQL, GeoAnalysis 3D, Relaciones, Reportería Asíncrona y Perfil/Biometría/PWA (`src/features/sources/`, `src/features/workspace/`, `src/features/reports/`, `src/features/profile/`, `public/` y rutas `/repositorio`, `/workspace`, `/analisis-zonas`, `/relaciones`, `/informes`, `/template/perfil`, `/template/configuracion`).

---

## 1. Alcance y Límites del Sistema

- **Migración 100% Frontend:** Toda la lógica de negocio, ML, DuckDB, NVR, YOLO, alertas y reportes permanece en `/Users/roco/Desktop/SystemsAST/analyzer/backend/` (puerto `8090`). Este repositorio consume `/api/*` vía proxy Vite en desarrollo (`VITE_API_PROXY_TARGET="http://127.0.0.1:8090"`).
- **Backend de Auth del Template (solo lectura):** `/Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-back/` (puerto `8000`) ya implementa BetterAuth (`/api/auth/sign-in/email`, `/get-session`, `/sign-out`, `/sign-up/email`) y perfiles/compañías para `libs/better-auth`. Mientras ambos backends convivan antes de unificarse, `src/features/auth/` coordina ambas sesiones sin modificar `Lock`.
- **Prototipo origen (solo lectura):** `/Users/roco/Desktop/SystemsAST/analyzer/frontend/`.
- **Zonas protegidas por `.templatelock` (`Lock`):**
  - `libs/`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`
  - `src/layouts/` (`Template.tsx`, `header/`, `sidebar/`, `modeColor/`)
  - `src/context/ThemeContext.tsx`
  - `src/apis/apiClient.ts` *(y toda `src/apis/` se mantiene inmutable)*
  - `src/main.tsx`, `src/index.css`
- **Zonas configurables (`Configurar`):** `.env`, `.env.example`, `src/config/ConfigServer.tsx`, `package.json` (solo agregar dependencias, nunca alterar scripts base).
- **Zonas editables (`Editable`):** `src/features/*`, `src/components/*`, `src/services/*`, `src/utils/*`, `src/hooks/*`, `src/assets/*`, `public/*`, `docs/*`.

---

## 2. Arquitectura y Convenciones de Código

### 2.1 Estructura estándar por Feature
Cada módulo de dominio vive en `src/features/<feature>/`:

```text
src/features/<feature>/
├── types/        # Contratos TypeScript de requests, responses y modelos UI
├── services/     # Llamadas tipadas a /api/* usando analyzerHttp
├── hooks/        # Hooks TanStack Query, polling cancelable y estado derivado
├── components/   # Componentes propios del dominio
├── pages/        # Páginas conectadas a ConfigServer.tsx
├── __tests__/    # Pruebas unitarias y de componentes (Vitest + RTL)
└── README.md     # Documentación específica del feature
```

### 2.2 Reglas TypeScript (`tsconfig.app.json`) y Calidad
- `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.
- `verbatimModuleSyntax: true`: usar siempre `import type { ... }` para tipos.
- `erasableSyntaxOnly: true`: prohibido usar `enum` o parameter properties en constructores; usar objetos `as const` / uniones de strings y asignación explícita de campos en clases.
- Testing con Vitest (`vitest.config.ts` separado porque `vite.config.ts` es `Lock`): ejecutar con `bunx vitest run`.

---

## 3. Estado y Auditoría de Features

| Feature | Estado | Decisión / Rol |
|---|---|---|
| `centers/` | **Eliminada** (Fase 0) | Reemplazada por `sites/` en Fase 2 (`/api/sites*`). |
| `360/` | **Eliminada** (Fase 0) | Carpeta vacía con nombre numérico. Será reemplazada por `site-intel/` en Fase 5 (ruta `/360`). |
| `auth/` | **Completa** (Fase 1) | Sesión dual (`libs/better-auth` en `:8000` + FastAPI `/api/auth/*` en `:8090`), `useAuthSession`, `usePermissions`, `AnalyzerSessionModal` y [README.md](src/features/auth/README.md). |
| `zones/` | **Completa** (Fase 2) | CRUD de zonas GeoJSON, conversión geodésica 3D de círculos/corredores, dibujo por clics sobre `BaseMap` 3D, import/export y [README.md](src/features/zones/README.md). |
| `sites/` | **Completa** (Fase 2) | Catálogo y editor de centros/radares, capas por categoría/zona en Mapbox 3D, estimación de radar, canales NVR, proveniencia y [README.md](src/features/sites/README.md). |
| `dashboard/` | **Eliminada** (Fase 5) | Reemplazada definitivamente en `/` por `home/` (`HomePage`). |
| `home/` | **Completa** (Fase 5) | Inicio operativo `/` (`HomePage`, `HomeActivityChart`, `DataCoverageCard`, caché `wa.home.cache`, acciones admin `/repo/coverage*`) y [README.md](src/features/home/README.md). |
| `panorama/` | **Completa** (Fase 5) | Análisis consolidado `/panorama` (`PanoramaPage`, `ScopeSummary`, `AvailabilityStrip`, `BehaviorSummaryPanel`, `ActivityHeatGrid`, `TrendCharts`, `TagCloudCard`) y [README.md](src/features/panorama/README.md). |
| `site-intel/` | **Completa** (Fase 5) | Centro 360 `/360` (`SiteIntelPage`, carga progresiva `lite=1 -> full`, `SiteGrid`, `SitePulseTiles`, `Site360Map3D` con `LiveSitePanel` embebible, `SiteAdvancedPanel`, `SiteScatterPanel`, `SensorComparisonPanel`, `PdfBatchModal`) y [README.md](src/features/site-intel/README.md). |
| `live/` | **Completa** (Fase 4) | Centro en tiempo real `/live` (`LivePage`, `LiveSitePanel`, `LiveTracksLayer3D` con `source.setData()`, `AlertsTab`, `AlertRuleModal`), alertas Web Audio y [README.md](src/features/live/README.md). |
| `tracks/` | **Completa** (Fase 3) | Exploración, trayectorias Mapbox 3D (`TracksMap3D`), construcción de tracks desde dataset, similitud, clustering DBSCAN y [README.md](src/features/tracks/README.md). |
| `classification/` | **Completa** (Fase 3) | Verificación de pares (`ClassCheckPage`), card embebible (`TrackClassCheck`, `ClassVerdict`, `TrackSignals`), modelo ML y confiabilidad (`ModelPage`, `ModelDetailPanel`) y [README.md](src/features/classification/README.md). |
| `review/` | **Completa** (Fase 3 + Fase 6) | Bandeja de revisión y etiquetado (`ReviewPage`, `ReviewMap3D`, `LabelBar`, `TrackDetail`) con `<TrackClassCheck />`, slots conectados `<EvidencePanel />` y `<AddToCaseModal />`, atajos `1–9`/`↑↓`/`Esc` y [README.md](src/features/review/README.md). |
| `video-analytics/` | **Completa** (Fase 6) | Módulo `/videoanalitica` (`VisionPage`, `VideoAnalysisPanel`, `DetectionPlayer` con overlay `<canvas>`, `EvidencePanel` NVR/YOLO) y [README.md](src/features/video-analytics/README.md). |
| `cases/` | **Completa** (Fase 6) | Expedientes `/casos` (`CasesPage`, buscador `/search`, subida multimedia/carpetas SHA-256, `CaseItemViewer` con `VideoAnalysisPanel`, timeline 5 carriles, custodia verificable, PDF forense y `AddToCaseModal`) y [README.md](src/features/cases/README.md). |
| `integrations/` | **Completa** (Fase 6) | Administración `/integraciones` restringida a `admin`: NVRs Dahua (`/nvrs*`, test y snapshots) + llaves API `/v1` (`/apikeys*`) y [README.md](src/features/integrations/README.md). |
| `sources/` | **Completa** (Fase 7) | Centro `/repositorio` (`SourcesPage`): réplica en vivo `/repo` + `/zonesync` + `DataCoverageCard`, conexiones SQL/MongoDB, explorador, jobs (`/jobs*`) e indicador `<RepoStatusPill />` ([README.md](src/features/sources/README.md)). |
| `workspace/` | **Completa** (Fase 7) | Analítica DuckDB local: `/workspace` (`WorkspacePage`), `/analisis-zonas` (`GeoAnalysisPage` con Mapbox 3D `HeatmapLayer` + celdas extruidas), `/relaciones` (`RelationsPage`) y `<ZonesFromDatasetModal />` conectado en `ZonesPage` ([README.md](src/features/workspace/README.md)). |
| `reports/` | **Completa** (Fase 7) | Reportería `/informes` (`ReportsPage`, `OperationalReportForm`, `GlobalReportForm`, `BatchReportForm`, `DatasetReportForm`), descargas `Blob` y bandeja flotante `<ReportJobsTray />` ([README.md](src/features/reports/README.md)). |
| `profile/` | **Completa** (Fase 7) | Perfil, biometría facial/voz (`@vladmandic/face-api` + MFCC), dispositivos vinculados, usuarios/umbrales admin (`/template/perfil`, `/template/configuracion` integrando `UserProfilePanel`), y PWA `public/` ([README.md](src/features/profile/README.md)). |

---

## 4. Inventario de Módulos Transversales (Fase 0)

### 4.1 Configuración y Ruteo (`src/config/ConfigServer.tsx`)
- `NAVIGATION_DATA` define las 12 rutas del Sidebar **100% activas** (`state: true`, sin módulos pendientes): `/` (`HomePage`), `/sitios` (`SitesPage`), `/repositorio` (`SourcesPage`), `/verificacion-categorias` (`ClassCheckPage`), `/modelo-ml` (`ModelPage`), `/workspace` (`WorkspacePage`), `/zonas` (`ZonesPage`), `/analisis-zonas` (`GeoAnalysisPage`), `/tracks` (`TracksPage`), `/relaciones` (`RelationsPage`), `/informes` (`ReportsPage`) y `/integraciones` (`IntegrationsPage`).
- `NAVIGATION_DATA_HEADER` define el Header completo activo (`/live`, `/panorama`, `/360`, `/casos` con `CasesPage`, `/revision` con `ReviewPage`, `/videoanalitica` con `VisionPage`).
- `TEMPLATE_ROUTES` en Header/UserMenu conecta `/template/perfil` y `/template/configuracion` a `ProfilePage` (con `<UserProfilePanel />` integrado).
- `configServer()` filtra `NAVIGATION_APP` y `NAVIGATION_APP_HEADER` por `item.state`, ya que `Sidebar.tsx` y `Header.tsx` (`Lock`) renderizan todos los ítems recibidos.

### 4.2 Utilidades de Formato (`src/utils/format.ts`)
- `fmtNum(n, d = 0)`: formato numérico `es-CL` (`"—"` ante `null`/`undefined`/`NaN`).
- `fmtDur(s)`: duración compacta (`s`, `m s`, `h m`, `d h`).
- `fmtEpoch(t)` / `fmtDate(t)`: timestamps Unix en segundos a `es-CL`.
- `fmtDist(m)`: metros (`< 1000 m`) o kilómetros (`>= 1000` → `km`).
- `PALETTE` (12 colores hex) y `colorFor(key)`: color determinista por clave de track/zona.

### 4.3 Adaptador HTTP (`src/services/analyzerHttp.ts`)
Resuelve las necesidades que `Lock - src/apis/apiClient.ts` no cubre sin modificar archivos protegidos:
- Base URL `VITE_API_BASE_URL || "/api"`, `credentials: "include"` e inyección de `Bearer` desde `localStorage.getItem("auth_token")`.
- Métodos: `get`, `poll` (`silent: true` por defecto para no disparar indicadores de carga), `post`, `put`, `patch`, `del`, `upload` (`FormData` sin forzar `Content-Type`), `downloadBlob` (extrae `filename` de `Content-Disposition`), y `buildQuery`.
- Soporte de `AbortSignal` para cancelar peticiones al cambiar rápido de sitio o track.
- `AnalyzerHttpError`: preserva `status`, `data` y `metrics` devueltos por el backend.
- `onUnauthorized(cb)`: notifica HTTP `401` solo cuando el path normalizado no comienza por `/auth/`.
- `subscribeHttpActivity(cb)` / `getHttpActivityCount()`: contador seguro (`Math.max(0, count - 1)`) de peticiones activas no silenciosas.
- `getErrorMessage(err, fallback)`: extractor unificado de mensajes legibles desde `AnalyzerHttpError`, `Error` o strings.

### 4.4 Cartografía Mapbox 3D (`src/components/baseMap/`)
Construida íntegramente sobre `react-map-gl` (`7.1.7`) + `mapbox-gl`:
- `BaseMap.tsx`: soporta 29 estilos Mapbox (tipados en `MapLayer` dentro de `types/map.types.ts`), inclinación 3D (`pitch: 65`, `maxPitch: 85`), prop `enable3DTerrain?: boolean` (default `false`) y `ResizeObserver` para ejecutar `mapRef.current?.resize()` al colapsar/expandir el sidebar.
- `libs/geoJsonBuilders.ts`: funciones puras (`buildZonesFeatureCollection`, `buildTracksFeatureCollection`, `buildTrackHeadsFeatureCollection`, `buildHeatmapFeatureCollection`) con validación `Number.isFinite` y orden `[lon, lat]`.
- `components/Terrain3DLayer.tsx`: registra fuente DEM `mapbox://mapbox.mapbox-dem-v1`, aplica `setTerrain` con exageración configurable y capa atmosférica `sky`, re-aplicando ante `style.load`.
- `components/GeoJsonExtrusionLayer.tsx`: polígonos 3D (`fill-extrusion`) o 2D (`fill`) con contorno `line` y `key` por modo para permitir cambio dinámico 2D ↔ 3D.
- `components/TrackPath3DLayer.tsx`: trayectorias `LineString` y cabezas de track `Point` con colores deterministas y handlers `onSelectTrack`/`onTrackClick`.
- `components/HeatmapLayer.tsx`: capa GPU `heatmap` con rampa térmica/oceánica y peso por punto.

### 4.5 UI y Widgets (`src/components/ui/`, `src/components/widgets/`)
- `Modal` (`src/components/ui/Modal.tsx`): portal en `document.body`, accesible (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`), cierre con `Escape` y backdrop configurable.
- `ScatterChartWidget` (`src/components/widgets/charts/ScatterChartWidget.tsx`): scatter/bubble basado en `Recharts` dentro de `WidgetContainer`, con soporte `zKey`, `colorKey` y callback `onPointClick`.

### 4.6 Autenticación Dual y Roles (`src/features/auth/`, Fase 1)
- `authService` (`src/features/auth/services/auth.service.ts`): consume `/auth/me`, `/auth/login`, `/auth/logout` vía `analyzerHttp`, más `resolvePermissions(betterUser, analyzerUser)` combinando roles de `analyzer-back` (`superadmin`/`admin`/`cliente`, `type_client`, `is_superuser`) y `analyzer/backend` (`admin`/`operador`/`lector`), priorizando `"lector"` como salvaguarda de solo lectura.
- `analyzerSessionStore` (`src/features/auth/hooks/analyzerSessionStore.ts`): store externo vía `useSyncExternalStore` con una única suscripción ref-counted a `onUnauthorized()` para sincronizar `analyzerSessionRequired` entre múltiples consumidores sin provocar re-renders en `usePermissions()`.
- `useAuthSession` / `usePermissions`: coordinan `useBetterSession`/`useBetterAuth` (`Lock`) con la sesión opcional `nx_session` de `:8090` (`checkAnalyzerSession` opt-in, `retry: false`) y cierre de sesión combinado.
- `AnalyzerSessionModal` (`src/features/auth/components/AnalyzerSessionModal.tsx`): puente modal accesible que aparece cuando el backend analizador responde `401` (`onUnauthorized`), limpia estado al reabrir y bloquea cierre mientras el envío está en curso.
- Detalles de auditoría de `analyzer-back/app/routes/Auth.py` documentados en `src/features/auth/README.md`.

### 4.7 Zonas Geográficas 3D (`src/features/zones/`, Fase 2)
- `zoneGeometry.ts` (`src/features/zones/libs/zoneGeometry.ts`): convierte círculos (`Point` + `radius_m`) y corredores (`LineString`/`MultiLineString` + `buffer_m`) a polígonos geodésicos (`circleToPolygon`, `corridorToPolygon`, `zoneToExtrusionInput`), calcula `computeZonesBounds`, filtra con `zoneMatches` y normaliza colores de baja luminancia (`visibleZoneColor`).
- `zonesService` / `useZones.ts`: CRUD completo contra `/zones*` (`list`, `create`, `update`, `remove`, `bulkDelete`, `importFile`, `importJson`, `exportGeoJson`) con invalidación esperada (`return queryClient.invalidateQueries(...)`) antes de reajustar bounds.
- `ZoneMap3D` + `ZonesPage`: visualización 2D/3D extruida sobre `BaseMap`, dibujo interactivo por clics (`polygon`, `circle`, `corridor`), previsualización de borrador, importación GeoJSON/JSON pegado, exportación y control de escritura por `usePermissions().canMutate`. *(La creación desde dataset DuckDB se conectará en Fase 7).*

### 4.8 Sitios, Capas y Proveniencia (`src/features/sites/`, Fase 2)
- `sitesService` / `useSites.ts`: consumo tipado de `/sites`, `/sites/{id}`, `/sites/{id}/estimate-radar`, `/sites/{id}/provenance` y selector opcional `/nvrs` (fallback `[]`), ordenado por `tracks_24h` descendente.
- `SiteMap3D`: reutiliza `zoneToExtrusionInput` y `computeZonesBounds` para mostrar zonas activas (`MODULO` `#ef4444`, otras `#3b82f6`, `120 m`) vs excluidas (`#64748b`, `40 m`) con toggle por clic y capa de pines radar (`#fbbf24`).
- `SiteEditor`, `SiteInlineName`, `SiteProvenanceModal`, `SitesPage`: edición de nombre visible/empresa/NVR/canales (con `_rowKey` estable para preservar foco)/notas, estimación de radar, trazabilidad Fuente → Réplica DuckDB → Vista y enlace directo hacia `/360?site={id}`.

### 4.9 Tracks, Similitud y Clusters 3D (`src/features/tracks/`, Fase 3)
- `tracksService` / `useTracks.ts`: consume `/workspace/datasets` (con fallback `[]`), `/tracks/build`, `/tracks/list`, `/tracks/geometry`, `/tracks/similar` (`cosine`/`euclidean`) y `/tracks/clusters` (DBSCAN), con `AbortSignal` para cancelar geometrías superpuestas y guards en overlays concurrentes.
- `TracksMap3D` + `TracksPage`: tabla `DataTableWidget` con `onRowClick`/`selectedKey`, reconstrucción manual de tracks desde dataset sin esperar a Fase 7, y renderizado en `BaseMap` 3D mediante `TrackPath3DLayer` + `GeoJsonExtrusionLayer` diferenciando track primario y comparaciones/similares.

### 4.10 Clasificación, Verificación de Pares y Modelos ML (`src/features/classification/`, Fase 3)
- `classCheckService` / `mlModelService`: consumen `/classcheck/models`, `/classcheck/overview`, `/classcheck/track/{key}` (caché TTL `110 s`, máx. `200` entradas FIFO, aislamiento por `withAbortSignal` sin envenenar la entrada compartida), `/labels`, `/ml/models*`, `/ml/train`, `/ml/predict` y `/ml/reliability`.
- `ClassCheckPage` + `ModelPage`: selector de pares y ventanas (`placeholderData: keepPreviousData`), KPIs con `ClassificationKpiCard`, histogramas/curvas Recharts, barras de poder discriminante, matriz de consistencia, listas de sospechosos con navegación a `/revision?track=...`, curva umbral SVG, entrenamiento/activación/eliminación protegida por `usePermissions().canMutate` e invalidación esperada en mutaciones.
- `TrackClassCheck` (`PairPicker`, `ClassVerdict`, `TrackSignals`): tarjeta autónoma reutilizable con estado en `localStorage("wa.cc.trackpair")` lista para incrustarse en `ReviewPage` y futuros inspectores.

### 4.11 Revisión y Etiquetado de Tracks (`src/features/review/`, Fase 3)
- `reviewService` / `useReview.ts`: consume `/taxonomy`, `/review/tracks`, `/review/tracks/{key}`, `/review/tracks/{key}/similar`, `/labels` (individual y lote) y `DELETE /labels/{key}`, invalidando en `Promise.all` las queries de revisión, detalle y `LABELS_SUMMARY_QUERY_KEY`.
- `ReviewMap3D`, `LabelBar`, `TrackDetail`, `ReviewPage`: mapa 3D con perfil de velocidad y zonas del sitio (`SiteProvenanceModal`, `zoneToExtrusionInput`), perfil cinemático SVG con reproducción temporal, `<TrackClassCheck />`, etiquetado rápido por botones o atajos (`1–9`, `↑/↓`, `Esc`), búsqueda debounced (`250 ms`), lote multi-selección protegido por `canMutate`, sincronización `?track=` en URL y slots desacoplados (`renderEvidenceSlot`, `onOpenAddToCase`) preparados para Fase 6.

### 4.12 Operación en Tiempo Real y Alertas (`src/features/live/`, Fase 4)
- `liveService` / `useLive.ts`: consume `/live/overview`, `/live/site/{id}`, `/live/zones`, `/live/tracks` y `/alerts/events` vía `analyzerHttp.poll` con `refetchInterval` + `AbortSignal`, además de `/alerts/meta`, `/alerts/rules*`, `/alerts/test`, `/alerts/events/*/ack*` con `canMutate` y `Promise` en invalidaciones.
- `LiveTracksLayer3D` (`libs/liveHelpers.ts`): actualiza imperativamente un `GeoJSONSource` de Mapbox vía `setData()` en `requestAnimationFrame` (~110 ms) con interpolación `[lon, lat]`, `bearing` rotado en mapa y resaltado de alertas activas.
- `LivePage`, `LiveSitePanel`, `LiveActivityChart`, `AlertsTab`, `AlertCard`, `AlertRuleModal`: monitoreo nacional/por sitio con `HeatmapLayer`, `GeoJsonExtrusionLayer`, Recharts `ComposedChart`, notificaciones toast + tono Web Audio (`beepAlert`) y saltos hacia `/revision?track=...` y `/360?site=...`.

### 4.13 Inicio Operativo y Cobertura (`src/features/home/`, Fase 5)
- `homeService` / `useHome.ts`: consume `/home` (`poll` 15 s con caché `wa.home.cache` TTL `6 h`) y `/repo/coverage*` (`audit`, `complete`, `cancel` protegidos exclusivamente por `isAdmin` e invalidación esperada).
- `HomePage`, `HomeActivityChart`, `DataCoverageCard`: reemplaza `dashboard/` en `/` con 6 KPIs interactivos, histograma horario apilado Recharts, sitios principales (`/360?site=`), alertas de hoy (`/live?tab=alertas`) y `<AnalyzerSessionBridge />`.

### 4.14 Panorama Consolidado, Alcance y Comportamiento (`src/features/panorama/`, Fase 5)
- `panoramaService` / `usePanorama.ts`: consume `/insights` (`days`, `site_id?`) con `keepPreviousData` y refresco de 60 s.
- Exporta bloques transversales reutilizados por Centro 360: `ScopeSummary`, `AvailabilityStrip`, `BehaviorSummaryPanel`, `ActivityHeatGrid` (`7×24` local) y `DeltaChip`, junto con `TrendCharts` (Recharts `AreaChart`), `DataTableWidget` de centros/anomalías y `TagCloudCard`.

### 4.15 Centro 360 (`src/features/site-intel/`, Fase 5)
- `siteIntelService` / `useSite360.ts`: consume `/site360`, `/site360/{id}` (con carga progresiva `lite=1 -> full`), `/site360/compare/sensors` (`ids`, `period`, `since?`, `until?`), `/reports/site`, `/reports/operational` y `/reports/{id}/download/pdf`.
- `SiteIntelPage`, `SiteGrid`, `SitePulseTiles`, `Site360Map3D` (alterna Mapbox 3D + hotspots DBSCAN contra `<LiveSitePanel compact />` en modo `vivo`), `SiteAdvancedPanel` (`RadarChart` 16 sectores + cinemática), `SiteScatterPanel` (clics en dispersión hacia `/revision?track=...`), `SensorComparisonPanel` y `PdfBatchModal`.

### 4.16 Videoanalítica YOLO y Evidencia NVR (`src/features/video-analytics/`, Fase 6)
- `visionService` / `useVision.ts`: consume `/vision`, `/vision/analyses`, `/vision/analyze`, `/vision/analyses/{id}/detections`, `/evidence`, `/evidence/{id}/retry` y `/evidence/{id}/video`.
- Exporta `<VideoAnalysisPanel />`, `<DetectionPlayer />` (overlay canvas por `requestAnimationFrame`), `<AnalysisSummaryBadge />` y `<EvidencePanel />` conectado en `ReviewPage`.

### 4.17 Casos Forenses y Búsqueda Global (`src/features/cases/`, Fase 6)
- `casesService` / `useCases.ts`: consume `/cases*`, `/search`, subida `FormData` multipart, `/timeline`, `/custody`, `/verify` y `/cases/{cid}/report`.
- `CasesPage` (`/casos`) con `CaseFormModal`, `CaseItemsTab`, `CaseItemViewer` (reutiliza `<VideoAnalysisPanel />`), `CaseTimelineTab` (SVG 5 carriles), `CaseCustodyTab` (integridad SHA-256), `CaseReportTab` y `AddToCaseModal` conectado a `ReviewPage`.

### 4.18 Integraciones Admin (`src/features/integrations/`, Fase 6)
- `integrationsService` / `useIntegrations.ts`: CRUD/test/snapshots de NVR Dahua (`/nvrs*`, sincronizando `NVRS_QUERY_KEY` de `sites/`) y llaves API `/v1` (`/apikeys*`), bloqueado a `role === "admin"` en `IntegrationsPage` (`/integraciones`).

### 4.19 Fuentes, Conexiones y Réplica `/repo` (`src/features/sources/`, Fase 7)
- `sourcesService` / `useSources.ts`: consume `/engines`, `/connections*`, `/jobs*`, `/repo*`, `/zonesync*` y `/workspace/datasets`.
- `SourcesPage` (`/repositorio`): pestañas `Repositorio en vivo` (`LiveRepoTab` con `<DataCoverageCard />`), `Conexiones y perfiles`, `Explorador`, `Jobs` y `Resumen fuentes`, más `<RepoStatusPill />` en `SourcesPage` y `HomePage`.

### 4.20 Workspace DuckDB SQL, GeoAnalysis 3D y Relaciones (`src/features/workspace/`, Fase 7)
- `workspaceService` / `useWorkspace.ts`: consume `/workspace/*`, `/geo/density`, `/geo/sample`, `/geo/zones-analysis`, `/relations/*` y `/zones/detect|from-dataset`.
- `WorkspacePage` (`/workspace`), `GeoAnalysisPage` (`/analisis-zonas` con `DensityMap3D` Mapbox `HeatmapLayer` + celdas 3D `GeoJsonExtrusionLayer`), `RelationsPage` (`/relaciones` con `RelationsGraphSvg`) y `<ZonesFromDatasetModal />` habilitado en `ZonesPage`.

### 4.21 Reportería Asíncrona (`src/features/reports/`, Fase 7)
- `reportsService` / `useReports.ts`: consume `/reports*`, `/reports/jobs*`, `/reports/{id}/download/{fmt}` vía `downloadBlob` + `triggerBlobDownload` y `/system`.
- `ReportsPage` (`/informes`) y `<ReportJobsTray />` global montado en `AnalyzerSessionBridge` cuando hay sesión activa.

### 4.22 Perfil, Biometría y PWA (`src/features/profile/`, Fase 7)
- `biometrics.ts` + `useBiometricCapture.ts`: carga dinámica de `@vladmandic/face-api` (`/models/*`), landmarks/vivacidad MAR, analizador vocal MFCC/pitch y Speech API.
- `ProfilePage` (`/template/perfil` y `/template/configuracion`): biometría, cuenta/dispositivos, administración de seguridad (`admin`), `<UserProfilePanel />`, registro `/sw.js` e `<InstallPromptBanner />`.

---

## 5. Flujos Transversales Base (Cierre Total — Fase 7)

```text
Navegador (React + Vite :3001)
   ├── BetterAuth (VITE_AUTH_URL=:8000) ──► analyzer-back (sign-in/email, get-session, sign-out)
   ├── /api/*  ──(Vite proxy en desarrollo)──► Backend FastAPI (:8090)
   ├── analyzerHttp (JSON / FormData / Blob / AbortSignal)
   │      ├── HTTP 401 (no /auth/*) ─► onUnauthorized() ─► analyzerSessionStore ─► AnalyzerSessionModal
   │      ├── !ok con metrics       ─► AnalyzerHttpError.metrics
   │      └── getErrorMessage()     ─► mensajes consistentes en UI / Toast
   ├── Centro Consolidado (Fase 5)
   │      ├── /         ──► HomePage ─► HomeActivityChart + DataCoverageCard ─► /live, /panorama, /360?site=
   │      ├── /panorama ──► PanoramaPage ─► ScopeSummary + TrendCharts + ActivityHeatGrid + BehaviorSummaryPanel + TagCloudCard
   │      └── /360      ──► SiteIntelPage ─┬─► SiteGrid / SitePulseTiles / SiteAdvancedPanel / SiteScatterPanel
   │                                       ├─► Site360Map3D (Histórico 3D ↔ LiveSitePanel en vivo)
   │                                       └─► SensorComparisonPanel + PdfBatchModal (/reports/site + /reports/operational)
   ├── Entidades Raíz (Fase 2) & Integraciones (Fase 6)
   │      ├── /zonas          ──► ZoneMap3D (polygon/circle/corridor → GeoJsonExtrusionLayer 2D/3D)
   │      ├── /sitios         ──► SitesPage ─► SiteMap3D (capas activas/excluidas + pines radar) ─► /360?site={id}
   │      └── /integraciones  ──► IntegrationsPage (admin: NVRs Dahua + API keys /api/v1)
   ├── Núcleo Analizador (Fase 3) + Forense / Videoanalítica (Fase 6)
   │      ├── /tracks                  ──► TracksPage ─► TracksMap3D (similitud + clusters DBSCAN)
   │      ├── /verificacion-categorias ──► ClassCheckPage ─► enlace a /revision?track=...
   │      ├── /modelo-ml               ──► ModelPage (entreno, umbral, confiabilidad)
   │      ├── /revision                ──► ReviewPage ─► TrackDetail (<TrackClassCheck /> + <EvidencePanel /> + <AddToCaseModal />)
   │      ├── /videoanalitica          ──► VisionPage ─► VideoAnalysisPanel (DetectionPlayer + keyframes YOLO)
   │      └── /casos                   ──► CasesPage (/search + Elementos + Timeline 5 carriles + Custodia SHA-256 + PDF)
   ├── Operación en Tiempo Real (Fase 4)
   │      └── /live ──► LivePage ─┬─► LiveTracksLayer3D (GPU setData) + GeoJsonExtrusionLayer + Alert markers
   │                              ├─► LiveSitePanel (HeatmapLayer + Recharts + tracks recientes → /revision?track=...)
   │                              └─► AlertsTab / AlertRuleModal (CRUD + /alerts/test + ack/ack-all + beepAlert)
   └── BaseMap (Mapbox GL 3D)
          ├── Terrain3DLayer (DEM + Sky)
          ├── GeoJsonExtrusionLayer (Zonas 2D/3D)
          ├── TrackPath3DLayer & LiveTracksLayer3D (Trayectorias + GPU setData)
          └── HeatmapLayer (Densidad GPU)
```

---

## 6. Experiencia Operativa, Flujo API `/v1/classify` y Simplificación UX

- **Arquitectura de navegación simplificada (`src/config/ConfigServer.tsx`, `Header.tsx`, `Sidebar.tsx`, `QuickCommandModal.tsx`):**
  - Header operativo con las 5 vistas de monitoreo anti-robo (`Live`, `Panorama`, `360`, `Casos`, `Revisión`) y acceso directo `Buscar (Ctrl/⌘K)` mediante `QuickCommandModal` (salto a pantallas, centros y búsqueda directa `sitio:track_id`).
  - Sidebar agrupado por flujo operativo (`vigilancia`, `api y modelo`, `centros y datos` y grupo colapsable `laboratorio` que se expande automáticamente en rutas avanzadas).
  - Conservación estricta de la escala de colores original definida en `src/index.css` y compatibilidad del 100% de las rutas existentes.
- **Primitivas UX compartidas (`src/components/ui/`):**
  - `WorkflowContextBar`: conecta el pipeline `Revisión → Verificación Categorías → Modelo ML → API /v1/classify` y `Centros ↔ Zonas ↔ 360` preservando parámetros `site`/`track`.
  - `HelpHint`: explicaciones contextuales no intrusivas en español operativo.
  - `ConfirmDialog`: reemplazo accesible de `window.confirm` para revocación/eliminación de API keys, NVRs y activación/eliminación de modelos ML.
- **Inicio guiado + Sandbox API + Salidas API (`/`, `/integraciones`, `/salida-tracks`):**
  - `HomePage` muestra estado de disponibilidad del modelo ML para la API `/api/v1/classify`, tarjetas dinámicas **Siguientes pasos recomendados** y acceso directo a `/salida-tracks` para operadores.
  - `IntegrationsPage` incluye `<ApiClassifySandbox />` para validar en vivo `POST /api/v1/classify` con cabecera `X-API-Key` (relleno en memoria al emitir una llave, sin guardar secretos en `localStorage`) y acceso directo al flujo visual en `/salida-tracks`.
  - `TrackOutputPage` (`src/features/track-output/`, ruta `/salida-tracks`) ofrece gestión de **Plataformas externas aisladas** (`/api/platforms*`, soportando ingesta `http_poll`, `ws_radar` 24/7 y `http_push` con API Key dedicada por plataforma y endpoint único `GET /api/v1/platforms/{slug}/output` + webhook opcional, coexistiendo en paralelo con `/repositorio` y alimentando `rt_detalle`/`rt_tracks` para todo el sistema Analyzer) junto al flujo visual guiado (`Entrada` → `Plataforma Analyzer` → `Cómo se ve la salida en vivo` + `Mostrar/Ocultar JSON`), simulación demo, ejecución real contra `/api/v1/*` y streams WebSocket 24/7 (`/api/ws-streams`).
- **Divulgación progresiva (`Opciones avanzadas`):** aplicada en formularios densos de calibración (`GeoAnalysisPage`, `OperationalReportForm`) junto a **Consultas rápidas** SQL en `WorkspacePage`.

---

## 7. Plantilla Obligatoria para Documentación de cada Feature (`src/features/<feature>/README.md`)

Toda feature creada o poblada desde la Fase 1 debe incluir su `README.md` con estas secciones:
1. **Propósito y alcance** (qué resuelve dentro del analizador de tracks).
2. **Analogía origen → destino** (`analyzer/frontend/...` → `analyzer-front/src/features/<feature>/`).
3. **Estructura y archivos clave** (`types/`, `services/`, `hooks/`, `components/`, `pages/`).
4. **Contratos y Endpoints `/api/*`** consumidos.
5. **Flujos de usuario y uso de Mapbox 3D / Widgets**.
6. **Pruebas y casos borde cubiertos**.
