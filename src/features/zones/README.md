# Feature `zones` — Zonas Geográficas y Cartografía 2D/3D

> Documentación específica del módulo `src/features/zones/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `zones` gestiona el ciclo completo de **zonas geográficas** (polígonos, círculos geodésicos y corredores con ancho lateral) usadas como regiones de interés en el analizador de tracks.

Sus responsabilidades concretas son:
- Listar, filtrar multi-término (`zoneMatches`), crear por dibujo interactivo, editar, eliminar individualmente o en lote e importar/exportar GeoJSON.
- Proyectar cualquier geometría de zona (`Polygon`, `MultiPolygon`, `Point + radius_m`, `LineString / MultiLineString + buffer_m`) hacia `GeoJsonExtrusionLayer` para visualización 2D/3D en Mapbox GL.
- Respetar el control de permisos (`usePermissions()`): los usuarios con rol de solo lectura (`isReadOnly: true`, `canMutate: false`) pueden consultar, filtrar y exportar zonas sin ejecutar mutaciones.

*(Integración Fase 7 completada: el botón `"Desde dataset / tabla"` abre `ZonesFromDatasetModal` conectado a `/zones/detect/{dataset}` y `/zones/from-dataset`.)*

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/zones/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Zones.jsx` | `pages/ZonesPage.tsx` + `components/ZoneEditorCard.tsx` + `components/ZoneImportModal.tsx` | Migra la gestión CRUD, filtrado, edición rápida e importación/exportación a TypeScript + TanStack Query + `@/components/ui` + `usePermissions` + `useToast`. |
| `src/components/MapView.jsx` (`ZoneLayer`, `zoneBounds`, `zoneMatches`, `circlePolygon`, `corridorPolygon`, `visibleColor`) | `libs/zoneGeometry.ts` + `components/ZoneMap3D.tsx` | Reemplaza Leaflet por `BaseMap` (`react-map-gl` + Mapbox GL) con extrusión 3D (`GeoJsonExtrusionLayer`), borrador en vivo (`Source`/`Layer`), `fitBounds` y selección vía `queryRenderedFeatures`. |
| `api.get/post/put/del/upload("/zones*")` | `services/zones.service.ts` + `hooks/useZones.ts` | Encapsula `/zones*` sobre `analyzerHttp` con tipado estricto e invalidación automática de `ZONES_QUERY_KEY`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/zones/
├── types/
│   └── zone.types.ts              # Zone, ZoneKind, ZoneGeometry, ZoneProperties, ZoneCreateInput, ZoneUpdateInput, ZonesBulkDeleteResult, ZonesImportResult
├── libs/
│   └── zoneGeometry.ts            # zoneMatches, visibleZoneColor, circleToPolygon, corridorToPolygon, zoneToExtrusionInput, computeZonesBounds, formatZoneKindLabel
├── services/
│   └── zones.service.ts           # ZONES_QUERY_KEY y cliente HTTP zonesService (/zones*)
├── hooks/
│   └── useZones.ts                # Hooks TanStack Query (useZonesList, useCreateZone, useUpdateZone, useDeleteZone, useBulkDeleteZones, useImportZonesFile, useImportZonesJson, useExportZones)
├── components/
│   ├── ZoneMap3D.tsx              # Mapa Mapbox 2D/3D con toggle, borrador en vivo, fitBounds y selección por queryRenderedFeatures
│   ├── ZoneImportModal.tsx        # Modal accesible para pegar GeoJSON con validación inline
│   └── ZoneEditorCard.tsx         # Edición de nombre, color, radio/ancho y vista previa GeoJSON
├── pages/
│   └── ZonesPage.tsx              # Pantalla completa de gestión de zonas
├── __tests__/
│   ├── zoneGeometry.test.ts       # Pruebas puras de geometría geodésica, bounds y filtrado
│   ├── zonesService.test.ts       # Pruebas del servicio HTTP y hooks TanStack Query
│   └── ZonesPage.test.tsx         # Pruebas de integración de ZonesPage, ZoneMap3D, ZoneImportModal, ZoneEditorCard y permisos
├── index.ts                       # Barril público del feature
└── README.md                      # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

Todos los endpoints se consumen mediante `analyzerHttp` bajo `/api/*` hacia el backend FastAPI (`analyzer/backend :8090`):

| Método | Ruta (`analyzerHttp`) | Hook / Servicio | Payload / Query | Respuesta |
|---|---|---|---|---|
| `GET` | `/zones` | `useZonesList` / `zonesService.list(signal)` | `AbortSignal` opcional | `Zone[]` |
| `POST` | `/zones` | `useCreateZone` / `zonesService.create` | `ZoneCreateInput` | `Zone` |
| `PUT` | `/zones/:id` | `useUpdateZone` / `zonesService.update` | `ZoneUpdateInput` | `Zone` |
| `DELETE` | `/zones/:id` | `useDeleteZone` / `zonesService.remove` | — | `{ ok: boolean }` |
| `POST` | `/zones/bulk-delete` | `useBulkDeleteZones` / `zonesService.bulkDelete` | `{ ids: string[] }` | `ZonesBulkDeleteResult` |
| `POST` | `/zones/import` | `useImportZonesFile` / `zonesService.importFile` | `FormData(file)` + `?replace=true` opcional | `ZonesImportResult` |
| `POST` | `/zones/import-json` | `useImportZonesJson` / `zonesService.importJson` | `{ geojson, replace }` | `ZonesImportResult` |
| `GET` | `/zones/export` | `useExportZones` / `zonesService.exportGeoJson` | — | `GeoJSON.FeatureCollection` (descarga `zonas.geojson`) |

