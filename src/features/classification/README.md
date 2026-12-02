# Feature `classification` — Verificación de Clases (ClassCheck) y Modelo ML

> Documentación específica del módulo `src/features/classification/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `classification` cubre dos capacidades complementarias del analizador de tracks:
1. **Verificación de clase por comportamiento (`ClassCheck`):** compara las variables de movimiento y firma de señal de los tracks contra los perfiles reales de su modelo de radar (`persona`, `boya`, `embarcacion`) para detectar falsas alarmas o clases mal etiquetadas por la fuente. Expone además la tarjeta autónoma `TrackClassCheck` reutilizada dentro de `ReviewPage` (Task 3.3).
2. **Modelo ML y confiabilidad (`Model`):** permite inspeccionar el conjunto de etiquetas humanas, entrenar modelos supervisados con umbral de precisión objetivo, reclasificar ventanas recientes de tracks, activar/eliminar modelos y evaluar la confiabilidad longitudinal frente a las etiquetas humanas.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/classification/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/ClassCheck.jsx` | `pages/ClassCheckPage.tsx` + `components/ClassCheckCharts.tsx` | Migra filtros (`useSearchParams`, `localStorage`), KPIs (`ClassificationKpiCard`), matriz de consistencia (`ConsistencyMatrix`), histograma/poder/densidad/evolución en Recharts, listas de sospechosos con prefetch y el inspector de track con navegación a `/revision?track=...`. |
| `src/components/ClassCheck.jsx` | `libs/classCheckConstants.ts` + `components/PairPicker.tsx` + `components/ClassVerdict.tsx` + `components/TrackSignals.tsx` + `components/TrackClassCheck.tsx` | Reemplaza ECharts por Recharts (`ComposedChart` con `syncId="cc-signals"`), tipado estricto y tarjeta autónoma `TrackClassCheck` con persistencia segura en `localStorage("wa.cc.trackpair")`. |
| `src/pages/Model.jsx` | `pages/ModelPage.tsx` + `components/ModelDetailPanel.tsx` | Migra entrenamiento, reclasificación, tabla `DataTableWidget` (`onRowClick`, `rowKey`, `selectedKey`), SVG `ThresholdCurveSvg`, tablas de confiabilidad y protección de mutaciones con `usePermissions().canMutate` + `useToast()`. |
| `api.*` + `loadTrack` | `services/classCheck.service.ts` + `services/mlModel.service.ts` + `hooks/` | Encapsula `/classcheck/*`, `/ml/*` y `/labels` sobre `analyzerHttp`, caché TTL de 110 s (máx. 200 entradas) en `getTrackAssessment` e invalidación esperada de queries TanStack en mutaciones ML. |

---

## 3. Estructura y Archivos Clave

