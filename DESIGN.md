---
version: 0.1.0
name: Grainding
description: Ruang kerja petani hortikultura untuk mencatat panen dan menangani residu budidaya.
---

# Design

## Overview

Farmers use the workspace on Android phones in the field. Each screen leads with a decision or a record, with the cultivation context visible before writing. The visual language is quiet: an ivory page, white cards with large radii and thin borders, generous spacing, and hierarchy built from size and weight rather than colour. The role picker shows two large choices and a "Sesi demonstrasi" label. The farmer home leads with the cultivation context, then separate target and recorded-harvest cards, then three record shortcuts. The manager overview places four KPI cards and a context card above the harvest comparison and residue status charts.

## Colors

Runtime values live in `src/styles/tokens.css` and every text pair is checked in `src/styles/contrast.test.ts`. Ivory (`--color-bg`) is for the page only; cards and sheets are white. Deep green (`--color-primary`) marks primary actions, the active navigation pill, and the focus ring. Sage and gold carry text only in their 700 steps. Lime (`--color-accent-lime`, `--color-accent`) is decorative: progress fills, chart bars, highlights, never text.

Harvest figures never share a colour: target uses a warm gold surface with a flag icon, recorded harvest uses a pale green surface with a scale icon, and estimates use a pale blue dashed surface. Each residue status has one hue (amber, blue, violet, green) used for its badge dot, its badge tint, and its chart segment. Status badges always carry the label as text.

## Typography

Use self-hosted Inter Variable for everything, including the wordmark, at two weights: 400 for display titles and reading, 600 for labels, figures, and emphasis. Page titles are large and light; small muted labels sit above large figures. Farmer body text is at least 16 px and labels at least 14 px at default scaling. Figures are tabular and units remain visible next to quantities.

## Layout

The farmer workspace uses a single column and four bottom destinations on all devices. Its desktop preview is centred in a 29 rem-wide frame. The bottom navigation height is measured at runtime and published as `--nav-height`, so content, toasts, and scroll padding clear it at any font size. Record forms are bottom sheets whose Kembali and Simpan buttons stay pinned above the safe area. Touch targets are at least 48 px.

The manager workspace uses a top bar with pill navigation, the date, the view switch, and the signed-in manager. Pages open with a small eyebrow label, a large light title, and actions on the right. Filters live in the URL. Tables use light headers, roomy rows, no vertical rules, right-aligned tabular numbers, and status badges in cells. At narrow widths the navigation moves below the brand and tables scroll within their own panels.

## Components

`src/components/ui.tsx` owns page titles, status badges, the segmented control, metrics, empty, loading, and error states, and the timeline. `src/components/form.tsx` owns inputs, form actions, validation, and sheet/dialog behaviour. `src/styles/app.css` holds shared and farmer styles. `src/styles/workspaces.css` holds the picker and the manager layout.

The timeline shows the event, its time, and the actor on a separate line. When a manager records on a farmer's behalf, the actor line reads "<manager> · atas nama <farmer>", and the review panel names both identities before saving. Revisions show the old value struck through next to the new value, followed by the reason.

No photographs are used. The manager context card uses a neutral dot pattern.

## Do

- Use one main task action at a time.
- Keep dates, units, and provenance visible.
- Keep target, estimate, and recorded harvest in separate cards.
- Use the existing dialog, form, and timeline components for new steps in these workflows.
