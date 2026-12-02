# Feature `panorama` — Análisis Consolidado, Alcance y Tendencias

> Documentación específica del módulo `src/features/panorama/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `panorama` implementa el panel estratégico multi-centro (`/panorama`, alimentado por `GET /insights`) y exporta los bloques transversales reutilizados en Centro 360:
- Explica ventana temporal, tracks/posiciones leídas, disponibilidad horaria (`ScopeSummary` + `AvailabilityStrip`) y estado de réplica MongoDB → DuckDB.
- Detecta cambios automáticos de taxonomía origen (`drift`) y horas anómalas por mediana/MAD (`±3.5σ` en últimas `48 h`).
- Expone lectura ejecutiva, 8 KPIs comparados contra período previo (cuando ambos superan 80% de cobertura), series diarias y horarias (`TrendCharts` en Recharts), matriz día × hora (`ActivityHeatGrid`), tablas ordenables (`DataTableWidget`), resumen de alertas por comportamiento (`BehaviorSummaryPanel`) y nube interactiva (`TagCloudCard`).

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/panorama/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Insights.jsx` | `pages/PanoramaPage.tsx` | Sustituye SVG/canvas propios por Recharts (`TrendCharts`), `DataTableWidget` ordenable para centros/anomalías, selector de período (`24h`/`7d`/`14d`/`30d`) + filtro de sitio (`useSitesList`) y `<AnalyzerSessionBridge />`. |
| `src/components/Scope.jsx` (`ScopeBar`, `AvailabilityStrip`) | `components/ScopeSummary.tsx` | Componente reutilizable compartido con `site-intel`. |
| `src/components/Scope.jsx` (`BehaviorPanel`) | `components/BehaviorSummaryPanel.tsx` | Panel reutilizable de alertas por comportamiento (con flag `hideSites` para Centro 360) y enlaces a `/live?tab=alertas`, `/360?site=` y `/revision?track=`. |
| `HeatGrid`, `Delta`, `TagCloud` | `ActivityHeatGrid.tsx`, `DeltaChip.tsx`, `TagCloudCard.tsx` | Heatmap local `7×24` resaltando banda nocturna (`21:00–07:00`) y chips clicables de nube de términos. |

---

## 3. Estructura y Archivos Clave

```text
src/features/panorama/
├── types/
│   └── panorama.types.ts            # Contratos /insights, ScopeSummaryData, BehaviorSummaryData, drift y cloud
├── services/
│   └── panorama.service.ts          # Cliente GET /insights?days=&site_id=
├── hooks/
│   └── usePanorama.ts               # usePanoramaOverview con keepPreviousData y refresco cada 60 s
├── components/
│   ├── DeltaChip.tsx                # Insignia +/-% reutilizable (con modo invertido para alertas)
│   ├── ScopeSummary.tsx             # Alcance del análisis + barra AvailabilityStrip por hora/día
│   ├── ActivityHeatGrid.tsx         # Heatmap 7×24 día vs hora local reutilizable en Panorama y 360
│   ├── BehaviorSummaryPanel.tsx     # Resumen del motor de alertas por comportamiento
│   ├── TrendCharts.tsx              # Gráficas Recharts AreaChart diaria y últimas 72 h con filtro por clase
│   └── TagCloudCard.tsx             # Nube ponderada interactiva (centros, radares, zonas, clases, casos)
├── pages/
│   └── PanoramaPage.tsx             # Ruta /panorama activa en NAVIGATION_DATA_HEADER (id: 2)
├── __tests__/
│   ├── panoramaService.test.ts      # Parámetros /insights (days, site_id opcional) y hook TanStack Query
│   └── PanoramaPage.test.tsx        # Lectura narrativa, drift, KPIs, filtros de período, nube y estado vacío
├── index.ts                         # Exporta PanoramaPage + componentes compartidos hacia site-intel
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Params | Respuesta |
|---|---|---|---|---|
| `GET` | `/insights` | `panoramaService.getOverview` / `usePanoramaOverview` | `days` (`1\|7\|14\|30`), `site_id?` | `PanoramaResponse` |
| `GET` | `/sites` *(reutilizado de `sites`)* | `useSitesList` | — | `SiteSummary[]` |

---

## 5. Flujos de Usuario y Uso de Widgets

1. **Filtrado sin parpadeo:** Al alternar entre `24 h`, `7 días`, `14 días`, `30 días` o seleccionar un centro específico, `keepPreviousData` mantiene visible el último análisis mientras responde `/insights`.
2. **Drill-down cruzado:** Clic sobre fila en *Centros en este período* o *Anomalías* abre `/360?site={id}`; clic en *TagCloud* navega a `/360?site=`, `/revision?case=` o `/revision?q=`.
3. **Estado vacío:** Si el workspace aún no tiene tracks replicados (`{ empty: true }`), presenta guía directa hacia `/live`.

---

## 6. Pruebas y Casos Borde Cubiertos

- [panoramaService.test.ts](src/features/panorama/__tests__/panoramaService.test.ts): serialización condicional de `site_id` y resolución de `usePanoramaOverview`.
- [PanoramaPage.test.tsx](src/features/panorama/__tests__/PanoramaPage.test.tsx): renderización completa (lectura, drift, alcance, Recharts `AreaChart`, `ActivityHeatGrid`, `BehaviorSummaryPanel`, `TagCloud`), cambio de período a `30 días`, drill-down `/revision?q=...` y estado vacío (`Ir a En vivo`).