```text
src/features/classification/
├── types/
│   └── classification.types.ts      # Contratos completos de /classcheck/*, /ml/* y /labels
├── libs/
│   ├── chartHelpers.ts              # buildAgeSeriesPoints compartido entre TrackSignals y AgeCurvesGrid
│   └── classCheckConstants.ts       # CLASS_PALETTE, GROUP_COLORS, CLASS_LABEL, CLASS_PLURAL, CLASS_PAIRS, SUSPECT_TEXT y helpers de formato/clase
├── services/
│   ├── classCheck.service.ts        # classCheckService (getModels, getOverview, prefetchOverview, getTrackAssessment con caché TTL, clearTrackCache)
│   └── mlModel.service.ts           # ML_MODELS_QUERY_KEY, ML_RELIABILITY_QUERY_KEY, LABELS_SUMMARY_QUERY_KEY y mlModelService
├── hooks/
│   ├── useClassCheck.ts             # useClassCheckModels, useClassCheckOverview (con prefetch de otros pares), useTrackAssessment
│   └── useMlModels.ts               # Queries y mutaciones TanStack Query con retorno de invalidateQueries en onSuccess
├── components/
│   ├── ClassificationKpiCard.tsx    # Tarjeta KPI con soporte visible de subtítulo contextual
│   ├── PairPicker.tsx               # Selector segmentado de pares (con opción "Auto" en TrackClassCheck)
│   ├── ClassVerdict.tsx             # Veredicto, gauge de 2 o 3 clases, contribuciones LLR (7 en compact / 13 normal) y contexto de recurrencia
│   ├── TrackSignals.tsx             # Gráficos apilados Recharts ComposedChart sincronizados (syncId="cc-signals")
│   ├── TrackClassCheck.tsx          # Tarjeta autónoma para inspectores y ReviewPage (persiste wa.cc.trackpair)
│   ├── ClassCheckCharts.tsx         # ConsistencyMatrix, ScoreHistogramChart, FeaturePowerChart, AgeCurvesGrid, FeatureDensityGrid
│   └── ModelDetailPanel.tsx         # KPIs del modelo, ThresholdCurveSvg, importancia de rasgos, tabla por clase y matriz de confusión
├── pages/
│   ├── ClassCheckPage.tsx           # Ruta /verificacion-categorias
│   └── ModelPage.tsx                # Ruta /modelo-ml
├── __tests__/
│   ├── classificationServices.test.ts   # Pruebas unitarias de constantes, servicios, caché TTL e invalidación de hooks
│   └── ClassCheckAndModelPages.test.tsx # Pruebas de integración de ClassCheckPage, TrackClassCheck y ModelPage
├── index.ts                         # Barril público del feature
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

Todos los endpoints se consumen mediante `analyzerHttp` bajo `/api/*` hacia el backend FastAPI:

| Método | Ruta (`analyzerHttp`) | Servicio / Hook | Payload / Query | Respuesta |
|---|---|---|---|---|
| `GET` | `/classcheck/models?days=...` | `classCheckService.getModels` / `useClassCheckModels` | `days`, `AbortSignal` | `ClassCheckModelOption[]` |
| `GET` | `/classcheck/overview` | `classCheckService.getOverview` / `prefetchOverview` / `useClassCheckOverview` | `params: { model, days, pair }`, `AbortSignal` | `ClassCheckOverviewResponse` |
| `GET` | `/classcheck/track/{trackKey}` | `classCheckService.getTrackAssessment` / `useTrackAssessment` | `params: { days, pair }`, caché TTL `110_000 ms`, `AbortSignal` | `TrackAssessmentResponse` |
| `GET` | `/labels` | `mlModelService.getLabelsSummary` / `useLabelsSummary` | `AbortSignal` | `LabelsSummaryResponse` |
| `GET` | `/ml/models` | `mlModelService.listModels` / `useMlModelsList` | `AbortSignal` | `MlModelsListResponse` |
| `GET` | `/ml/models/{modelId}` | `mlModelService.getModelDetail` / `useMlModelDetail` | `AbortSignal` | `MlModelDetailResponse` |
| `GET` | `/ml/reliability` | `mlModelService.getReliability` / `useMlReliability` | `AbortSignal` | `MlReliabilityResponse` |
| `POST` | `/ml/train` | `mlModelService.train` / `useTrainMlModel` | `{ target_precision, use_source, use_site, activate }` | `MlTrainResponse` |
| `POST` | `/ml/models/{modelId}/activate` | `mlModelService.activate` / `useActivateMlModel` | — | `{ ok?: boolean }` |
| `DELETE` | `/ml/models/{modelId}` | `mlModelService.remove` / `useRemoveMlModel` | — | `{ ok?: boolean }` |
| `POST` | `/ml/predict` | `mlModelService.predict` / `usePredictMl` | `{ hours }` | `MlPredictResponse` |

---

## 5. Flujos de Usuario y Uso de Recharts / Widgets

1. **Verificación de clase (`ClassCheckPage` — `/verificacion-categorias`):**
   - Lee `?model=`, `?pair=` y `?track=` desde `useSearchParams()` y sincroniza `wa.cc.model` / `wa.cc.pair` en `localStorage`.
   - Muestra KPIs con `ClassificationKpiCard`, hallazgos redactados, la matriz `ConsistencyMatrix`, histogramas de puntaje (`BarChart` + `ReferenceArea`), poder discriminante (`BarChart` horizontal), curvas de evolución por edad (`ComposedChart` con banda P25–P75 y mediana) y densidades por variable (`AreaChart` + `ReferenceLine`).
   - Las listas de sospechosos precargan `getTrackAssessment` en `onMouseEnter`; al hacer clic se abre el inspector inferior con `ClassVerdict` completo, `TrackSignals` sincronizado y el botón `"Abrir en Revisión"` (`/revision?track=...`).
2. **Tarjeta autónoma (`TrackClassCheck`):**
   - Recibe `{ trackKey }`, persiste el par elegido en `localStorage("wa.cc.trackpair")` con respaldo `"auto"`, y renderiza `ClassVerdict` (`compact`, máx. 7 variables) junto a `TrackSignals` (`syncId="cc-signals"`).
3. **Modelo ML y confiabilidad (`ModelPage` — `/modelo-ml`):**
   - Resume etiquetas humanas (`HorizontalBars`), entrena nuevos clasificadores, reclasifica últimas `hours` horas y lista modelos en `DataTableWidget` con `onRowClick`/`selectedKey` y detalle en `ModelDetailPanel` (`ThresholdCurveSvg`, importancia de rasgos, tabla por clase y matriz de confusión).
   - Bloquea `Entrenar modelo`, `Aplicar modelo activo`, `Activar` y `Eliminar modelo` cuando `usePermissions().canMutate === false` mostrando la insignia `"Solo lectura"`.

---

## 6. Pruebas y Casos Borde Cubiertos

Ejecución aislada: `bunx vitest run src/features/classification`

- `classificationServices.test.ts` (9 tests):
  - Constantes exactas de paleta (`CLASS_PALETTE`), `GROUP_COLORS`, `CLASS_LABEL`, `CLASS_PLURAL`, `CLASS_PAIRS`, `SUSPECT_TEXT` y fallback de `classesOf`.
  - Endpoints `classCheckService` (`/classcheck/models`, `/classcheck/overview`, `prefetchOverview` silencioso ante errores).
  - Caché TTL de `110_000 ms`, expiración, aislamiento por `AbortSignal`, invalidación segura en error y desalojo FIFO al superar `200` entradas en `getTrackAssessment`.
  - Endpoints `/labels` y `/ml/*` de `mlModelService` y retorno de invalidación (`ML_MODELS_QUERY_KEY`, `ML_RELIABILITY_QUERY_KEY`, `LABELS_SUMMARY_QUERY_KEY`) en `useTrainMlModel`, `useActivateMlModel` y `useRemoveMlModel`.
- `ClassCheckAndModelPages.test.tsx` (5 tests):
  - `ClassCheckPage`: lectura de query params, KPIs con subtítulos visibles (`ClassificationKpiCard`), matriz de consistencia, gráficos Recharts (`BarChart`, `ComposedChart`, `AreaChart`), prefetch en hover, inspector inferior con 13 contribuciones máx., navegación a `/revision?track=TRK-99`, cambio de ventana conservando inspector y persistencia en `localStorage`.
  - `ClassCheckPage` modo `"todas"`: KPIs macro, las tres clases fuera de perfil y tabs de sospechosos.
  - `TrackClassCheck`: llamada inicial en modo `"auto"` con `AbortSignal`, modo `compact` limitado a 7 filas, contexto de recurrencia, gráficos sincronizados `syncId="cc-signals"` y persistencia de `wa.cc.trackpair`.
  - `ModelPage` (`canMutate: true`): carga automática de `ModelDetailPanel` para el modelo activo, entrenamiento, reclasificación por horas, activación, selección de fila y eliminación confirmada.
  - `ModelPage` (`canMutate: false`): insignia `"Solo lectura"` y bloqueo efectivo de botones e intentos de mutación.
