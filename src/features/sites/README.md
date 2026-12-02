# Feature `sites` — Sitios, Capas, Pines de Radar y NVR

> Documentación específica del módulo `src/features/sites/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `sites` administra los **centros/sitios de monitoreo** del analizador de tracks, su visibilidad cartográfica por capas/zonas, la estimación geométrica de radares, la configuración de grabación NVR y la trazabilidad de origen de datos.

Sus responsabilidades concretas son:
- Listar y filtrar centros ordenados descendentemente por actividad (`tracks_24h ?? 0`), con acceso directo a `/360?site=${id}` y edición rápida de nombre visible (`SiteInlineName`).
- Visualizar y alternar zonas activas/inactivas por categoría o zona individual en `SiteMap3D` (`BaseMap` 2D/3D + `GeoJsonExtrusionLayer` + capa Mapbox de pines `#fbbf24` + `fitBounds`).
- Configurar NVR Dahua (`nvr_id`), ventana pre/post (`pre_s`, `post_s`), canales por zona o por defecto, notas y estimar posición de radar (`POST /sites/:id/estimate-radar`).
- Inspeccionar el linaje completo (`FUENTE → RÉPLICA LOCAL → VISTA`), colecciones, nombres reportados, zonas y tabla de sensores mediante `SiteProvenanceModal`.
- Respetar el control de permisos (`usePermissions()`): en modo solo lectura (`canMutate: false`, `isReadOnly: true`) oculta el botón de edición inline y bloquea toda acción de escritura manteniendo habilitada la inspección de trazabilidad, el toggle 3D/2D y la navegación a `/360`.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/sites/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Sites.jsx` (`Sites`) | `pages/SitesPage.tsx` | Migra el split maestro-detalle, filtrado, ordenamiento `tracks_24h`, navegación `useNavigate` a `/360?site=` y manejo de permisos. |
| `src/pages/Sites.jsx` (`SiteEditor`) | `components/SiteEditor.tsx` + `components/SiteMap3D.tsx` | Separa el formulario tipado del mapa Mapbox 2D/3D con extrusión diferenciada activa/inactiva, capa `circle` de pines y `fitBounds`. |
| `src/components/SiteMeta.jsx` (`SiteName`, `ProvenanceButton`, `Provenance`) | `components/SiteInlineName.tsx` + `components/SiteProvenanceModal.tsx` | Reemplaza controles nativos por `Modal`, `Input`, `Button`, `Alert` y `DataTableWidget`. |
| `api.get/put/post("/sites*", "/nvrs")` | `services/sites.service.ts` + `hooks/useSites.ts` | Encapsula `/sites*` y `/nvrs` (con fallback `[]`) sobre `analyzerHttp` + TanStack Query con invalidación combinada de `SITES_QUERY_KEY`, `siteDetailKey(siteId)` y `siteProvenanceKey(siteId)`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/sites/
├── types/
│   └── site.types.ts              # SiteLayersConfig, SitePin, SiteChannel, SiteRadarInfo, SiteZone, SiteSummary, SiteDetail, SiteUpdateInput, NvrOption, SiteProvenance
├── services/
│   └── sites.service.ts           # Keys (SITES_QUERY_KEY, siteDetailKey, siteProvenanceKey, NVRS_QUERY_KEY) y cliente HTTP sitesService
├── hooks/
│   └── useSites.ts                # Hooks TanStack Query (useSitesList, useSiteDetail, useSiteProvenance, useNvrsList, useUpdateSite, useRenameSite, useEstimateRadar)
├── components/
│   ├── SiteInlineName.tsx         # Edición inline de nombre visible con Enter/Escape y ocultamiento en solo lectura
│   ├── SiteProvenanceModal.tsx    # Botón "Origen de datos" + Modal con flujo FUENTE → RÉPLICA LOCAL → VISTA y DataTableWidget de sensores
│   ├── SiteMap3D.tsx              # Mapa Mapbox 2D/3D con capas activas/inactivas, pines #fbbf24, fitBounds y clic para alternar zonas
│   └── SiteEditor.tsx             # Editor de identidad, capas, estimación de radar, NVR, canales y notas
├── pages/
│   └── SitesPage.tsx              # Vista principal maestro-detalle conectada a ConfigServer.tsx (/sitios)
├── __tests__/
│   ├── sitesService.test.ts       # Pruebas del servicio HTTP y hooks TanStack Query
│   └── SitesPage.test.tsx         # Pruebas de integración de SitesPage, SiteMap3D, SiteEditor, SiteProvenanceModal y permisos
├── index.ts                       # Barril público del feature
└── README.md                      # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

Todos los endpoints se consumen mediante `analyzerHttp` bajo `/api/*` hacia el backend FastAPI (`analyzer/backend :8090`):

| Método | Ruta (`analyzerHttp`) | Hook / Servicio | Payload / Query | Respuesta |
|---|---|---|---|---|
| `GET` | `/sites` | `useSitesList` / `sitesService.list(signal)` | `AbortSignal` opcional | `SiteSummary[]` (ordenado desc. por `tracks_24h ?? 0`) |
| `GET` | `/sites/:id` | `useSiteDetail` / `sitesService.getById(id, signal)` | `AbortSignal` opcional | `SiteDetail` |
| `PUT` | `/sites/:id` | `useUpdateSite` / `sitesService.update` | `SiteUpdateInput` | `SiteDetail` |
| `PUT` | `/sites/:id` | `useRenameSite` / `sitesService.rename` | `{ name }` | `SiteDetail` |
| `POST` | `/sites/:id/estimate-radar` | `useEstimateRadar` / `sitesService.estimateRadar` | — | `SitePin[]` |
| `GET` | `/sites/:id/provenance` | `useSiteProvenance` / `sitesService.getProvenance` | `AbortSignal` opcional | `SiteProvenance` |
| `GET` | `/nvrs` | `useNvrsList` / `sitesService.listNvrs` | `AbortSignal` opcional | `NvrOption[]` (fallback `[]` si falla) |

---

## 5. Flujos de Usuario y Uso de Mapbox 3D / Widgets

1. **Lista y acciones rápidas (`SitesPage` + `SiteInlineName`):**
   - El panel izquierdo filtra por `id`, `name` o `empresa` y conserva botones hermanos sin anidamiento interactivo (`<button>` de selección separado del lápiz de `SiteInlineName` y del botón `"360"`).
   - `SiteInlineName` confirma con `Enter`, cancela con `Escape` y oculta su botón cuando `disabled` (`!canMutate`).
2. **Cartografía 2D/3D (`SiteMap3D`):**
   - Proyecta cada `SiteZone` mediante `zoneToExtrusionInput` en dos capas `<GeoJsonExtrusionLayer>` diferenciadas:
     - **Activas:** `MODULO` en `#ef4444`, resto en `#3b82f6`, altura `120 m`, opacidad `0.45`.
     - **Inactivas:** `#64748b`, altura `40 m`, opacidad `0.14`.
   - Renderiza `pins` como capa Mapbox `<Source>` + `<Layer type="circle">` en `#fbbf24` (radio `7`, borde blanco `#ffffff`).
   - Ejecuta `fitBounds` automáticamente vía `computeZonesBounds(zones)` al cambiar `siteId` o completar la carga inicial de zonas.
   - Al hacer clic sobre una zona del mapa (cuando `canMutate` es `true`), `queryRenderedFeatures` identifica la zona y dispara `onToggleZone(zoneId)`.
3. **Configuración y Trazabilidad (`SiteEditor` + `SiteProvenanceModal`):**
   - `SiteEditor` sincroniza el borrador desde `SiteDetail`, permite alternar categorías y zonas, estimar radar, asociar `nvr_id`, definir `pre_s`/`post_s`, gestionar canales (`+ Canal`, eliminar, zonas por canal, `default`) y guardar cambios.
   - `SiteProvenanceModal` consulta bajo demanda `GET /sites/:id/provenance` al abrir el `Modal` y renderiza el flujo `FUENTE → RÉPLICA LOCAL → VISTA` junto con `DataTableWidget` para los sensores reportantes.

---

## 6. Pruebas y Casos Borde Cubiertos

Ejecución aislada: `bunx vitest run src/features/sites`

- `sitesService.test.ts` (10 tests):
  - Keys canónicas (`SITES_QUERY_KEY`, `siteDetailKey`, `siteProvenanceKey`, `NVRS_QUERY_KEY`).
  - Ordenamiento descendente por `tracks_24h ?? 0`, propagación de `AbortSignal`, endpoints CRUD, `estimateRadar`, `getProvenance`, fallback silencioso `[]` ante fallo en `/nvrs`, flags `enabled` de `useSiteDetail`/`useSiteProvenance` e invalidación esperada (`SITES_QUERY_KEY`, `siteDetailKey(siteId)`, `siteProvenanceKey(siteId)` con `await invalidateQueries`) en mutaciones.
- `SitesPage.test.tsx` (6 tests de integración):
  - Listado, filtrado por empresa, ausencia de botones anidados, navegación a `/360?site=202` y edición inline con `Escape`/`Enter`.
  - Carga de `SiteEditor`, `fitBounds` automático, extrusión 3D diferenciada (`#ef4444` 120 m / `#3b82f6` 120 m / `#64748b` 40 m), capa de pines (`#fbbf24`, radio `7`), toggle `Modo 3D` ↔ `Modo 2D`, clic en zona del mapa, adición de canal y guardado `PUT /sites/:id`.
  - Estimación de radar (`POST /sites/:id/estimate-radar`) con notificación toast y apertura de `SiteProvenanceModal` mostrando `FUENTE`, `RÉPLICA LOCAL`, `VISTA` y tabla de sensores.
  - Modo `isReadOnly` (`canMutate: false`): oculta botón de renombrado inline, deshabilita botones/controles de escritura e ignora clics de mutación en el mapa.
  - Preservación de nodo DOM y foco al editar el número de un canal en `SiteEditor`.
  - Persistencia del `<input>` inline de `SiteInlineName` con el borrador intacto y toast de error cuando `sitesService.rename` rechaza.
