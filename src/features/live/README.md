# Feature `live` — Operación en Tiempo Real y Alertas por Comportamiento

> Documentación específica del módulo `src/features/live/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `live` implementa el centro de monitoreo en tiempo real (`/live`) del analizador de tracks:
- Supervisa la replicación de radares en vivo, estado por sitio (`en_vivo`, `retrasado`, `detenido`, `sin_datos`), retraso en segundos y salud del motor evaluador de reglas.
- Renderiza zonas vigentes 3D, recorridos en vivo dentro del recuadro visible del mapa y reproducción temporal continua sobre Mapbox GL 3D (`LiveTracksLayer3D` con actualización GPU vía `GeoJSONSource.setData()`).
- Permite inspeccionar el detalle por sitio (`LiveSitePanel`) con mapa de calor GPU (`HeatmapLayer`), actividad por minuto en Recharts, alertas del sitio y feed de últimos tracks cerrados.
- Gestiona alertas por comportamiento (`AlertsTab`, `AlertCard`, `AlertRuleModal`) con simulación sobre datos históricos (`/alerts/test`), reconocimiento individual/masivo y avisos sonoros Web Audio.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/live/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Live.jsx` | `pages/Live.tsx` | Reemplaza Leaflet y ECharts por `BaseMap` 3D (`react-map-gl` + Mapbox GL), `LiveActivityChart` (Recharts), `SiteInlineName`, `SiteProvenanceModal`, `?site=` / `?tab=` en URL y conserva `TopBar` con chips de estado interactivos. |
| `src/components/LiveSite.jsx` | `components/LiveSitePanel.tsx` | Panel por sitio en Mapbox 3D (`GeoJsonExtrusionLayer`, `HeatmapLayer`, `TrackPath3DLayer`, `LiveTracksLayer3D`), ventanas `5/10/30/60 min`, pausa/reanudar y enlaces directos a `/revision?track=...`. |
| `src/components/LiveTracks.jsx` | `components/LiveTracksLayer3D.tsx` + `libs/liveHelpers.ts` (`buildLivePlaybackFeatureCollections`) | Sustituye polilíneas Leaflet por actualización imperativa GPU `mapboxgl.GeoJSONSource.setData()` dentro de `requestAnimationFrame` (~110 ms) con interpolación `[lon, lat]`, `bearing` de rumbo y realce visual de alertas activas. |
| `src/components/Alerts.jsx` | `components/AlertCard.tsx`, `AlertsTab.tsx`, `AlertRuleModal.tsx`, `beepAlert` | Separa tarjeta, pestaña de feed y modal accesible CRUD + dry-run (`/alerts/test`) usando `@/components/ui`, `useToast` y bloqueo por `usePermissions().canMutate`. |
| `api.poll` / timers manuales | `services/live.service.ts` + `hooks/useLive.ts` | Polling cancelable en TanStack Query (`refetchInterval` + `AbortSignal`) vía `analyzerHttp.poll` e invalidación esperada (`return queryClient.invalidateQueries(...)`) en mutaciones. |

---

## 3. Estructura y Archivos Clave

