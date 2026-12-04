# UX Simplification, Guided Navigation & API Categorization Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplify `analyzer-front` into an intuitive, task-guided system for technical operators monitoring aquaculture sites against crop theft and curating/exposing the external track-categorization API (`/api/v1/classify`), preserving the existing `src/index.css` color palette.

**Architecture:** Reorganize navigation (`ConfigServer.tsx`, `Sidebar.tsx`, `Header.tsx`) into operational anti-theft views in the header and grouped workflow sections (with a collapsible Advanced Lab group) in the sidebar, add a global `Ctrl/Cmd+K` quick jumper, add shared UX primitives (`WorkflowContextBar`, `HelpHint`, `ConfirmDialog`), surface API/classifier health and next-step guidance on `HomePage`, and add an interactive `/api/v1/classify` sandbox inside `IntegrationsPage` linked to the `Revisión → Verificación → Modelo ML → API` pipeline. Preserve every existing URL path so all deep links continue working without regressions, and keep the exact CSS color tokens in `src/index.css`.

**Tech Stack:** React 19, TypeScript, React Router v7, TanStack Query v5, Tailwind CSS v4 (existing tokens only), Tabler Icons, Vitest + Testing Library.

**Spec:** Approved inline in conversation (2026-12-04): technical operators monitoring aquaculture centers against crop theft + external `/api/v1` track-categorization API; editing `src/layouts/` permitted while preserving existing color scale (`src/index.css`).

## Global Constraints

- **Color Palette Immutable:** Preserve existing semantic tokens (`bg-background`, `bg-foreground`, `text-primary`, `text-secondary`, `bg-contrast`, `text-contrast-100`, `border-border`, `brand-100`, `brand-200`, `accent`) and do NOT invent undefined `brand-300`..`brand-500` tokens or `<section>` cards without `aria-label`.
- **Route Backward-Compatibility:** Every existing route URL (`/`, `/live`, `/panorama`, `/360`, `/casos`, `/revision`, `/videoanalitica`, `/sitios`, `/zonas`, `/repositorio`, `/verificacion-categorias`, `/modelo-ml`, `/workspace`, `/analisis-zonas`, `/tracks`, `/relaciones`, `/informes`, `/integraciones`) MUST remain active and reachable.
- **No Backend Modifications Required:** All features connect to existing `/api/*` and `/api/v1/*` endpoints verified in `analyzer/backend` (note `/api/v1/classify` requires `X-API-Key` header with `read` scope).
- **Testing & Lint:** Every task follows TDD (`RED -> GREEN`), passes `bunx vitest run`, `bunx eslint`, `tsc -p tsconfig.app.json --noEmit` (clean on modified files), and `bunx vite build`.

## Review Focus

- `Sidebar` collapsible `laboratorio` group must auto-open when visiting any lab route (`/workspace`, `/analisis-zonas`, `/tracks`, `/relaciones`) and allow toggling open/closed even when already expanded.
- `QuickCommandModal` (`Ctrl/Cmd+K`) must not hijack keystrokes while typing in `<input>`, `<textarea>`, or `<select>` (unless `Meta+K`/`Ctrl+K`), must handle `sitesService.list` gracefully when unauthenticated (`analyzerSessionRequired`), and must clear stale search query cleanly on reopen.
- `ApiClassifySandbox` must validate empty/invalid JSON or missing `X-API-Key` before calling `/api/v1/classify`, display clear 401/403/409 errors (e.g. invalid key, missing `read` scope, no active ML model), and keep newly generated keys synced from `ApiKeysPanel` without persisting secret keys to `localStorage`.
- `ConfirmDialog` must replace blocking `window.confirm` calls across high-risk mutations without breaking read-only (`canMutate: false`) guards or keyboard `Esc` closing.
- All navigation updates must update `ConfigServer.test.ts` and preserve every existing integration test expectation (deep links `?site=`, `?track=`, `?dataset=`).

---

### Task 1: Reorganize Navigation Architecture & Shell (`ConfigServer`, `Sidebar`, `Header`, `QuickCommandModal`)

- [ ] **Step 1 (RED):** Update `src/config/__tests__/ConfigServer.test.ts` for the reorganized 5-item `NAVIGATION_DATA_HEADER` (`live`, `panorama`, `360`, `casos`, `revision`) and grouped 13-item `NAVIGATION_DATA` (`vigilancia`, `api y modelo`, `centros y datos`, `laboratorio`), plus add tests in `src/components/navigation/__tests__/QuickCommandModal.test.tsx` covering `Ctrl/Cmd+K` open, filtering screens/sites, jumping to `track_key`, and Sidebar `laboratorio` accordion toggle/auto-expand.
- [ ] **Step 2:** Verify tests fail (`bunx vitest run src/config/__tests__/ConfigServer.test.tsx src/components/navigation/__tests__/QuickCommandModal.test.tsx`).
- [ ] **Step 3:** Implement `src/components/navigation/QuickCommandModal.tsx` and update `src/config/ConfigServer.tsx`, `src/layouts/sidebar/Sidebar.tsx`, and `src/layouts/header/Header.tsx` preserving the existing color scale and adding the quick search button (`⌘K`) + accessible tooltips.
- [ ] **Step 4 (GREEN):** Re-run tests + eslint (`vitest run` on those test files + `eslint`).
- [ ] **Step 5:** Commit Task 1.

---

