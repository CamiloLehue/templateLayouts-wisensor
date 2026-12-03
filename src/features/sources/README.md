# Feature `sources` — Fuentes, Conexiones, Explorador, Jobs y Réplica `/repo`

> Documentación específica del módulo `src/features/sources/` conforme a [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `sources` unifica en `/repositorio` (`SourcesPage`) el ciclo completo de conectividad con fuentes externas y sincronización del repositorio en vivo:
- **Repositorio en vivo (`/repo` y `/zonesync`):** monitoriza el estado de réplica continua MongoDB → DuckDB, reutiliza `<DataCoverageCard />` de `home/`, permite configurar retención/intervalo/centros/auto-predict (`admin`), ejecutar sincronización inmediata, importar rangos históricos preservados (`pins`), sincronizar `zonas.sql` y consultar actividad por centro 24h.
- **Conexiones y perfiles (`/connections`):** creación/edición de motores (`mysql`, `mariadb`, `postgresql`, `mssql`, `sqlite`, `mongodb`), SSL/TLS, bastión SSH, valores `_src_*` y prueba sin guardar (`/connections/test`).
- **Explorador en vivo (`/connections/{id}/objects*`):** árbol de namespaces/tablas/colecciones, vista previa de datos, estructura (PK, FK, índices), mapa de esquema y SQL ad-hoc en origen.
- **Jobs de transferencia (`/jobs*`):** asistente para `import`, `clone`, `migrate` y `replicate` incremental con polling automático, barras de progreso, marcas de agua y registro.
- **Indicador global `<RepoStatusPill />`:** conectado en `SourcesPage` y `HomePage` apuntando a `/repositorio`.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/sources/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/LiveRepo.jsx` | `components/LiveRepoTab.tsx` + `components/RepoStatusPill.tsx` | Reutiliza `<DataCoverageCard />` (`@/features/home`), TanStack Query y permisos `isAdmin`. |
| `src/pages/Connections.jsx` | `components/ConnectionsTab.tsx` + `ConnectionFormModal.tsx` + `TestResultPanel.tsx` | Agrupación por perfil, pruebas individuales/globales y formulario cifrado por motor. |
| `src/pages/Explorer.jsx` | `components/ExplorerTab.tsx` | Árbol filtrable, schema map FK, preview y disparo directo a `JobFormModal`. |
| `src/pages/Jobs.jsx` + `JobForm.jsx` | `components/JobsTab.tsx` + `JobFormModal.tsx` | Polling adaptativo (1.5s activo / 12s reposo), logs y reinicio de marcas de agua. |
| `src/pages/Dashboard.jsx` | `components/SourcesOverviewTab.tsx` | KPIs consolidados, pasos guiados y enlaces entre pestañas vía `?tab=`. |

---

## 3. Estructura de Archivos

- `types/sources.types.ts` — Contratos de motores, conexiones, explorador, jobs, `/repo` y `/zonesync`.
- `services/sources.service.ts` — Cliente HTTP `analyzerHttp` sobre `/engines`, `/connections*`, `/jobs*`, `/repo*`, `/zonesync*` y `/workspace/datasets`.
- `hooks/useSources.ts` — Queries/mutaciones TanStack Query con invalidación cruzada de `REPO_COVERAGE_QUERY_KEY` y `ZONES_QUERY_KEY`.
- `components/` — `LiveRepoTab`, `ConnectionsTab`, `ConnectionFormModal`, `TestResultPanel`, `ExplorerTab`, `JobsTab`, `JobFormModal`, `SourcesOverviewTab`, `RepoStatusPill`.
- `pages/SourcesPage.tsx` — Página `/repositorio` con sincronización URL `?tab=&conn=`.
- `__tests__/sourcesService.test.ts` y `__tests__/SourcesPage.test.tsx`.
