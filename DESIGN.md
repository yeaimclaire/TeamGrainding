---
version: 0.1.0
name: Grainding
description: Ruang kerja petani hortikultura untuk mencatat panen dan menangani residu budidaya.
---

# Design

## Overview

Farmers use the workspace on Android phones in the field. Each screen leads with a decision or a record, with the cultivation context visible before writing. The role picker pairs a short heading with an illustrative farm photo. The farmer home emphasizes the harvest total and record shortcuts. The manager overview pairs four pastel metric cards with a crop-context photo card, followed by harvest comparison and residue status charts.

## Colors

Runtime values live in `src/styles/tokens.css`. White and pale sage support reading. Muted forest green identifies primary actions, progress, and selected navigation. Sky blue identifies selected surfaces. Warm apricot marks target cards. Pastels supplement labels in the manager charts. Status colors retain plain-language labels and icons.

## Typography

Use self-hosted Inter Variable for headings, figures, reading, and inputs. Use Bricolage Grotesque for the wordmark. Keep figures tabular, sizes in rem, and field text at 16 px at default scaling. Units remain visible next to quantities.

## Layout

The farmer workspace uses a single column and four bottom destinations on all devices. Its desktop preview is centered in a 29 rem-wide frame. The footer of a record form stays inside its scrollable sheet and respects safe-area insets. The manager workspace uses a light navigation rail, a grid of metric and chart cards, URL-backed filters, and group tables on desktop. At narrow widths, navigation wraps and tables scroll within their own panels.

## Components

`src/components/ui.tsx` owns state indicators, numbers, empty states, and lists of activity. `src/components/form.tsx` owns inputs, buttons for form actions, validation, and sheet/dialog behavior. `src/styles/app.css` applies shared and farmer styles. `src/styles/workspaces.css` owns the workspace picker and desktop manager layout. Semantic state uses text and an icon. Harvest goals and actual results each have their own figure.

The generated farm image in `public/images/kebun-tomat.jpg` illustrates the role picker and the manager overview. On the overview, the photograph is decorative and is shown for tomato contexts. The charts derive from existing filtered records and keep values available as text.

## Do

- Use one main task action at a time.
- Keep dates, units, and provenance visible.
- Use the existing dialog, form, and timeline components for new steps in these workflows.
