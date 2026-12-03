# Feature `workspace` — Workspace DuckDB SQL, GeoAnalysis 3D y Relaciones

> Documentación específica del módulo `src/features/workspace/` conforme a [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `workspace` agrupa las tres pantallas analíticas sobre tablas locales columnares en DuckDB:
1. **`/workspace` (`WorkspacePage` + `DatasetDetailPanel`):** consola DuckDB SQL (`Ctrl+Enter`), materialización como nuevo dataset (`/workspace/sql/save`), subida multipart de CSV/TSV/JSON/GeoJSON/NDJSON/Parquet (`/workspace/upload`), perfil semántico de columnas y descarga `Blob` autenticada (`/workspace/datasets/{name}/export`).
2. **`/analisis-zonas` (`GeoAnalysisPage` + `DensityMap3D`):** análisis espacial por zonas (`/geo/zones-analysis`, `/geo/density`, `/geo/sample`) sobre `BaseMap` 3D de Mapbox GL con tres capas conmutables:
   - **Heatmap GPU** (`HeatmapLayer`)
   - **Celdas 3D extruidas** (`GeoJsonExtrusionLayer` proporcionales a la densidad por celda)
   - **Muestra de puntos** (`Source`/`Layer` circle) + polígonos de zonas 3D, tabla resumen, flujos origen-destino y gráfico horario `BarChartWidget`.
3. **`/relaciones` (`RelationsPage` + `RelationsGraphSvg`):** descubrimiento automático de claves/valores compartidos (`/relations/discover`) con grafo SVG adaptable claro/oscuro, cruces (`/relations/join`), correlación espacio-temporal (`/relations/correlate`) y unificación canónica (`/relations/harmonize`).
4. **`<ZonesFromDatasetModal />`:** compartido con `ZonesPage` (`"Desde dataset / tabla"`) y `WorkspacePage` para convertir columnas WKT/GeoJSON/vértices en zonas mediante `/zones/detect/{dataset}` y `/zones/from-dataset`.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/workspace/`) | Adaptación principal |
|---|---|---|
| `src/pages/Workspace.jsx` | `pages/WorkspacePage.tsx` + `components/DatasetDetailPanel.tsx` | Exportación `Blob` autenticada con `triggerBlobDownload`, enlaces a `/analisis-zonas`, `/tracks` y `ZonesFromDatasetModal`. |
| `src/pages/GeoAnalysis.jsx` | `pages/GeoAnalysisPage.tsx` + `components/DensityMap3D.tsx` + `GeoColumnsSelector.tsx` | Reemplaza Leaflet `Rectangle`/`CircleMarker` por Mapbox 3D (`HeatmapLayer` + `GeoJsonExtrusionLayer` + `Terrain3DLayer`) y `BarChartWidget`. |
| `src/pages/Relations.jsx` | `pages/RelationsPage.tsx` + `components/RelationsGraphSvg.tsx` | Grafo SVG responsive con color `currentColor` compatible con modo claro y oscuro. |

---

## 3. Archivos Clave

- `types/workspace.types.ts`, `services/workspace.service.ts`, `hooks/useWorkspace.ts`.
- `components/`: `GeoColumnsSelector`, `DatasetDetailPanel`, `DensityMap3D`, `RelationsGraphSvg`, `ZonesFromDatasetModal`.
- `pages/`: `WorkspacePage`, `GeoAnalysisPage`, `RelationsPage`.
- `__tests__/workspaceService.test.ts` y `__tests__/WorkspacePages.test.tsx`.
