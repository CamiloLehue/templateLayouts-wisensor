# Feature `site-intel` — Centro 360, Cinemática, Mapa 3D y Comparativa de Sensores

> Documentación específica del módulo `src/features/site-intel/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `site-intel` implementa **Centro 360** (`/360`, alimentado por `/site360*`) como vista integral de diagnóstico por centro:
- Permite explorar todos los centros activos desde `SiteGrid` o acceder directamente con `?site={id}&period={p}&mode={vivo|historico}`.
- Ejecuta carga progresiva `lite=1 -> full` en períodos largos (`7d`, `mes`, `30d`, `90d`, `vida`) para mostrar pulso mensual, KPIs y tendencias al instante mientras finalizan mapa 3D, rosa de rumbos, cinemática, DBSCAN hotspots y comparativa multi-sensor.
- Alterna en vivo entre el visor histórico **Mapbox 3D** (`GeoJsonExtrusionLayer`, `TrackPath3DLayer`, `HeatmapLayer` y puntos DBSCAN) y la operación en vivo integrada (`<LiveSitePanel compact />` de `@/features/live`).
- Incluye exportación PDF batch/individual (`/site360/report/pdf`), renombrado inline (`SiteInlineName`) y trazabilidad (`SiteProvenanceModal`).

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/site-intel/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/SiteIntel.jsx` (`SiteGrid`, `SitePicker`) | `components/SiteGrid.tsx` + `pages/SiteIntelPage.tsx` | Grilla buscable por nombre, modelo o ID sincronizada con `URLSearchParams` (`?site=&period=&mode=`) + `<AnalyzerSessionBridge />`. |
| `Pulse`, `Kpi`, `CalendarStrip`, `RawLabels` | `components/SitePulseTiles.tsx` | Tarjetas de pulso mensual, proyección de cierre, calendario de intensidad, KPIs operativos, clases normalizadas y etiquetas crudas. |
| `SiteMap` (Leaflet) | `components/Site360Map3D.tsx` | Sustituye Leaflet por `BaseMap` 3D (`enable3DTerrain`, `GeoJsonExtrusionLayer`, `HeatmapLayer`, `TrackPath3DLayer`, fuente DBSCAN) con `useState<MapRef \| null>` y `isStyleLoaded()` + modo `vivo` embebiendo `<LiveSitePanel compact />`. |
| `Advanced`, `Rose`, `Hotspots` | `components/SiteAdvancedPanel.tsx` | Sustituye rosa polar ECharts por Recharts `RadarChart` (16 sectores), tabla cinemática por clase y focos DBSCAN. |
| `Distributions`, `Scatter`, `Profile`, `Lifecycle` | `components/SiteScatterPanel.tsx` | Histogramas y perfil horario en Recharts `BarChart` + `ScatterChartWidget` clicable hacia `/revision?track=...`. |
| `Sensors`, `Compare` | `components/SensorComparisonPanel.tsx` | Comparativa co-ubicada automática y recálculo manual (`POST/GET /site360/compare/sensors`). |
| `PdfBatch` | `components/PdfBatchModal.tsx` | Modal accesible `@/components/ui` para seleccionar centros y abrir `/api/site360/report/pdf`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/site-intel/
├── types/
│   └── siteIntel.types.ts           # Contratos /site360, /site360/{id} y /site360/compare/sensors
├── services/
│   └── siteIntel.service.ts         # listSites, getOverview (lite/full/custom), compareSensors, buildBatchPdfUrl
├── hooks/
│   └── useSite360.ts                # useSite360Sites, useSite360Overview (progresivo lite->full), useSensorComparison
├── components/
│   ├── SiteGrid.tsx                 # Selector visual buscable de centros activos
│   ├── SitePulseTiles.tsx           # Pulso mensual, calendario diario, KPIs y desglose de clases
│   ├── Site360Map3D.tsx             # Mapa 3D histórico vs modo En vivo (<LiveSitePanel compact />)
│   ├── SiteAdvancedPanel.tsx        # RadarChart de 16 sectores, cinemática por clase y focos DBSCAN
│   ├── SiteScatterPanel.tsx         # ScatterChartWidget (clic -> /revision), perfil horario, histogramas y lifecycle
│   ├── SensorComparisonPanel.tsx    # Coincidencia espacio-temporal entre sensores co-ubicados
│   └── PdfBatchModal.tsx            # Configurador modal de reporte PDF individual o multi-centro
├── pages/
│   └── SiteIntelPage.tsx            # Ruta /360 activa en NAVIGATION_DATA_HEADER (id: 3)
├── __tests__/
│   ├── siteIntelService.test.ts     # Contratos /site360*, URL PDF y progresión lite=1 -> full
│   └── SiteIntelPage.test.tsx       # Selector SiteGrid, mapa 3D, cambio En vivo, gráficos, tracks y modal PDF
├── index.ts                         # Barril público del feature
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Params | Respuesta |
|---|---|---|---|---|
| `GET` | `/site360` | `siteIntelService.listSites` / `useSite360Sites` | — | `Site360SiteItem[]` |
| `GET` | `/site360/{site_id}` | `siteIntelService.getOverview` / `useSite360Overview` | `period`, `lite?`, `map?`, `since?`, `until?` | `Site360Response` |
| `GET` | `/site360/compare/sensors` | `siteIntelService.compareSensors` / `useSensorComparison` | `ids`, `period`, `since?`, `until?` | `Site360Comparison` |
| `POST` | `/reports/site` · `/reports/operational` | `siteIntelService.generateSiteReport` | `{ site_id, period, since?, until?, formats? }` | `GeneratedReportRecord` |
| `GET` | `/reports/{id}/download/{fmt}` | `siteIntelService.downloadReport` | `fmt` (`pdf\|xlsx\|csv`) | PDF blob (`downloadBlob`) |

---

## 5. Flujos de Usuario y Uso de Mapbox 3D / Widgets

1. **Acceso desde `/` o `/panorama` o `/sitios` (`/360?site={id}`):** Sincroniza `?site=`, `?period=` y `?mode=` en la URL y habilita edición de nombre (`SiteInlineName`) + proveniencia (`SiteProvenanceModal`).
2. **Carga progresiva:** Los períodos pesados consultan primero `?lite=1` y luego completan automáticamente mapa, hotspots DBSCAN, dispersión y comparativa de sensores.
3. **Visor dual (`Histórico 3D` ↔ `En vivo`):** Conmutar a `En vivo` monta `<LiveSitePanel compact />` sin salir del contexto 360; hacer clic en trayectorias, puntos de dispersión o filas de *Top Tracks* abre `/revision?track={key}`.

---

## 6. Pruebas y Casos Borde Cubiertos

- [siteIntelService.test.ts](src/features/site-intel/__tests__/siteIntelService.test.ts): parámetros de endpoints `/site360*`, construcción de URL batch PDF y secuencia real `lite=1` seguido de carga `full` en `useSite360Overview`.
- [SiteIntelPage.test.tsx](src/features/site-intel/__tests__/SiteIntelPage.test.tsx): filtrado en `SiteGrid`, render de pulso, `BaseMap`, `RadarChart`, `ScatterChartWidget`, comparativa de sensores co-ubicados, conmutación a `LiveSitePanel`, salto a `/revision?track=10-555` y modal PDF.
- Verificado build de producción Vite, `ConfigServer.test.ts` tras retirar `src/features/dashboard/` y 0 errores TypeScript/ESLint.