```text
src/features/live/
├── types/
│   └── live.types.ts                # Contratos /live/*, /alerts/*, capa, reloj y estados
├── libs/
│   └── liveHelpers.ts               # Paletas, edades relativas, chips de detalle, interpolación [lon, lat] GPU y beepAlert
├── services/
│   └── live.service.ts              # Cliente tipado (/live/overview, /live/site/{id}, /live/zones, /live/tracks, /alerts/*)
├── hooks/
│   └── useLive.ts                   # Hooks TanStack Query con refetchInterval cancelable y mutaciones protegidas
├── components/
│   ├── LiveTracksLayer3D.tsx        # Capa Mapbox GPU con source.setData() y clics sobre cabezas de track
│   ├── LiveActivityChart.tsx        # Gráfico Recharts ComposedChart (posiciones/min + tracks/min)
│   ├── LiveSitePanel.tsx            # Panel en vivo por sitio (mapa 3D, calor, series, alertas y tracks recientes)
│   ├── AlertCard.tsx                # Tarjeta de evento de alerta con Ver ubicación, Revisar y Reconocer/Descartar
│   ├── AlertsTab.tsx                # Pestaña de alertas (Sin revisar / 6h, sonido Web Audio y Reconocer todas)
│   └── AlertRuleModal.tsx           # Modal CRUD y simulador histórico (/alerts/test) de reglas de comportamiento
├── pages/
│   └── Live.tsx                     # Ruta /live conectada en ConfigServer.tsx (export nombrado LivePage y default)
├── __tests__/
│   ├── liveService.test.ts          # Helpers de interpolación/edad, poll con AbortSignal e invalidación de mutaciones
│   ├── AlertsModule.test.tsx        # AlertCard, AlertsTab, AlertRuleModal (simulación, creación y guard canMutate)
│   └── LivePage.test.tsx            # Integración completa de LivePage, filtros, LiveSitePanel y rutas /360 y /revision
├── index.ts                         # Barril público del feature
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints `/api/*`

Todos los endpoints se consumen con `analyzerHttp` (`/api/*` hacia FastAPI):

| Método | Ruta | Servicio / Hook | Payload / Params | Respuesta |
|---|---|---|---|---|
| `GET` (poll) | `/live/overview` | `liveService.getOverview` / `useLiveOverview` | `AbortSignal` | `LiveOverviewResponse` |
| `GET` (poll) | `/live/site/{site_id}` | `liveService.getSiteDetail` / `useLiveSiteDetail` | `minutes`, `AbortSignal` | `LiveSiteDetailResponse` |
| `GET` (poll) | `/live/zones` | `liveService.getZones` / `useLiveZones` | `AbortSignal` | `LiveZonesResponse` |
| `GET` (poll) | `/live/tracks` | `liveService.getTracks` / `useLiveTracks` | `south, west, north, east, minutes` | `LiveTracksResponse` |
| `GET` | `/alerts/meta` | `liveService.getAlertMeta` / `useAlertMeta` | `AbortSignal` | `AlertMetaResponse` |
| `GET` | `/alerts/rules` | `liveService.listAlertRules` / `useAlertRules` | `AbortSignal` | `AlertRule[]` |
| `POST` | `/alerts/rules` | `liveService.createAlertRule` / `useCreateAlertRule` | `AlertRuleInput` | `AlertRule` |
| `PUT` | `/alerts/rules/{id}` | `liveService.updateAlertRule` / `useUpdateAlertRule` | `AlertRulePatch` | `AlertRule` |
| `DELETE` | `/alerts/rules/{id}` | `liveService.deleteAlertRule` / `useDeleteAlertRule` | — | `{ ok: boolean }` |
| `POST` | `/alerts/test` | `liveService.testAlertRule` / `useTestAlertRule` | `{ rule, hours }` | `AlertTestResponse` |
| `GET` (poll) | `/alerts/events` | `liveService.getAlertEvents` / `useAlertEvents` | `since, status, site_id, limit` | `AlertEventsResponse` |
| `POST` | `/alerts/events/{id}/ack` | `liveService.ackAlertEvent` / `useAckAlertEvent` | `{ status, note? }` | `AlertEvent` |
| `POST` | `/alerts/events/ack-all` | `liveService.ackAllAlerts` / `useAckAllAlerts` | `{ status, site_id? }` | `{ updated: number }` |

---

## 5. Flujos de Usuario y Uso de Mapbox 3D / Widgets

1. **Mapa Táctico Nacional (`/live`):**
   - Muestra marcadores escalados por actividad (`tracks_10m`) y burbujas de alertas activas. Al hacer clic en un sitio, ejecuta `map.flyTo` hacia `[lon, lat]`, sincroniza `?site=` en la URL y despliega `LiveSitePanel`.
   - Al acercar (`zoom >= 10` para zonas 3D y `zoom >= 11` para tracks en tiempo real), activa `GeoJsonExtrusionLayer` y consulta `/live/tracks` por el recuadro visible para animar objetivos en `LiveTracksLayer3D`.
2. **Notificaciones e Inspección de Alertas:**
   - Al detectar nuevos eventos `status === "nueva"` tras la hidratación inicial, emite notificaciones `useToast` y tono `beepAlert` (si `sound` está activado).
   - Desde cada `AlertCard` o desde los marcadores del mapa se puede centrar el mapa, reconocer/descartar (`canMutate`), o saltar a `/revision?track=...`.
3. **Configuración y Simulación de Reglas (`AlertRuleModal`):**
   - Permite crear/editar reglas sobre comportamientos (`ingreso_zona`, `permanencia`, `aproximacion`, `velocidad`, `merodeo`, `detenido`), filtrar por clases, categorías de zona y horario, y previsualizar detecciones históricas sin generar eventos reales.

---

## 6. Pruebas y Casos Borde Cubiertos

Ejecución aislada: `bunx vitest run src/features/live`

- `liveService.test.ts` (4 tests):
  - Formateo de edades relativas (`formatRelativeAgo`) y chips de telemetría (`formatDetailChips`).
  - Interpolación temporal `buildLivePlaybackFeatureCollections` convirtiendo `pts: [lat, lon]` a GeoJSON `[lon, lat]`, filtrando tracks expirados y marcando `isHot` / `bearing`.
  - Uso de `analyzerHttp.poll` con `AbortSignal` para polling silencioso.
  - Esperado de `invalidateQueries` en `useAckAlertEvent`, `useAckAllAlerts`, `useCreateAlertRule`, `useUpdateAlertRule` y `useDeleteAlertRule`.
- `AlertsModule.test.tsx` (3 tests):
  - Acciones de `AlertCard` (`Ver ubicación`, navegación `/revision?track=...`, `Reconocer`).
  - Bloqueo completo de mutaciones en `AlertsTab` y `AlertRuleModal` cuando `canMutate === false`.
  - Flujo de creación y simulación (`/alerts/test` → `createAlertRule`) en `AlertRuleModal`.
- `LivePage.test.tsx` (4 tests):
  - Render de `TopBar` con telemetría real, 5 KPIs, `BaseMap` con `enable3DTerrain`, `LiveActivityChart` y tarjetas de sitios.
  - Filtrado por chips de estado y cambio entre pestañas `Radares` y `Alertas` (incluyendo `?tab=alertas`).
  - Selección de radar con `flyTo([lon, lat])`, montaje de `LiveSitePanel` con `HeatmapLayer`, cambio de ventana (`30 min`), enlace a `/360?site=...&mode=vivo` y salto a `/revision?track=...`.
  - Bloqueo de `Reconocer todas` y apertura de `AlertRuleModal` en modo `lector`.
- `LiveReviewFixes.test.tsx` (4 tests):
  - Registro diferido de `moveend`/`zoomend` e inicial `fitBounds` cuando `BaseMap.onMapRef` resuelve asincrónicamente (`LivePage` y `LiveSitePanel`).
  - Uso exclusivo de tokens Tailwind definidos en `src/index.css` (`brand-200`, sin `brand-400`/`brand-500`) y manejo `try/catch` + `toast.error` + guard `canMutate` en `handleRenameSite`.
  - Resiliencia de `LiveTracksLayer3D` ante `!map.isStyleLoaded()` durante `rAF` y limpieza de `cursor` al desmontar.
