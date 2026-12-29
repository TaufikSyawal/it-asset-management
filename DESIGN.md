---
name: "IT Asset Inventory"
description: "Calm, high-clarity enterprise SaaS design system for multi-entity corporate IT asset management."
---

## Overview

IT Asset Inventory is an enterprise hardware management system serving IT operations, finance, and audit teams across four legal entities (GMD, GMC, TEL, RCI). The visual language draws from Linear and Stripe: crisp 1px hairline borders, flat neutral surfaces, generous whitespace, and strong typographic and numeric hierarchy without decorative clutter.

**Strict Negative Constraints:**
- Strictly NO purple gradients, NO neon glows, NO glassmorphic cards (`backdrop-blur`), NO emojis, NO uppercase tracked eyebrows, and NO pulsing badges or dots.
- All labels, navigation items, and section headers use clean sentence case.

## Colors

The palette pairs a neutral `#F5F5F5` application canvas and `#FFFFFF` card surfaces with Deep Burgundy (`#5B0017`) as the primary brand anchor and Rich Burgundy (`#881237`) for interactive hover and focus states. Semantic colors carry operational meaning only (status, physical condition, and legal entity identity).

```yaml
colors:
  primary: "#5B0017"
  on-primary: "#FFFFFF"
  primary-hover: "#881237"
  on-primary-hover: "#FFFFFF"
  primary-tint: "#F5E9EC"
  on-primary-tint: "#5A0A1B"
  surface: "#FFFFFF"
  on-surface: "#171717"
  surface-canvas: "#F5F5F5"
  on-surface-secondary: "#525252"
  on-surface-muted: "#737373"
  outline: "#E5E5E5"
  outline-subtle: "#F0F0F0"
  error: "#E51227"
  on-error: "#FFFFFF"
  error-tint: "#FFEDEB"
  on-error-tint: "#930012"
  success: "#097350"
  on-success: "#FFFFFF"
  success-dot: "#1BB17D"
  success-tint: "#EBF9F4"
  on-success-tint: "#097350"
  info: "#3C61BE"
  on-info: "#FFFFFF"
  info-accent: "#5274DB"
  info-tint: "#EEF2FC"
  on-info-tint: "#3C61BE"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-orange: "#C2410C"
  on-warning-orange: "#FFFFFF"
  warning-tint: "#FEF3C7"
  on-warning-tint: "#92400E"
  entity-gmd: "#E51227"
  entity-gmd-tint: "#F5E9EC"
  on-entity-gmd-tint: "#5A0A1B"
  entity-gmc: "#043D7F"
  entity-gmc-tint: "#CED7E4"
  on-entity-gmc-tint: "#043D7F"
  entity-tel: "#FECD45"
  entity-tel-tint: "#FFF175"
  on-entity-tel-tint: "#171717"
  entity-rci: "#097350"
  entity-rci-tint: "#EBF9F4"
  on-entity-rci-tint: "#097350"
```

## Typography

**Inter** is used for all UI navigation, headings, labels, and body copy in clean sentence case. **IBM Plex Sans** with `tabular-nums` (`"tnum" 1`) is used for all KPI figures, currency valuations, chart counts, and table numbers so columns and metrics align vertically.

```yaml
typography:
  display-lg:
    fontFamily: "IBM Plex Sans"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 42px
    letterSpacing: -0.02em
    fontFeature: '"tnum" 1'
  display-lg-mobile:
    fontFamily: "IBM Plex Sans"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.02em
    fontFeature: '"tnum" 1'
  headline-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.01em
  title-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0em
  kpi-md:
    fontFamily: "IBM Plex Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.01em
    fontFeature: '"tnum" 1'
  kpi-sm:
    fontFamily: "IBM Plex Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0em
    fontFeature: '"tnum" 1'
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0em
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0em
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0em
```

## Layout & Spacing

The desktop shell uses a fixed 256px collapsible left sidebar rail (`#F5F5F5`) and a 56px sticky top bar (`#FFFFFF`). The main content area is centered at `max-width: 1440px` using a 12-column CSS Grid with `20px` vertical and horizontal gutters and a 4px base spacing step.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 20px
  gutter-2xl: 24px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established through **flat tonal contrast and 1px hairline borders** (`#E5E5E5`) rather than drop shadows. Cards sit cleanly on the `#F5F5F5` canvas. Only floating dropdown menus and popovers use a subtle, crisp border paired with a minimal shadow (`0 4px 12px rgba(0, 0, 0, 0.06)`). Glassmorphism and backdrop blurs are strictly prohibited.

## Shapes

Corners are restrained and architectural, keeping cards, buttons, and inputs crisp and consistent.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are immediate and restrained (`100ms` to `150ms` `ease-out`) on color, opacity, and transform only. Nothing loops or pulses.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Calm, factual, operational.
- **Capitalisation:** Sentence case everywhere—navigation groups, page titles, card titles, table headers, badges, and buttons. Never uppercase tracked eyebrows.
- **Numbers & Currency:** Indonesian Rupiah (`Rp 2.845.000.000`) and asset counts always render in `IBM Plex Sans` with `tabular-nums`.
- **Actions:** Concise verb-led labels (`+ Add asset`, `Import Excel`, `Inspect`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Dropdown Menu** → `@components/dropdown-menu.html` — `dropdown-menu-standard`, `dropdown-menu-with-icon`, `dropdown-menu-with-submenu`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
