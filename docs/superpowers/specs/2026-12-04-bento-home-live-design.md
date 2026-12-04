# Diseño Bento Modular Editorial — Inicio (`/`) y En vivo (`/live`)

**Fecha:** 2026-12-04
**Estado:** Pendiente de aprobación
**Alcance:** `analyzer-front` (`src/components/ui/BentoTile.tsx`, `src/features/home/pages/HomePage.tsx`, `src/features/live/pages/Live.tsx`)

---

## 1. Objetivo y Audiencia

Modernizar visualmente **Inicio (`/`)** y **En vivo (`/live`)** mediante una retícula **Bento Modular Editorial** con mayor jerarquía visual, respiro entre bloques y lectura inmediata para operadores técnicos que monitorean centros de cultivo contra robo y validan la API `/api/v1/classify`.

## 2. Enfoques Evaluados

1. **Opción A — Bento Modular Editorial (Seleccionada):**
   - Retícula de 12 columnas con tamaños diferenciados (`8+4`, `5+7`, `4+4+4`), `rounded-2xl`, separación aireada (`gap-3`), superficies diferenciadas (`default`, `spotlight` con acento sutil `in oklab` sobre tokens existentes, `subtle`), y tarjetas semánticas (`<article>`).
   - *Beneficio:* prioriza al instante el hero operativo/API en Inicio y el mapa 3D + KPIs encapsulados en En vivo sin ocultar controles ni romper flujos.
2. **Opción B — Bento Compacto de Alta Densidad:**
   - Descartada porque mantiene una densidad visual apretada (`gap-1`/`gap-2`) que fatiga al escanear alertas en turnos largos.

## 3. Restricciones y Estándares

- **Paleta original intacta:** usar únicamente los tokens de `src/index.css` (`bg-background`, `bg-foreground`, `bg-contrast`, `text-contrast-100`, `text-primary`, `text-secondary`, `border-border`, `brand-100`, `brand-200`, `accent`) junto con semánticos existentes (`emerald`, `amber`, `rose`, `cyan`, `sky`). No inventar `brand-300..500`.
- **HTML/CSS moderno (Modern Web Guidance):** tarjetas Bento semánticas (`<article>` / `<section aria-label>`), `min-w-0` en celdas grid para evitar desbordes, interpolación de color `in oklab` (con fallback estándar previo) para velos sutiles, contraste WCAG AA y altura estable del contenedor Mapbox para evitar saltos de layout.
- **Compatibilidad total:** conservar todas las rutas, hooks (`useHomeOverview`, `useLive`), botones, selectores de prueba y permisos `canMutate`.

## 4. Arquitectura de Pantallas

### 4.1 Primitiva compartida `BentoTile` (`src/components/ui/BentoTile.tsx`)
- `<article>` polimórfico ligero con variantes visuales (`default`, `spotlight`, `subtle`), título/badge opcional en cabecera y `min-w-0` integrado.

### 4.2 Inicio (`/`, `HomePage.tsx`)
1. **Fila superior (`8 + 4`):**
   - **Hero Bento Spotlight (`8 cols`):** saludo operativo, estado de réplica, badge de salud **API / Modelo activo**, y acciones primarias (`Abrir en vivo`, alertas pendientes).
   - **Últimas alertas de hoy (`4 cols`):** feed compacto clickable a `/live?tab=alertas`.
2. **Fila central (`5 + 7`):**
   - **Mosaico de KPIs (`5 cols`):** sub-retícula `2×3` con las 6 métricas diarias (Tracks, Personas, Embarcaciones, Alertas, Vivos, Historia) dentro de un módulo visual unificado con micro-acento superior.
   - **Actividad de hoy, hora a hora (`7 cols`):** tarjeta Bento protagónica para el gráfico horario Recharts.
3. **Fila operativa (`4 + 4 + 4`):**
   - **Siguientes pasos recomendados** · **Centros con más movimiento** · **Todo lo guardado en este equipo**.
4. **Fila de cierre (`5 + 7`):**
   - **¿Qué quieres hacer?** (accesos rápidos) · **Cobertura vs fuente (`DataCoverageCard`)**.

### 4.3 En vivo (`/live`, `Live.tsx`)
1. **Cabecera Bento KPIs + Filtros (`12 cols`):**
   - 5 micro-tarjetas KPI estilizadas (reemplazando los `div` sin clase actuales) sobre `rounded-2xl border border-border bg-foreground`, acompañadas de una barra Bento dedicada para los chips de estado (`En vivo`, `Degradado`, `Silencio`, `Alertas nuevas`).
2. **Núcleo Bento principal (`8 + 4`):**
   - **Mapa 3D BaseMap (`8 cols`):** marco Bento completo (`rounded-2xl border border-border`) con barra inferior de capas y telemetría.
   - **Panel lateral operativo (`4 cols`):** marco Bento independiente con pestañas `Radares / Alertas`, botón `Reglas` y tarjetas de radar con acento lateral de estado y radios redondeados consistentes.
3. **Fila analítica inferior (`7 + 5`) + Radar seleccionado (`12 cols`):**
   - **Actividad global por minuto** (`7 cols`) + **Clases detectadas · 1h** (`5 cols`) en tarjetas Bento equilibradas, y panel de detalle del radar seleccionado en tarjeta destacada cuando está activo.

## 5. Pruebas

- Nuevas pruebas unitarias para `BentoTile`.
- Verificación completa con `HomePage.test.tsx`, `LivePage.test.tsx`, `vitest run`, `eslint`, `tsc` y `vite build`.
