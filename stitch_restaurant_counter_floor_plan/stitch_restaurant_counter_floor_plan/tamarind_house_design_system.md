---
name: "Tamarind House — restroQR"
description: "Warm, scannable hospitality operations system for counter floor management during live dinner service."
---

## Overview

**Tamarind House — restroQR** is a precision hospitality operations interface built for fast-paced dinner service at a modern Indian restaurant. It pairs a warm ivory canvas and pale stone architectural floor surfaces with deep eucalyptus green for primary actions, rich charcoal typography for effortless legibility, warm amber for payment verification, and muted clay for table turnover and cleaning.

Designed for counter operators and managers, the interface prioritizes spatial clarity, crisp dividers, and high-contrast status indicators over decorative chrome. Every surface, label, and action is tuned for split-second scanning under dim dining-room lighting.

## Colors

The palette anchors on a warm ivory ground and pale stone map surfaces so architectural walls, aisles, and tables read clearly without harsh glare. Eucalyptus green marks primary actions and available capacity; amber isolates payment verification; muted clay signals tables needing cleaning; deep charcoal carries all operational copy.

- **Primary (Eucalyptus):** `#0F5238` and `#2D6A4F` for primary service actions, active selection outlines, and available table capacity.
- **Amber (Payment Review):** `#9B4500` and `#FFDBCA` for awaiting payment status, UPI verification badges, and payment-check prompts.
- **Clay (Cleaning):** `#9B4427` and `#FFDBD0` for tables that need cleaning and bussing turnover.
- **Surfaces & Charcoal:** Warm ivory `#FEF9F0` canvas, pale stone `#F2EDE5` / `#EDE8DF` map surfaces, and deep charcoal `#1D1C16` text.

```yaml
colors:
  primary: "#0F5238"
  on-primary: "#FFFFFF"
  primary-container: "#2D6A4F"
  on-primary-container: "#FFFFFF"
  primary-tint: "#EAF3EB"
  on-primary-tint: "#0E5138"
  secondary: "#8A4E3B"
  on-secondary: "#FFFFFF"
  secondary-container: "#FFB199"
  on-secondary-container: "#522212"
  tertiary: "#783300"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#9D4500"
  on-tertiary-container: "#FFFFFF"
  amber: "#9B4500"
  on-amber: "#FFFFFF"
  amber-container: "#FFDBCA"
  on-amber-container: "#331200"
  amber-tint: "#FFEDE5"
  clay: "#9B4427"
  on-clay: "#FFFFFF"
  clay-container: "#FFDBD0"
  on-clay-container: "#3A0B00"
  clay-tint: "#FFEDE8"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  background: "#FEF9F0"
  on-background: "#1D1C16"
  surface: "#FEF9F0"
  surface-dim: "#DED9D1"
  surface-bright: "#FEF9F0"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F8F3EA"
  surface-container: "#F2EDE5"
  surface-container-high: "#EDE8DF"
  surface-container-highest: "#E7E2D9"
  on-surface: "#1D1C16"
  surface-variant: "#DBE5DD"
  on-surface-variant: "#404943"
  outline: "#707973"
  outline-variant: "#CAC6BE"
  neutral-30: "#494740"
  neutral-40: "#615E58"
  neutral-70: "#AFABA3"
  neutral-80: "#CAC6BE"
  neutral-90: "#E7E2D9"
  neutral-95: "#F5F0E7"
```

## Typography

**DM Sans** handles all operational UI, table numbers, seat counts, controls, and financial figures with `tabular-nums` for instant alignment. **Instrument Serif** is reserved sparingly for the Tamarind House wordmark and primary view title, lending quiet editorial warmth without sacrificing scan speed.

```yaml
typography:
  display-brand:
    fontFamily: "Instrument Serif"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Instrument Serif"
    fontSize: 26px
    fontWeight: 400
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "DM Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "DM Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  label-md:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
```

## Layout & Spacing

The desktop workspace uses a fixed 3-column operational shell optimized for `1440 × 1000`: a slim `216px` left navigation rail, a fluid central floor plan canvas (`1fr`), and a `340px` right detail inspector panel. Spacing follows a strict `4px` base grid (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`). Crisp `1px` structural dividers (`outline-variant`) separate regions and inspector sections cleanly.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
```

## Elevation & Depth

Flat, architectural layering with zero drop shadows on standard cards or map elements. Depth is communicated through tonal surface steps (`surface` ivory canvas → `surface-container` pale stone floor → `surface-container-lowest` crisp white active cards and detail panel) and `1px` crisp borders (`outline-variant`). Selected table groups use a `2px` eucalyptus green outline (`primary`) with a subtle tinted halo.

## Shapes

Architectural, disciplined radii: `4px` for compact status tags and permission badges, `8px` for buttons, inputs, and square/rectangular tables, `12px` for room zones and grouped table selection boundaries, and `9999px` for round two-top tables and status dots.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

State transitions are crisp and immediate (`100ms` ease-out) for table hover, selection outlines, and button feedback. Nothing loops or pulses; status changes rely on clear color, icon, and text shifts.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  panel-update:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Direct, calm, and operational. Labels use sentence case (`Find a table`, `Review payment`, `Record chair return`, `Release tables with payment pending`). Statuses pair a concise state word (`Available`, `Occupied`, `Awaiting payment`, `Needs cleaning`, `Out of service`) with a visual indicator. Manager exceptions state their exact operational consequence beside the action so staff never guess what happens next.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
