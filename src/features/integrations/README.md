# Feature `integrations` — Administración de NVRs Dahua y Llaves API

> Documentación específica del módulo `src/features/integrations/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `integrations` implementa el panel administrativo `/integraciones` restringido estrictamente al rol `admin`:
- CRUD completo de grabadores **NVR Dahua** (`/nvrs*`) con selección de protocolo descarga (`HTTP loadfile.cgi` o `RTSP ffmpeg`), prueba de conectividad pre-guardado (`POST /nvrs/test`) y en vivo (`POST /nvrs/{id}/test`), detección de desfase horario y grilla de instantáneas por cámara (`/api/nvrs/{id}/snapshot/{ch}`).
- Gestión de llaves de integración externa `/api/v1` (`/apikeys*`) con selección de permisos (`scopes`), exposición única del secreto al momento de creación y botón de copiado rápido, revocación y eliminación.

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend`) | Destino (`analyzer-front/src/features/integrations/`) | Rol / Adaptación |
|---|---|---|
| `src/pages/Integrations.jsx` | `pages/IntegrationsPage.tsx` + `NvrFormModal`, `NvrSnapshotsModal`, `ApiKeysPanel` | Ruta `/integraciones` agregada en `NAVIGATION_DATA` (`id: 11`), protección `isAdmin` en frontend (sin disparar `/nvrs` ni `/apikeys` a no-admins) e invalidación sincronizada con `NVRS_QUERY_KEY` de `sites/`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/integrations/
├── types/integrations.types.ts
├── services/integrations.service.ts
├── hooks/useIntegrations.ts
├── components/
│   ├── NvrFormModal.tsx
│   ├── NvrSnapshotsModal.tsx
│   └── ApiKeysPanel.tsx
├── pages/IntegrationsPage.tsx
├── __tests__/
│   ├── integrationsService.test.ts
│   └── IntegrationsPage.test.tsx
├── index.ts
└── README.md
```

---

## 4. Contratos y Endpoints `/api/*`

| Método | Ruta | Servicio / Hook | Nota |
|---|---|---|---|
| `GET` / `POST` / `PUT` / `DELETE` | `/nvrs`, `/nvrs/{id}` | `integrationsService` / `useNvrActions` | Admin only; invalida también `NVRS_QUERY_KEY` |
| `POST` | `/nvrs/test`, `/nvrs/{id}/test` | `testNvrPayload`, `testNvr` | Valida conexión y descubre canales/desfase |
| `GET` | `/nvrs/{id}/snapshot/{ch}` | `NvrSnapshotsModal` | Vista instantánea de cámaras con fallback |
| `GET` / `POST` / `DELETE` | `/apikeys`, `/apikeys/{id}`, `/apikeys/{id}/revoke` | `useApiKeysList`, `useApiKeyActions` | Llaves `wsa_*` con secreto mostrado una sola vez |

---

## 5. Flujos de Usuario y RBAC

- Usuarios con rol distinto de `admin` ven el banner `<AnalyzerSessionBridge />` y un aviso de acceso restringido sin invocar endpoints administrativos.

---

## 6. Pruebas y Casos Borde Cubiertos

- [integrationsService.test.ts](src/features/integrations/__tests__/integrationsService.test.ts): endpoints `/nvrs*` y `/apikeys*` + invalidación de cachés de `integrations` y `sites`.
- [IntegrationsPage.test.tsx](src/features/integrations/__tests__/IntegrationsPage.test.tsx): bloqueo RBAC no-admin (no consulta `/apikeys`), apertura de modal de cámaras y creación de llave mostrando secreto único.
