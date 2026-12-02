# Feature `home` — Inicio Operativo y Cobertura de Datos

> Documentación específica del módulo `src/features/home/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `home` implementa la vista principal (`/`) del analizador y retira definitivamente el placeholder demo `src/features/dashboard/`:
- Saluda al usuario autenticado (`useAuthSession()`) con la fecha operativa y el estado de la réplica en tiempo real (`lag_s`, ventana de 300 s).
- Muestra 6 tarjetas KPI interactivas de la jornada (tracks detectados hoy, tracks última hora, actividad nocturna, centros activos, alertas y alertas últimas 24 h) más gráfica horaria Recharts apilada por clase.
- Resume cobertura histórica (`DataCoverageCard` sobre `/repo/coverage*`) con auditoría, completado desde MongoDB y cancelación de importaciones protegidas exclusivamente por `usePermissions().isAdmin`.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/home/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Home.jsx` | `pages/HomePage.tsx` | Sustituye barras CSS manuales por `HomeActivityChart` (Recharts stacked `BarChart`), integra `<AnalyzerSessionBridge />` ante `401` y enlaza con `/live`, `/panorama`, `/360`, `/revision`, `/verificacion-categorias` y `/sitios`. |
| `src/components/Coverage.jsx` | `components/DataCoverageCard.tsx` | Mismo estado diario de cobertura y controles admin (`audit`, `complete`, `cancel`), tipados y protegidos con `usePermissions().isAdmin`. |
| `api.poll` + `localStorage` | `services/home.service.ts` + `hooks/useHome.ts` | Caché local TTL `6 h` (`wa.home.cache`), polling cada `15 s` sobre `/home` y cobertura cada `8 s` mientras haya importación/auditoría en curso. |

---

## 3. Estructura y Archivos Clave

```text
src/features/home/
├── types/
│   └── home.types.ts                # Contratos HomeOverviewResponse, CoverageResponse y métricas de réplica/importación
├── services/
│   └── home.service.ts              # Cliente /home y /repo/coverage* + helpers readCachedOverview/writeCachedOverview
├── hooks/
│   └── useHome.ts                   # useHomeOverview, useRepoCoverage (poll adaptativo) y useCoverageActions
├── components/
│   ├── HomeActivityChart.tsx        # Gráfica Recharts BarChart apilada por hora (persona, embarcación, otras)
│   └── DataCoverageCard.tsx         # Panel compacto de cobertura fuente -> DuckDB con acciones admin
├── pages/
│   └── HomePage.tsx                 # Ruta / montada en NAVIGATION_DATA (id: 0)
├── __tests__/
│   ├── homeService.test.ts          # Caché wa.home.cache con expiración 6h, polling y await invalidateQueries
│   └── HomePage.test.tsx            # Saludo, 6 KPIs, Recharts, top sites -> /360?site=, alertas y auditoría admin
├── index.ts                         # Barril público del feature
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Params / Payload | Respuesta |
|---|---|---|---|---|
| `GET` (poll) | `/home` | `homeService.pollOverview` / `useHomeOverview` | `AbortSignal` | `HomeOverviewResponse` |
| `GET` (poll) | `/repo/coverage` | `homeService.getCoverage` / `useRepoCoverage` | `refresh?: boolean` | `CoverageResponse` |
| `POST` | `/repo/coverage/audit` | `homeService.triggerCoverageAudit` / `useCoverageActions` | — | `{ ok?: boolean }` |
| `POST` | `/repo/coverage/complete` | `homeService.triggerCoverageComplete` / `useCoverageActions` | — | `{ ok?: boolean }` |
| `POST` | `/repo/import/cancel` | `homeService.cancelImport` / `useCoverageActions` | — | `{ ok?: boolean }` |

---

## 5. Flujos de Usuario y Uso de Widgets

1. **Apertura instantánea en `/`:** Lee caché fresca `< 6 h` de `localStorage` mientras actualiza `/home` cada `15 s`.
2. **Navegación operativa:** Tarjetas de sitios recientes saltan a `/360?site={site_id}`, alertas de hoy a `/live?tab=alertas`, historia acumulada a `/360?period=vida`, proveniencia a `/sitios` y accesos rápidos a `/live`, `/panorama`, `/revision`, `/verificacion-categorias` y `/360`.
3. **Auditoría/Completado Admin:** `DataCoverageCard` solo expone los botones `Verificar con la fuente`, `Completar historia` y `Cancelar` cuando `isAdmin` es verdadero.

---

## 6. Pruebas y Casos Borde Cubiertos

- [homeService.test.ts](src/features/home/__tests__/homeService.test.ts): lectura/expiración segura de `wa.home.cache`, polling `/home` con `AbortSignal` e invalidación esperada (`await invalidateQueries`) en `audit`, `complete` y `cancel`.
- [HomePage.test.tsx](src/features/home/__tests__/HomePage.test.tsx): render completo con `<AnalyzerSessionBridge />`, Recharts `BarChart`, navegación a `/live`, `/panorama`, `/360?site=10`, `/live?tab=alertas` y disparo de auditoría admin.
- Verificado pureza React (`d.now - rep.last_ok` sin `Date.now()` en render) y 0 errores TypeScript/ESLint.
