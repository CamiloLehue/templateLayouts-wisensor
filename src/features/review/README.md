# Feature `review/` — Revisión y Etiquetado de Tracks

## 1. Propósito y alcance
Módulo encargado de la cola priorizada de revisión humana y etiquetado (*ground-truth*) de tracks de radar en Wisensor Analyzer (`/revision`). Permite filtrar detecciones por centro, ventana horaria, clase fuente, criterio de prioridad (recientes, incertidumbre, desacuerdo fuente ≠ modelo, alertas, largos, confiables) o búsqueda por ID; inspeccionar la trayectoria en Mapbox 3D junto con zonas del sitio, perfil de velocidad SVG con reproducción temporal, verificación de firma de señal (`TrackClassCheck`), búsqueda de tracks similares sin etiquetar y asignación/eliminación de etiquetas individuales o en lote.

Incluye además los dos puntos de extensión ya conectados en Fase 6 (`renderEvidenceSlot` → `<EvidencePanel />` y `onOpenAddToCase` → `<AddToCaseModal />` en `TrackDetail` y selección por lote en `ReviewPage`).

## 2. Analogía origen → destino
| Prototipo origen (`analyzer/frontend/`) | Destino migrado (`analyzer-front/src/features/review/`) | Cambios arquitectónicos principales |
|---|---|---|
| `src/pages/Review.jsx` (`useTaxonomy`, `queryTracks`, `Detail`, `LabelBar`, `SpeedProfile`) | `types/review.types.ts` + `services/review.service.ts` + `hooks/useReview.ts` + `components/ReviewMap3D.tsx` + `components/LabelBar.tsx` + `components/TrackDetail.tsx` + `pages/ReviewPage.tsx` | Reemplazo de `react-leaflet` por `BaseMap` (`react-map-gl` + Mapbox 3D + `Terrain3DLayer` + `GeoJsonExtrusionLayer` + `TrackPath3DLayer`), estado remoto con TanStack Query (`keepPreviousData`, invalidación coordinada de `review` y `LABELS_SUMMARY_QUERY_KEY`), tipado estricto TypeScript, deep-link `?track=` vía `useSearchParams()`, selección múltiple en tabla y control de permisos `usePermissions().canMutate`. |
| `Evidence` y `AddToCase` embebidos en `Review.jsx` | Slots opcionales `renderEvidenceSlot` y `onOpenAddToCase` en `TrackDetail` | Desacoplamiento limpio para conectar NVR/YOLO y casos forenses en Fase 6. |

## 3. Estructura y archivos clave
```text
src/features/review/
├── types/review.types.ts         # Contratos de taxonomía, cola de revisión, detalle, similares y etiquetas
├── services/review.service.ts    # Cliente tipado sobre analyzerHttp + keys canónicas TanStack Query
├── hooks/useReview.ts            # useTaxonomy, useReviewTracks, useReviewTrackDetail, useSimilarReviewTracks, useLabelTrack, useBatchLabelTracks, useUnlabelTrack
├── components/
│   ├── ReviewMap3D.tsx           # Mapa Mapbox 3D del track (color por velocidad o trazo), zonas extruidas, DEM y cursor temporal
│   ├── LabelBar.tsx              # Botonera táctil 1–9 por taxonomía + quitar etiqueta + bloqueo solo lectura
│   └── TrackDetail.tsx           # Cabecera con SiteProvenanceModal, KPIs, SpeedProfile SVG, LabelBar, TrackClassCheck, similares y slots Fase 6
├── pages/ReviewPage.tsx          # Página /revision con filtros, ?track=, selección múltiple, DataTableWidget y atajos de teclado
├── __tests__/
│   ├── reviewService.test.ts     # Pruebas unitarias de reviewService, hooks e invalidación de caché
│   └── ReviewPage.test.tsx       # Pruebas de integración UI, atajos, permisos, mapa 3D, similares y slots
├── index.ts                      # Barrel público del feature
└── README.md                     # Documentación del dominio
```

