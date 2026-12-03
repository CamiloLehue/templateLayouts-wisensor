# Feature `video-analytics` — Videoanalítica YOLO y Evidencia NVR

> Documentación específica del módulo `src/features/video-analytics/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `video-analytics` implementa el módulo de videoanalítica YOLO (`/videoanalitica`) y exporta los componentes reutilizables de rescate y análisis de video para **Revisión** (`EvidencePanel`) y **Casos Forenses** (`VideoAnalysisPanel`):
- Supervisa estadísticas de inferencia ONNX Runtime (`/vision`), tasa de confirmación contra radar, veredictos (`confirmado`, `otra_clase`, `sin_deteccion`, `objeto_visible`, `consistente_sin_objeto`, `sin_objeto`) y rendimiento CPU (`ms_per_frame`).
- Permite editar parámetros del detector (`fps`, `imgsz`, `conf`, `max_frames`, auto-análisis en NVR y casos) restringido a `isAdmin`.
- Reproduce videos `<video>` con canvas sincronizado (`DetectionPlayer` + `/vision/analyses/{id}/detections`) dibujando cajas normalizadas por cuadro y muestra cuadros clave `/api/vision/keyframe/*`.
- Implementa `<EvidencePanel />` en el slot `renderEvidenceSlot` de `ReviewPage` para solicitar rescates de video NVR (`POST /evidence`), descargar clips (`/evidence/{id}/video`) y reintentar fallidos (`POST /evidence/{id}/retry`).

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/video-analytics/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Vision.jsx` | `pages/VisionPage.tsx` | Ruta `/videoanalitica` conectada en `NAVIGATION_DATA_HEADER` (`id: 6`), con `<AnalyzerSessionBridge />`, `DataTableWidget` y `<Modal>` `@/components/ui`. |
| `src/components/VideoAnalysis.jsx` | `components/DetectionPlayer.tsx`, `VideoAnalysisPanel.tsx`, `VerdictBadge.tsx`, `libs/visionMeta.ts` | Separación limpia de badge/metadatos, reproductor `<canvas>` con `requestAnimationFrame` y panel compartido con `cases/`. |
| `Evidence` en `Review.jsx` | `components/EvidencePanel.tsx` | Conectado en `ReviewPage.tsx` vía `renderEvidenceSlot`, con guardia `canMutate` y descarga autenticada (`downloadBlob`). |

---

## 3. Estructura y Archivos Clave

```text
src/features/video-analytics/
├── types/vision.types.ts
├── libs/visionMeta.ts
├── services/vision.service.ts
├── hooks/useVision.ts
├── components/
│   ├── VerdictBadge.tsx
│   ├── DetectionPlayer.tsx
│   ├── VideoAnalysisPanel.tsx
│   └── EvidencePanel.tsx
├── pages/VisionPage.tsx
├── __tests__/
│   ├── visionService.test.ts
│   └── VisionPage.test.tsx
├── index.ts
└── README.md
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Payload / Params |
|---|---|---|---|
| `GET` | `/vision` | `visionService.getStatus` / `useVisionOverview` | polling `4 s` si `pending > 0` |
| `PUT` | `/vision` | `visionService.saveConfig` / `useSaveVisionConfig` | `VisionConfig` (`admin`) |
| `GET` | `/vision/analyses` | `visionService.listAnalyses` / `useVisionAnalyses` | `source_type, source_id, track_key, case_id` |
| `POST` | `/vision/analyze` | `visionService.analyzeVideo` / `useAnalyzeVideo` | `{ source_type, source_id, force }` |
| `GET` | `/vision/analyses/{id}/detections` | `visionService.getDetections` / `useVisionDetections` | Cajas `[t, cls, conf, x1, y1, x2, y2]` |
| `POST` | `/evidence` | `visionService.requestEvidence` / `useEvidenceActions` | `{ track_key, pre_s, post_s }` |
| `POST` | `/evidence/{id}/retry` | `visionService.retryEvidence` / `useEvidenceActions` | Reencola descarga NVR |
| `GET` | `/evidence/{id}/video` | `visionService.downloadEvidenceVideo` | Descarga autenticada (`downloadBlob`) |

---

## 5. Flujos de Usuario y Widgets

1. **`/videoanalitica`:** KPIs, distribución de veredictos, ficha ONNX + formulario admin y tabla histórica con apertura de reproductor YOLO + salto directo a `/revision?track=...` y `/casos?id=...`.
2. **Slot embebido en `/revision`:** Solicita clips antes/después del NVR asignado al sitio, muestra miniaturas y permite abrir YOLO o descargar el MP4.

---

## 6. Pruebas y Casos Borde Cubiertos

- [visionService.test.ts](src/features/video-analytics/__tests__/visionService.test.ts): endpoints `/vision*` y `/evidence*` + `await invalidateQueries` en mutaciones.
- [VisionPage.test.tsx](src/features/video-analytics/__tests__/VisionPage.test.tsx): KPIs, bloqueo de edición YOLO para no-admin, navegación a `/revision`, rescate NVR e invocación de modal YOLO desde `EvidencePanel`.
