# Feature `reports` — Reportería Asíncrona PDF/Excel/CSV y Bandeja Flotante

> Documentación específica del módulo `src/features/reports/` conforme a [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `reports` implementa el centro de reportería en `/informes` (`ReportsPage`) junto con la bandeja flotante transversal `<ReportJobsTray />`:
- **4 modos de generación asíncrona (`POST /reports/jobs`):**
  1. **Operativo por centro** (`OperationalReportForm`, `kind: "operativo"`) con búsqueda de sitios (`useSitesList`), períodos, umbrales nocturnos/proximidad, clases de taxonomía (`useTaxonomy`) y categorías críticas.
  2. **General global** (`GlobalReportForm`, `kind: "global"`) consolidado de todos los centros.
  3. **Cierre en lote** (`BatchReportForm`, `kind: "lote"`) entregando ZIP con ejecutivos/operativos por centro + global.
  4. **Por dataset DuckDB** (`DatasetReportForm`, `kind: "dataset"`) con selector `GeoColumnsSelector`, precalentamiento (`/reports/prewarm`), alerta `opts.large` y separador CSV.
- **Descargas autenticadas `Blob`:** `reportsService.downloadFile` consume `/reports/{id}/download/{fmt}` vía `analyzerHttp.downloadBlob` + `triggerBlobDownload` evitando enlaces sin cookie/header.
- **Bandeja flotante global `<ReportJobsTray />`:** montada de forma diferida (`React.lazy`) desde `AnalyzerSessionBridge` cuando hay sesión activa de analizador, notificando vía Toast al completar o fallar y persistiendo elementos descartados en `wa.jobs.dismissed` / `wa.jobs.notified`.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/reports/`) | Adaptación |
|---|---|---|
| `src/pages/Reports.jsx` | `pages/ReportsPage.tsx` + `GlobalReportForm` + `BatchReportForm` + `DatasetReportForm` + `PeriodPickerBar` | Descompuesto por responsabilidad; historial con `DataTableWidget` e info `/system` de DuckDB. |
| `src/components/OperationalReport.jsx` | `components/OperationalReportForm.tsx` | Consume `useSitesList` y `useTaxonomy` vía TanStack Query. |
| `src/components/ReportJobs.jsx` | `hooks/useReports.ts` + `ReportProgressCard.tsx` + `ReportJobsTray.tsx` | Polling reactivo 1.2s / 20s con ETA y descargas `Blob`. |

---

## 3. Archivos Clave

- `types/reports.types.ts`, `libs/reportFormat.ts`, `services/reports.service.ts`, `hooks/useReports.ts`.
- `components/`: `PeriodPickerBar`, `ReportProgressCard`, `OperationalReportForm`, `GlobalReportForm`, `BatchReportForm`, `DatasetReportForm`, `ReportJobsTray`.
- `pages/ReportsPage.tsx`, `__tests__/reportsService.test.ts` y `__tests__/ReportsPage.test.tsx`.