## 4. Contratos y Endpoints `/api/*`
| Método | Endpoint | Consumidor | Descripción |
|---|---|---|---|
| `GET` | `/taxonomy` | `reviewService.getTaxonomy` | Obtiene etiquetas (`1–9`, `id`, `label`, `color`), clases radar y criterios de orden. |
| `POST` | `/review/tracks` | `reviewService.queryTracks` | Consulta cola priorizada de tracks y resumen `by_source` / `labeled`. |
| `GET` | `/review/tracks/{key}` | `reviewService.getTrackDetail` | Obtiene puntos, características, predicción ML, confianzas radar, zonas cruzadas y etiqueta actual. |
| `POST` | `/review/tracks/{key}/similar` | `reviewService.findSimilar` | Busca vecinos más cercanos por comportamiento en espacio estandarizado. |
| `POST` | `/labels` | `reviewService.setLabel` / `batchLabel` | Asigna etiqueta humana a uno (`track_key`) o varios tracks (`track_keys`). |
| `DELETE` | `/labels/{key}` | `reviewService.removeLabel` | Elimina la etiqueta humana de un track. |

## 5. Flujos de usuario y uso de Mapbox 3D / Widgets
- **Preselección desde otros módulos (`?track=`):** `ReviewPage` lee `useSearchParams().get("track")` (por ejemplo desde `ClassCheckPage`), carga el detalle correspondiente y sincroniza `?track=` al navegar filas, tracks similares o limpiar con `Escape` sin alterar los filtros activos.
- **Atajos de teclado rápidos:** Fuera de `INPUT`/`TEXTAREA`/`SELECT`, `ArrowDown` / `ArrowUp` recorren la cola, `Escape` limpia el track seleccionado y `1`–`9` etiquetan el track activo (solo cuando `canMutate === true`) avanzando automáticamente si el filtro *Solo sin etiquetar* está activo.
- **Cartografía 3D (`ReviewMap3D`):** Renderiza sobre `BaseMap` la trayectoria segmentada por rangos de velocidad (`SPEED_BINS`) o trazo simple mediante `TrackPath3DLayer`, zonas del sitio proyectadas con `zoneToExtrusionInput` en `GeoJsonExtrusionLayer`, relieve `Terrain3DLayer`, marcadores de inicio/fin/cursor de reproducción y `fitBounds` automático.
- **Perfil de velocidad (`SpeedProfile`) y `TrackClassCheck`:** SVG interactivo con eje temporal en segundos/minutos, línea de umbral visual (`1,5 m/s`) y slider sincronizado con el cursor del mapa, acompañado por `<TrackClassCheck trackKey={...} />` y `SiteProvenanceModal`.
- **Cola y selección múltiple:** `DataTableWidget` con `rowKey`, `selectedKey`, `onRowClick` y casillas de verificación independientes (sin botones anidados) para etiquetado en lote.

## 6. Pruebas y casos borde cubiertos
- `src/features/review/__tests__/reviewService.test.ts`:
  - Verifica keys canónicas, `AbortSignal`, normalización de `queryTracks`, codificación URL en `getTrackDetail` y `removeLabel`, `POST /labels` individual y en lote, búsqueda de similares, validación de entradas vacías y retorno de `Promise.all` con invalidación de `REVIEW_TRACKS_QUERY_KEY`, `REVIEW_DETAIL_QUERY_KEY` y `LABELS_SUMMARY_QUERY_KEY`.
- `src/features/review/__tests__/ReviewPage.test.tsx`:
  - Preselección inicial desde `?track=`, render de `ReviewMap3D` (`fitBounds`, zonas y trazo), `SpeedProfile` SVG, `TrackClassCheck` y `SiteProvenanceModal`.
  - Selección por clic en fila, navegación con `ArrowDown`/`Escape`, atajos `1`–`9` ignorados dentro de inputs, bloqueo total de mutaciones cuando `canMutate === false`, selección múltiple en lote, salto rápido desde tracks similares y slots extensibles `renderEvidenceSlot` / `onOpenAddToCase`.
