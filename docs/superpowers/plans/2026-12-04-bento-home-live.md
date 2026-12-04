# Bento Modular Editorial (`/`, `/live`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign **Inicio (`/`)** and **En vivo (`/live`)** with a fresh, hierarchical **Bento Modular Editorial** layout using semantic cards, breathing room, clear focal points, and zero changes to `src/index.css` color tokens.

**Architecture:** Extract a lightweight semantic `<article>` container `BentoTile` (`src/components/ui/BentoTile.tsx`) supporting `default`, `spotlight`, and `subtle` Bento surfaces cleanly across light and dark themes, then refactor `HomePage.tsx` (`8+4`, `5+7`, `4+4+4`, `5+7` grid hierarchy) and `Live.tsx` (styled 5-KPI Bento strip + status filter bar, unified `8+4` Mapbox 3D + side drawer Bento frame, and `7+5` + full-width selected-site Bento grid) preserving all interactive controls, URL query parameters, and RBAC guards.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4 (existing tokens only), Mapbox GL 3D, Recharts, Vitest + Testing Library, ESLint.

**Spec:** `docs/superpowers/specs/2026-12-04-bento-home-live-design.md` (approved 2026-12-04)

## Global Constraints

- Preserve `src/index.css` color tokens untouched (`bg-background`, `bg-foreground`, `bg-contrast`, `text-contrast-100`, `text-primary`, `text-secondary`, `border-border`, `brand-100`, `brand-200`, `accent`). Never use undefined `brand-300..500`.
- All `<section>` landmarks must carry `aria-label`. All Bento tiles use `<article>` cleanly (`min-w-0`, no nested interactive controls inside buttons/links).
- Keep all existing routes, query params, polling intervals, and test selectors compatible.
- Execute strict TDD (`RED -> GREEN`) per task, verify `vitest`, `eslint`, `tsc`, and `vite build`, then run ONE final whole-branch `pro` review.

## Review Focus

- `BentoTile` must preserve DOM semantics (`<article>`, optional `header` / `badge` / `action`), prevent horizontal grid blowout (`min-w-0`), and support keyboard focus without capturing clicks away from child controls.
- `HomePage.tsx` must render gracefully both when `d.history` is null/missing and when `analyzerUser` is null (without breaking the 12-col Bento grid rhythm or creating orphan gaps).
- `Live.tsx` must keep the Mapbox 3D container height stable (`h-152` / explicit block height) with `min-w-0`, encapsulate all 5 KPIs in styled Bento tiles (replacing the unstyled `className=""` wrappers), handle empty `classes` / zero `alerts` states cleanly, and keep all `LivePage.test.tsx` selectors passing (`REPLICACIÓN OK`, `Radares y sitios`, status chips, `Inspeccionar ...`, `Reglas`).

---

### Task 1: Shared Semantic `BentoTile` UI Primitive (`src/components/ui/BentoTile.tsx`)

- [ ] **Step 1 (RED):** Add unit tests in `src/components/ui/__tests__/BentoTile.test.tsx` covering semantic `<article>` root, `default | spotlight | subtle` surface variants, optional `title`, `subtitle`, `badge`, `action` header slots without nested button issues, and custom `className` (`lg:col-span-*`, `min-w-0`).
- [ ] **Step 2:** Verify `BentoTile.test.tsx` fails cleanly before implementation.
- [ ] **Step 3:** Implement `src/components/ui/BentoTile.tsx` and export `BentoTile` + `BentoTileProps` + `BentoVariant` in `src/components/ui/index.ts`.
- [ ] **Step 4 (GREEN):** Run `BentoTile.test.tsx` + `eslint` + `tsc` check.
- [ ] **Step 5:** Commit Task 1.

---

### Task 2: Redesign `HomePage.tsx` with Bento Modular Editorial Layout

- [ ] **Step 1 (RED):** Extend `src/features/home/__tests__/HomePage.test.tsx` with assertions for Bento hierarchy landmarks (hero spotlight, `Últimas alertas de hoy`, `Actividad de hoy, hora a hora`, `Siguientes pasos recomendados`, `Centros con más movimiento`, and graceful grid layout when `d.history` is omitted).
- [ ] **Step 2:** Verify `HomePage.test.tsx` fails cleanly on new layout assertions.
- [ ] **Step 3:** Refactor `src/features/home/pages/HomePage.tsx` using `BentoTile` and 12-column Bento rows (`8+4`, `5+7`, `4+4+4`, `5+7`) with `gap-3`, balanced vertical rhythm, clear metric contrast, and subtle `spotlight` accent on the hero/API readiness tile while keeping every route link and button intact.
- [ ] **Step 4 (GREEN):** Re-run `HomePage.test.tsx` + `eslint` + `tsc`.
- [ ] **Step 5:** Commit Task 2.

---

### Task 3: Redesign `Live.tsx` (`En vivo`) with Bento Modular Editorial Layout & Full Verification

- [ ] **Step 1 (RED):** Extend `src/features/live/__tests__/LivePage.test.tsx` to assert styled Bento KPI tiles (all 5 metrics rendered inside structured Bento cards rather than unstyled `div`s), unified map + radar drawer Bento sections, and lower analytical Bento cards (`Actividad global por minuto · última hora` + `Clases detectadas · última hora`).
- [ ] **Step 2:** Verify `LivePage.test.tsx` fails cleanly on new Bento structural assertions.
- [ ] **Step 3:** Refactor `src/features/live/pages/Live.tsx` to wrap top KPIs in styled Bento cards, give status chips a clean Bento filter bar, frame Mapbox 3D (`8 cols`) and the `Radares / Alertas` drawer (`4 cols`) as cohesive `rounded-2xl` Bento containers, balance bottom analytics (`7+5`) and selected-site live inspection Bento panel (`12 cols`), and keep all Mapbox/Recharts/Alert/RBAC behaviors untouched.
- [ ] **Step 4 (GREEN):** Run full `bunx vitest run`, `bunx eslint`, `bunx tsc`, and `bunx vite build`.
- [ ] **Step 5:** Commit Task 3 and run final `pro` whole-branch review.
