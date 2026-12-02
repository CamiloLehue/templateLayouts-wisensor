# Feature `auth` — Sesión Dual, Puente 401 y Permisos

> Documentación específica del módulo `src/features/auth/` conforme a la plantilla obligatoria en [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Propósito y Alcance

El feature `auth` resuelve la convivencia entre el sistema de autenticación corporativo del template (**BetterAuth** contra `analyzer-back` en `:8000`) y la autenticación operativa del **backend analizador FastAPI** (`analyzer/backend` en `:8090`, cookie `nx_session`) sin modificar archivos protegidos por `.templatelock` (`libs/better-auth/`, `src/layouts/`).

Sus responsabilidades concretas son:
- Unificar la lectura de identidad (`betterUser` y `analyzerUser`) y el cierre coordinado de ambas sesiones (`signOut`).
- Evitar llamadas innecesarias a `GET /api/auth/me` mientras el usuario opera únicamente con BetterAuth (`checkAnalyzerSession?: boolean`, `false` por defecto).
- Proveer un **puente `401`** reactivo: cuando una petición de dominio al analizador `:8090` responde `401` (vía `onUnauthorized` en `analyzerHttp`), se activa `analyzerSessionRequired` y el modal `AnalyzerSessionModal` permite autenticar en `:8090` sin perder el contexto ni la sesión BetterAuth.
- Resolver permisos efectivos (`resolvePermissions` / `usePermissions`) combinando roles de ambos backends con salvaguarda de solo lectura.

*(Nota: el enrolamiento biométrico de rostro/voz permanece fuera de alcance de Fase 1; `AnalyzerUser` ya contempla los flags opcionales `face_enrolled` y `voice_enrolled`.)*

---

## 2. Analogía Origen → Destino

| Origen (`analyzer/frontend` + `analyzer-back`) | Destino (`analyzer-front/src/features/auth/`) | Rol / Adaptación |
|---|---|---|
| `analyzer/frontend/src/auth/Login.jsx` (`PasswordForm` → `api.post("/auth/login", ...)`) | `services/auth.service.ts` + `components/AnalyzerSessionModal.tsx` | Reemplaza el login bloqueante inicial por un cliente tipado (`authService`) y un modal puente disparado ante `401` o solicitud explícita. |
| `libs/better-auth` (`useBetterSession`, `useBetterAuth`) conectado a `analyzer-back` | `hooks/useAuthSession.ts` | Orquesta la sesión primaria BetterAuth con la sesión secundaria `:8090` vía TanStack Query (`ANALYZER_AUTH_QUERY_KEY`). |
| Validación de roles dispersa (`superadmin`/`admin`/`cliente` vs `admin`/`operador`/`lector`) | `types/auth.types.ts` + `resolvePermissions` + `hooks/usePermissions.ts` | Centraliza la resolución determinista de `AuthPermissions` con salvaguarda para `"lector"`. |

---

## 3. Estructura y Archivos Clave

```text
src/features/auth/
├── types/
│   └── auth.types.ts                # BetterAuthRole, AnalyzerBackendRole, AppRole, BetterAuthExtendedUser, AnalyzerUser, AuthPermissions, AnalyzerLoginPayload
├── services/
│   └── auth.service.ts              # ANALYZER_AUTH_QUERY_KEY, authService (me, login, logout), resolvePermissions
├── hooks/
│   ├── analyzerSessionStore.ts      # Store compartido (useSyncExternalStore) con suscripción ref-counted a onUnauthorized
│   ├── useAuthSession.ts            # Coordina BetterAuth + query :8090 + store 401 + loginAnalyzer + signOut
│   └── usePermissions.ts            # Memoriza resolvePermissions(betterUser, analyzerUser) sin re-renderizar por 401
├── components/
│   └── AnalyzerSessionModal.tsx     # Modal puente (Modal/Input/Label/Button/Alert + useToast) para autenticar :8090
├── __tests__/
│   ├── authService.test.ts          # Pruebas unitarias de authService y resolvePermissions
│   ├── useAuthSession.test.tsx      # Pruebas de useAuthSession, onUnauthorized bridge y usePermissions
│   └── AnalyzerSessionModal.test.tsx # Pruebas de validación inline, submit, cache TanStack Query y errores
├── index.ts                         # Barril público del feature
└── README.md                        # Este documento
```

---

## 4. Contratos y Endpoints

### 4.1 Endpoints BetterAuth (`analyzer-back :8000`, consumidos indirectamente por `@/libs/better-auth`)

| Método | Ruta | Uso | Observaciones |
|---|---|---|---|
| `POST` | `/api/auth/sign-in/email` | Inicio de sesión principal | `authClient` (`Lock`) inyecta `service_code` y almacena `session.token` en `localStorage.auth_token`. |
| `GET` | `/api/auth/get-session` | Restauración / lectura de sesión | Usa cookie o `Authorization: Bearer <token>`. |
| `POST` | `/api/auth/sign-out` | Cierre de sesión principal | Invocado al final de `useAuthSession().signOut()`. |

### 4.2 Endpoints Analizador (`analyzer/backend :8090`, vía `analyzerHttp` bajo `/api/*`)

| Método | Ruta (`analyzerHttp` → proxy) | Request / Query | Response |
|---|---|---|---|
| `GET` | `/auth/me` → `/api/auth/me` | `signal?: AbortSignal` | `{ user: AnalyzerUser }` |
| `POST` | `/auth/login` → `/api/auth/login` | `AnalyzerLoginPayload` (`{ email, password }`) | `{ user: AnalyzerUser }` + cookie `nx_session` (`HttpOnly`, `SameSite=lax`) |
| `POST` | `/auth/logout` → `/api/auth/logout` | `{}` | `{ ok: true }` + borra cookie `nx_session` |

### 4.3 Reglas de Permisos (`resolvePermissions`)

1. Sin `betterUser` ni `analyzerUser` → `role: null`, `isSuperAdmin: false`, `isAdmin: false`, `isReadOnly: false`, `canMutate: false`.
2. **Salvaguarda de solo lectura:** si `analyzerUser?.role === "lector"`, prevalece `role: "lector"`, `isReadOnly: true`, `canMutate: false`, `isAdmin: false`, `isSuperAdmin: false`, incluso si el usuario BetterAuth es `superadmin`.
3. `isSuperAdmin`: `betterUser?.role === "superadmin" || betterUser?.is_superuser === true || betterUser?.type_client === 3`.
4. `isAdmin`: `isSuperAdmin || betterUser?.role === "admin" || betterUser?.type_client === 2 || analyzerUser?.role === "admin"`.
5. `role`: `analyzerUser?.role ?? betterUser?.role ?? (isSuperAdmin ? "superadmin" : isAdmin ? "admin" : "cliente")`.
6. `isReadOnly`: `role === "lector"` y `!isAdmin`. `canMutate`: `Boolean(betterUser || analyzerUser) && !isReadOnly`.

---

## 5. Flujos de Usuario y Puente `401`

*(Este feature no renderiza Mapbox 3D ni widgets de gráficos; actúa como capa transversal de sesión sobre `Modal`, `Alert`, `Input`, `Label`, `Button` y `useToast`.)*

```text
1. Sesión primaria (BetterAuth :8000)
   Usuario autenticado ─► useAuthSession()
     ├── checkAnalyzerSession: false (default) ─► NO consulta /api/auth/me
     └── checkAnalyzerSession: true            ─► GET /api/auth/me (retry: false)

2. Puente 401 en operación del analizador (:8090)
   Petición no-/auth/* ─► HTTP 401 ─► analyzerHttp.onUnauthorized()
     └─► useAuthSession marca analyzerSessionRequired = true
     └─► UI abre <AnalyzerSessionModal open={analyzerSessionRequired} defaultEmail={betterUser?.email} />
     └─► Submit válido ─► POST /api/auth/login ─► actualiza cache ANALYZER_AUTH_QUERY_KEY
                       ─► limpia password, muestra toast.success, onAuthenticated?.(user), onClose()

3. Cierre coordinado
   signOut() ─► POST /api/auth/logout (best-effort)
             ─► removeQueries(ANALYZER_AUTH_QUERY_KEY)
             ─► analyzerSessionRequired = false
             ─► betterAuth.signOut()
```

---

## 6. Pruebas, Casos Borde y Notas de Auditoría

### 6.1 Cobertura de pruebas (`bunx vitest run src/features/auth`)
- `authService.test.ts` (11 tests): verifica `ANALYZER_AUTH_QUERY_KEY`, llamadas `me` (con `AbortSignal`), `login`, `logout`, y todas las combinaciones de `resolvePermissions` (sin sesión, salvaguarda `"lector"` sobre `"superadmin"`, flags `is_superuser` / `type_client`, precedencia `"operador"` sobre `"cliente"`, fallback `"cliente"`).
- `useAuthSession.test.tsx` (8 tests): valida omisión de `/auth/me` por defecto, disparo cuando `checkAnalyzerSession: true` + `isAuthenticated: true`, suscripción ref-counted/limpieza de `onUnauthorized`, sincronización multi-consumidor sin re-renderizar `usePermissions`, mutación `loginAnalyzer` con actualización de caché, `signOut` resiliente ante fallo de red en `/auth/logout`, y cálculo en `usePermissions`.
- `AnalyzerSessionModal.test.tsx` (7 tests): valida renderizado condicional, sincronización de `defaultEmail` sin sobrescribir edición manual, limpieza de `password`/`errorMessage` al reabrir (`open: false -> true`), bloqueo de cierre mientras el login está en vuelo, validación inline en `<Alert variant="error">` ante campos vacíos, envío con `email.trim()`, limpieza de `password`, toast de éxito, callbacks y manejo de `AnalyzerHttpError` sin cerrar el modal.

### 6.2 Nota de Auditoría sobre `analyzer-back` (`Auth.py`)
Durante el relevamiento de contratos en `analyzer_pro/analyzer-back/app/routes/Auth.py` (fuera de nuestro alcance de modificación) se observaron dos comportamientos a considerar en despliegues productivos:
- **Fallback de desarrollo en perfil/servicios (`Auth.py` líneas 437 y 523):** tanto `get_user_profile` (línea 437) como `get_user_services` (línea 523) consultan y retornan el primer usuario activo de la base de datos cuando `get_current_user_from_request` devuelve `None`. El frontend no debe asumir que una respuesta `200` en esos endpoints garantiza token válido en entornos con ese fallback activo.
- **Cookies no `HttpOnly` en BetterAuth (`Auth.py` líneas 224 y 366):** `analyzer-back` emite su cookie de sesión con `httponly=False` (a diferencia de `nx_session` en `analyzer/backend/app/routers/auth.py`, que usa `httponly=True`). Por ello `analyzer-front` mantiene ambos dominios desacoplados y evita compartir el token BetterAuth como credencial del analizador `:8090` sin pasar por `/api/auth/login`.
