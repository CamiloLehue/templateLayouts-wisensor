# Feature `cases` — Casos Forenses, Custodia y Búsqueda Global

> Documentación específica del módulo `src/features/cases/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `cases` gestiona expedientes forenses completos (`/casos`) junto con el modal de vinculación desde Revisión (`AddToCaseModal`):
- Listado filtrable por estado, creación/edición con selector multi-centro y preservación de ventana radar, y buscador global multi-colección (`GET /search`).
- Pestaña **Elementos:** subida múltiple de archivos o carpetas (`webkitdirectory`) con cálculo SHA-256 en servidor, filtros por tipo, notas, agregado manual de tracks y visor lateral (`CaseItemViewer`) con reproductor YOLO (`VideoAnalysisPanel`), audio, imágenes, PDF y texto extraído.
- Pestaña **Línea de tiempo:** reconstrucción SVG de 5 carriles (`elementos`, `radar`, `alertas`, `video`, `videoanalitica`) con zoom y enlaces a `/revision?track=...`.
- Pestaña **Cadena de custodia:** log inmutable SHA-256 encadenado y verificación criptográfica en vivo (`POST /cases/{cid}/verify`).
- Pestaña **Informe:** generación y descarga del expediente PDF forense (`POST /cases/{cid}/report`).

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/cases/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Cases.jsx` (626 líneas) | `pages/CasesPage.tsx` + `CaseFormModal`, `CaseItemsTab`, `CaseItemViewer`, `CaseTimelineTab`, `CaseCustodyTab`, `CaseReportTab` | Descompuesto por responsabilidad usando `DataTableWidget`, `@/components/ui`, `useToast`, `usePermissions` y `useSearchParams` (`?id=`). |
| `AddToCase` en `Review.jsx` | `components/AddToCaseModal.tsx` | Conectado en `ReviewPage.tsx` mediante `onOpenAddToCase` individual y acción en lote `Agregar a caso`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/cases/
├── types/cases.types.ts
├── libs/caseFormat.ts
├── services/cases.service.ts
├── hooks/useCases.ts
├── components/
│   ├── AddToCaseModal.tsx
│   ├── CaseFormModal.tsx
│   ├── CaseItemViewer.tsx
│   ├── CaseItemsTab.tsx
│   ├── CaseTimelineTab.tsx
│   ├── CaseCustodyTab.tsx
│   └── CaseReportTab.tsx
├── pages/CasesPage.tsx
├── __tests__/
│   ├── casesService.test.ts
│   └── CasesPage.test.tsx
├── index.ts
└── README.md
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Uso |
|---|---|---|---|
| `GET` / `GET` | `/cases`, `/search` | `casesService.list`, `search` | Listado y búsqueda de texto completo |
| `POST` / `PUT` / `DELETE` | `/cases`, `/cases/{id}` | `useCaseListActions` / `useCaseDetailActions` | Alta, edición de estado/centros y baja admin |
| `POST` | `/cases/{id}/files`, `/notes`, `/tracks` | `casesService.uploadFile`, `addNote`, `addTracks` | Subida multipart y anexado de trazas radar |
| `PUT` / `DELETE` | `/cases/{id}/items/{iid}` | `updateItem`, `removeItem` | Anotación y retiro auditado en custodia |
| `GET` | `/cases/{id}/items/{iid}/file`, `/text` | `buildCaseItemFileUrl`, `getItemText` | Previsualización multimedia y extracción textual |
| `GET` / `POST` | `/cases/{id}/timeline`, `/custody`, `/verify`, `/report` | `useCaseTimeline`, `useCaseCustody`, `verifyCase`, `downloadCasePdf` | Línea temporal, verificación de integridad y dossier PDF |

---

## 5. Flujos de Usuario

1. Desde `/revision`, el analista puede vincular el track actual o un lote completo mediante `AddToCaseModal`.
2. Dentro de `/casos?id={id}`, los casos cerrados o archivados bloquean altas/modificaciones en la UI respetando la integridad del expediente.

---

## 6. Pruebas y Casos Borde Cubiertos

- [casesService.test.ts](src/features/cases/__tests__/casesService.test.ts): contratos `/cases*` y `/search`, subida `FormData` e invalidación esperada de lista, detalle, timeline y custodia.
- [CasesPage.test.tsx](src/features/cases/__tests__/CasesPage.test.tsx): listado, búsqueda global `/search`, creación de caso, detalle con `<VideoAnalysisPanel />`, línea de tiempo, verificación `ÍNTEGRO`, descarga PDF y `AddToCaseModal`.