---

## 5. Flujos de Usuario y Uso de Mapbox 3D

1. **Visualización 2D / 3D y selección en mapa (`ZoneMap3D`):**
   - Cada zona se convierte mediante `zoneToExtrusionInput` a polígono/multipolígono (altura `180 m` si coincide con `selectedId`, `110 m` en caso contrario) y se renderiza con `<GeoJsonExtrusionLayer extrude={is3D} opacity={0.42} />`.
   - El control superior izquierdo alterna entre `Modo 3D` (`enable3DTerrain={true}` + `fill-extrusion`) y `Modo 2D` (`fill`) y muestra el contador de zonas renderizadas.
   - Con `drawMode === null`, un clic en el mapa ejecuta `queryRenderedFeatures` sobre las capas `zones-extrusion-layer` y `zones-extrusion-layer-outline` para seleccionar la zona, y `computeZonesBounds` dispara `fitBounds` al cambiar `selectedId` o `fitKey`.
2. **Dibujo interactivo (`polygon`, `circle`, `corridor`):**
   - Al activar un modo de dibujo (cuando `canMutate` es `true`), el cursor pasa a `crosshair` y los clics en el mapa registran vértices `{ lat, lon }`.
   - `ZoneMap3D` previsualiza el borrador en tiempo real mediante fuentes y capas GeoJSON dedicadas: vértices (`circle`), aristas (`line`) y área (`fill` + contorno usando `circleToPolygon` o `corridorToPolygon`).
   - `Guardar zona` se habilita únicamente con nombre válido y puntos suficientes (`>= 3` polígono, `=== 1` círculo, `>= 2` corredor).
3. **Importación, exportación y edición rápida:**
   - `"Importar GeoJSON"` sube archivos `.json`/`.geojson` vía `FormData`; `"Pegar JSON"` abre `ZoneImportModal`, valida sintaxis JSON inline con `<Alert variant="error">` antes de invocar `importJson` y cierra solo al completar con éxito.
   - `"Exportar JSON"` descarga `zonas.geojson`.
   - Al seleccionar una zona se muestra `ZoneEditorCard` con edición de nombre, color, radio/ancho y previsualización GeoJSON.

---

## 6. Pruebas y Casos Borde Cubiertos

Ejecución aislada: `bunx vitest run src/features/zones`

- `zoneGeometry.test.ts` (18 tests):
  - Coincidencia multi-término case-insensitive (`zoneMatches`) incluyendo propiedades indefinidas.
  - Ajuste de luminancia (`visibleZoneColor`), aproximación geodésica (`circleToPolygon`), buffer de corredores (`corridorToPolygon`), extrusión (`zoneToExtrusionInput`) y cálculo de límites (`computeZonesBounds`).
- `zonesService.test.ts` (13 tests):
  - Codificación de IDs en URL (`encodeURIComponent`), subida `FormData`, descarga `zonas.geojson` con `URL.createObjectURL`/`revokeObjectURL` y espera explícita de `invalidateQueries` sobre `ZONES_QUERY_KEY` antes de resolver `mutateAsync`.
- `ZonesPage.test.tsx` (9 tests):
  - Listado, filtrado multi-término y eliminación masiva de zonas filtradas tras confirmación (`window.confirm`), verificando también que `"Desde dataset / tabla"` permanezca deshabilitado con su `title` de Fase 7.
  - Creación de zona tipo `circle` (1 punto) y tipo `polygon` (habilitado desde 3 puntos con cierre automático de anillo) invocando `zonesService.create`.
  - Bloqueo completo de controles mutantes cuando `usePermissions()` retorna `{ isReadOnly: true, canMutate: false }`.
  - Validación de JSON inválido en `ZoneImportModal` (muestra `Alert` sin cerrar modal ni llamar `importJson`) y flujo exitoso con JSON válido.
  - Toggle 3D/2D en `ZoneMap3D`, selección por clic mediante `queryRenderedFeatures`, ejecución de `fitBounds` y actualización de atributos desde `ZoneEditorCard`.
  - `fitBounds` automático único cuando el listado inicial vacío recibe zonas, sin reencuadrar ante ediciones posteriores de propiedades.
  - Botones hermanos de selección y eliminación en la lista de zonas sin elementos interactivos anidados.
  - Acotación a `>= 0` (`0`) de valores negativos de `radius_m` y `buffer_m` al enviar `ZoneEditorCard`.