### Task 2: Shared UX Confidence Primitives (`WorkflowContextBar`, `HelpHint`, `ConfirmDialog`)

- [ ] **Step 1 (RED):** Write unit tests in `src/components/ui/__tests__/WorkflowUxPrimitives.test.tsx` verifying `WorkflowContextBar` active step highlighting and `?site=`/`?track=` context links, `HelpHint` accessible toggle/popover, and `ConfirmDialog` confirm/cancel/`Esc`/loading state.
- [ ] **Step 2:** Verify tests fail (`bunx vitest run src/components/ui/__tests__/WorkflowUxPrimitives.test.tsx`).
- [ ] **Step 3:** Create `src/components/ui/WorkflowContextBar.tsx`, `src/components/ui/HelpHint.tsx`, and `src/components/ui/ConfirmDialog.tsx`, and export them from `src/components/ui/index.ts`.
- [ ] **Step 4 (GREEN):** Verify tests + eslint pass cleanly.
- [ ] **Step 5:** Commit Task 2.

---

### Task 3: Operational Mission Home (`HomePage.tsx`) with API/Classifier Health & Guided Next Steps

- [ ] **Step 1 (RED):** Extend `src/features/home/__tests__/HomePage.test.tsx` to assert:
  1. Active ML classifier / API `/v1/classify` status pill renders (`Modelo activo` vs `Sin modelo activo` warning linking to `/modelo-ml`).
  2. Dynamic "Siguientes pasos recomendados" card guides operators based on replica status, unreviewed alerts, missing ML model, or unconfigured NVRs.
- [ ] **Step 2:** Verify tests fail (`bunx vitest run src/features/home/__tests__/HomePage.test.tsx`).
- [ ] **Step 3:** Update `src/features/home/pages/HomePage.tsx` (and `useHome` if needed) to query `mlModelService.listModels` safely when `analyzerUser` is present, render the API/classifier readiness badge, render guided contextual actions, and soften technical jargon in subtitles/empty states.
- [ ] **Step 4 (GREEN):** Verify `HomePage.test.tsx` + eslint pass cleanly.
- [ ] **Step 5:** Commit Task 3.

---

### Task 4: End-to-End API Categorization Loop (`Integrations` `/v1/classify` Sandbox + `Model` / `ClassCheck` / `Review` Continuity)

- [ ] **Step 1 (RED):** Update `src/features/integrations/__tests__/IntegrationsPage.test.tsx` and `src/features/classification/__tests__/ClassCheckAndModelPages.test.tsx` to test:
  1. `ApiClassifySandbox` sending `POST /api/v1/classify` with `X-API-Key`, handling fresh-key auto-fill from `ApiKeysPanel`, rendering classified result (`final_class`, `status`, `probs`, JSON preview), and surfacing 401/403/409 errors cleanly.
  2. `ConfirmDialog` confirmation before deleting/revoking keys, NVRs, or activating an ML model.
  3. `WorkflowContextBar` & `HelpHint` linking `Revisión → Verificación → Modelo ML → Integraciones (API)`.
- [ ] **Step 2:** Verify tests fail (`vitest run` on those test files).
- [ ] **Step 3:**
  - Add `testClassifyV1` in `src/features/integrations/services/integrations.service.ts` + types in `integrations.types.ts`.
  - Create `src/features/integrations/components/ApiClassifySandbox.tsx` and wire it with `freshKey` sync inside `ApiKeysPanel.tsx` / `IntegrationsPage.tsx` (replacing `window.confirm` with `ConfirmDialog`).
  - Add `WorkflowContextBar`, `HelpHint`, and `ConfirmDialog` continuity in `ModelPage.tsx`, `ClassCheckPage.tsx`, and `ReviewPage.tsx` (including direct "Entrenar modelo" CTA after labeling and "Probar en API" CTA after activating a model).
- [ ] **Step 4 (GREEN):** Re-run integration + classification + review tests and eslint.
- [ ] **Step 5:** Commit Task 4.

---

### Task 5: Operational Continuity & Progressive Disclosure Across Monitoring/Lab Views + Docs

- [ ] **Step 1 (RED):** Add tests in `src/features/sites/__tests__/SitesPage.test.tsx` and `src/features/workspace/__tests__/WorkspacePages.test.tsx` verifying cross-navigation `Sitios ↔ Zonas`, `WorkflowContextBar`, and progressive disclosure `"Opciones avanzadas"` / `"Consultas rápidas"` presets without hiding existing controls once opened.
- [ ] **Step 2:** Verify tests fail.
- [ ] **Step 3:**
  - Add `WorkflowContextBar` + actionable empty states + human-friendly `HelpHint` descriptions in `SitesPage.tsx`, `ZonesPage.tsx`, `PanoramaPage.tsx`, `SiteIntelPage.tsx`, `VisionPage.tsx`, `CasesPage.tsx`.
  - Wrap secondary SQL/threshold inputs under clean collapsible `"Opciones avanzadas"` disclosures in `GeoAnalysisPage.tsx`, `WorkspacePage.tsx`, and `ReportsPage.tsx` forms while preserving 100% of functionality and deep links.
  - Update `docs/DOCUMENTACION_GLOBAL.md`.
- [ ] **Step 4 (GREEN):** Run full `bunx vitest run`, `bunx eslint`, `bunx tsc -p tsconfig.app.json --noEmit`, and `bunx vite build`.
- [ ] **Step 5:** Final commit & clean status verification.
