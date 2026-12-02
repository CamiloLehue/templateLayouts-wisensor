# Feature `tracks` — Trayectorias, Similitud y Rutas Recurrentes

> Documentación específica del módulo `src/features/tracks/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `tracks` reconstruye trayectorias por entidad a partir de datasets geoespaciales, calcula estadísticas agregadas, compara tracks mediante algoritmos de similitud espacial/temporal y agrupa rutas recurrentes en el analizador.

Sus responsabilidades concretas son:
- Leer el parámetro `?dataset=` de la URL (o permitir selección desde `/workspace/datasets` o ingreso manual si Fase 7 aún no está integrada) y configurar columnas opcionales (`lat`, `lon`, `time`, `entity`), `max_gap_s`, `min_points` y filtro SQL `where`.
- Visualizar KPIs agregados mediante `StatCardWidget` y tabular resultados interactivos (`Tracks`, `Similares`, `Rutas`) con `DataTableWidget` (`onRowClick`, `rowKey`, `selectedKey`).
- Proyectar trayectorias en Mapbox GL 2D/3D (`TracksMap3D`) junto con las zonas de `@/features/zones`, overlays de similitud/clustering, trayectoria activa en blanco (`#ffffff`) y marcadores de Inicio (`#10b981`) y Fin (`#ef4444`).

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/tracks/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Tracks.jsx` | `pages/TracksPage.tsx` | Migra reconstrucción de tracks, KPIs (`StatCardWidget`), búsqueda de similitud, clustering de rutas, secuencia de zonas y tablas con tabs (`DataTableWidget`) usando `useSearchParams()` y `useToast()`. |
| `src/components/MapView.jsx` (`BaseMap`, `FitBounds`, `ZoneLayer`, `Polyline`, `CircleMarker`) | `components/TracksMap3D.tsx` | Reemplaza Leaflet por `BaseMap` (`react-map-gl` + Mapbox GL 2D/3D), `GeoJsonExtrusionLayer` (`useZonesList`), `TrackPath3DLayer` para overlays/track activo, `Source`/`Layer` de inicio/fin y `fitBounds` automático. |
| `api.post("/tracks*")` + `api.get("/workspace/datasets")` | `services/tracks.service.ts` + `hooks/useTracks.ts` | Encapsula `/tracks*` y `/workspace/datasets` (con fallback `[]`) sobre `analyzerHttp`, tipado estricto y cancelación vía `AbortSignal` al cambiar rápidamente de track. |

---

## 3. Estructura y Archivos Clave

```text
src/features/tracks/
├── types/
│   └── tracks.type.ts           # SimilarityMetric, TrackBuildParams, TrackSummaryRow, TracksListResponse, TrackGeometryResponse, SimilarTrackItem, TrackSimilarResponse, TrackClusterItem, TrackClustersResponse, TrackDatasetOption
├── services/
│   └── tracks.service.ts        # TRACKS_DATASETS_KEY y tracksService (listDatasets, list, getGeometry, findSimilar, cluster)
├── hooks/
│   └── useTracks.ts             # Hooks TanStack Query (useTrackDatasets, useBuildTracks, useTrackGeometry, useFindSimilarTracks, useClusterTracks) con AbortSignal
├── components/
│   └── TracksMap3D.tsx          # Mapa Mapbox 2D/3D con toggle, zonas 2D/3D, overlays, trayectoria blanca y marcadores Inicio/Fin
├── pages/
│   └── TracksPage.tsx           # Pantalla completa de análisis de tracks, similitud y rutas
├── __tests__/
│   ├── tracksService.test.ts    # Pruebas de getErrorMessage y endpoints de tracksService
│   └── TracksPage.test.tsx      # Pruebas de integración de TracksPage y TracksMap3D
├── index.ts                     # Barril público del feature
└── README.md                    # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

Todos los endpoints se consumen mediante `analyzerHttp` bajo `/api/*` hacia el backend FastAPI:

| Método | Ruta (`analyzerHttp`) | Hook / Servicio | Payload / Query | Respuesta |
|---|---|---|---|---|
| `GET` | `/workspace/datasets` | `useTrackDatasets` / `tracksService.listDatasets(signal)` | `AbortSignal` opcional (devuelve `[]` en error) | `TrackDatasetOption[]` |
| `POST` | `/tracks` | `useBuildTracks` / `tracksService.list(params, signal)` | `{ dataset, lat, lon, time, entity, max_gap_s, min_points, where, limit: 1000, search }` | `TracksListResponse` |
| `POST` | `/tracks/geometry` | `useTrackGeometry` / `tracksService.getGeometry(params, signal)` | `{ dataset, ..., track_id }` | `TrackGeometryResponse` (`coords: [lat, lon, epoch][]`, `zones`) |
| `POST` | `/tracks/similar` | `useFindSimilarTracks` / `tracksService.findSimilar` | `{ dataset, ..., track_id, metric, top_k: 15, radius_m, direction_sensitive }` | `TrackSimilarResponse` |
| `POST` | `/tracks/clusters` | `useClusterTracks` / `tracksService.cluster` | `{ dataset, ..., threshold_m, direction_sensitive }` | `TrackClustersResponse` |

