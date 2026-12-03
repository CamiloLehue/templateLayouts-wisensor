# Feature `profile` — Perfil, Biometría Facial/Voz, Seguridad Admin y PWA

> Documentación específica del módulo `src/features/profile/` conforme a [docs/DOCUMENTACION_GLOBAL.md](file:///Users/roco/Desktop/SystemsAST/analyzer_pro/analyzer-front/docs/DOCUMENTACION_GLOBAL.md).

---

## 1. Auditoría de Plantilla e Integración

Antes de construir el módulo se auditaron `src/template/user-profile/`, `src/template/admin/` y `src/template/config/menuConfig.ts`:
- El menú de usuario del Header (`Lock`) navega a `/template/perfil` (`Mi Perfil`) y `/template/configuracion` (`Configuración`).
- En `ConfigServer.tsx`, ambas rutas ahora apuntan a `ProfilePage` (`src/features/profile/pages/ProfilePage.tsx`), conservando `<UserProfilePanel />` de `@/template/user-profile` embebido en la pestaña **Empresa y servicios** mientras expone la funcionalidad completa del backend analizador (`:8090`).

---

## 2. Capacidades Implementadas

1. **Biometría facial y vocal en navegador (`services/biometrics.ts`, `hooks/useBiometricCapture.ts`, `BiometricEnrollCard`):**
   - Carga diferida (`dynamic import`) de `@vladmandic/face-api` (`webgl` → `cpu`) con modelos locales en `public/models/`.
   - Detección de rostro (128 floats) + apertura bucal (`MAR`, vivacidad), análisis espectral de voz MFCC + pitch en tiempo real (`VoiceScope` canvas), Web Speech API opcional (`SpeechRecognition` / `SpeechSynthesis`) y registro en `/auth/enroll/face`, `/auth/enroll/voice` y `/auth/verify-sample`.
2. **Cuenta y dispositivos confiables (`AccountAndDevicesTab`):**
   - Edición de nombre de saludo (`/auth/me`), cambio de contraseña (`/auth/password`) y administración de dispositivos vinculados (`/auth/devices*` + `localStorage("nx_device_token")`).
3. **Administración de seguridad (`SecurityAdminTab`, solo `role === "admin"`):**
   - Alta/edición/desactivación de usuarios (`/auth/users*`), borrado de biometría de terceros, ajuste de umbrales biométricos (`/auth/thresholds`) y bitácora de accesos (`/auth/log`).
4. **PWA (`public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, `services/pwa.ts`, `InstallPromptBanner`):**
   - Service worker registrado automáticamente en contexto seguro y banner de instalación multiplataforma (`beforeinstallprompt`, iOS Safari, HTTPS).

---

## 3. Archivos Clave

- `types/profile.types.ts`, `services/profile.service.ts`, `services/biometrics.ts`, `services/pwa.ts`.
- `hooks/useBiometricCapture.ts`, `hooks/useProfile.ts`.
- `components/`: `BioCaptureWidgets`, `BiometricEnrollCard`, `AccountAndDevicesTab`, `SecurityAdminTab`, `InstallPromptBanner`.
- `pages/ProfilePage.tsx`, `__tests__/profileService.test.ts` y `__tests__/ProfilePage.test.tsx`.