---

## 5. Flujos de Usuario y Uso de Mapbox 3D

1. **Reconstrucción de tracks:**
   - Lee `?dataset=` al montar; si existe, dispara `POST /tracks` automáticamente.
   - Si `/workspace/datasets` retorna vacío, presenta un `<Input>` manual; si hay datasets, presenta un `<select>` y autocompleta sugerencias (`auto: ...`) para `lat`, `lon`, `time`, `entity`.
   - Renderiza 6 `StatCardWidget` (`Tracks`, `Entidades`, `Recorrido total`, `Longitud mediana`, `Más largo`, `Duración mediana`) y la tabla paginada.
2. **Inspección de track y secuencia de zonas:**
   - Al hacer clic (o presionar `Enter`) en una fila de `DataTableWidget`, `useTrackGeometry` aborta cualquier petición previa en curso mediante `AbortController` y solicita `/tracks/geometry`.
   - Convierte `coords` `[lat, lon, epoch]` a `TrackGeoPoint` `{ lat, lon, timestamp }` para `TrackPath3DLayer` (`geoJsonBuilders.ts` serializa `[lon, lat]`), dibuja el track activo en `#ffffff` (`lineWidth={4}`), los puntos de Inicio (`#10b981`) y Fin (`#ef4444`), reencuadra con `fitBounds` y lista los cruces en `"Secuencia de zonas"`.
3. **Similitud y clustering de rutas:**
   - `"Buscar similares al seleccionado"` ejecuta `POST /tracks/similar` (`dtw`, `frechet`, `hausdorff`, `pointwise`), descarga en paralelo (`Promise.all`) las geometrías del top 6 como overlays coloreados y cambia al tab `Similares`.
   - `"Agrupar rutas"` ejecuta `POST /tracks/clusters`, descarga con `Promise.all` los representantes del top 10, limpia el track activo y cambia al tab `Rutas`.
   - El control superior izquierdo de `TracksMap3D` alterna entre `Modo 3D` (`enable3DTerrain={true}` + `fill-extrusion`) y `Modo 2D` (`fill`).

---

## 6. Pruebas y Casos Borde Cubiertos

Ejecución aislada: `bunx vitest run src/features/tracks src/components/widgets/__tests__/DataTableWidget.test.tsx`

- `DataTableWidget.test.tsx` (4 tests):
  - Renderizado sin `cursor-pointer` cuando se omite `onRowClick`.
  - Soporte de `onRowClick` por clic y tecla `Enter`, más resaltado de fila activa con `rowKey` + `selectedKey` (`bg-accent/70`) y estado limpio cuando `selectedKey` es `null`.
- `tracksService.test.ts` (9 tests):
  - Comportamiento de `getErrorMessage` para `Error`, strings vacíos/no vacíos y valores desconocidos con `fallback`.
  - `listDatasets` con fallback `[]`, `list` con `limit: 1000` y limpieza de opcionales vacíos, `getGeometry` con `AbortSignal`, `findSimilar` (`top_k: 15`, `metric`, `radius_m`, `direction_sensitive`) y `cluster`.
- `TracksPage.test.tsx` (8 tests):
  - Carga automática por `?dataset=`, 6 `StatCardWidget` y `DataTableWidget` + `fitBounds`.
  - Ingreso manual de dataset cuando `/workspace/datasets` devuelve `[]`.
  - Selección de fila con conversión `[lat, lon]` → `[lon, lat]`, track blanco `#ffffff`, marcadores `#10b981` / `#ef4444`, secuencia de zonas y cancelación por `AbortSignal` ante cambios rápidos.
  - Preservación de overlays/comparación al hacer clic sobre trayectorias del mapa cuando existe comparación activa.
  - Búsqueda de similares con `Promise.all` (top 6 overlays), cancelación segura ante cambios y activación del tab `Similares`.
  - Clustering de rutas con `Promise.all` (representantes) y activación del tab `Rutas`.
  - Toggle `Modo 3D` / `Modo 2D` y búsqueda por entidad.
