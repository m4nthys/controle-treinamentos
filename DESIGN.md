---
version: alpha
name: Marlabs Design System
description: >-
  The visual language of Marlabs product UI: deep brand blue on cool slate neutrals, Jost headings
  over Open Sans body text, 12px rounded controls and a soft blue focus halo, in Light and Dark.
  The values come from the Figma variables (tokens/figma/) through src/styles/tokens/, which is the
  normative source; this file summarizes them for design agents.
colors:
  # Light values. Each name is a short form of a Color usage token (see the Colors section).
  # Brand roles. Primary is the Brand Book's Primary Blue; Secondary its Light Green; Tertiary its Light Blue.
  primary: "#0F1F8F"
  primary-hover: "#0C1875"
  primary-active: "#0A145F"
  primary-text: "#0F1F8F"
  primary-subtle: "#E0E6FF"
  primary-subtle-active: "#C2CCFF"
  on-primary: "#FFFFFF"
  secondary: "#95C93C"
  secondary-hover: "#7EAD2E"
  secondary-subtle: "#F3FBE6"
  secondary-text: "#3E5A11"
  on-secondary: "#020618"
  tertiary: "#58C1E9"
  tertiary-hover: "#21A3D6"
  tertiary-subtle: "#E3F2FB"
  tertiary-text: "#12597A"
  on-tertiary: "#020618"
  # Neutrals (slate). Black is #0D0D0D on purpose, never pure black.
  neutral: "#0F172B"
  black: "#0D0D0D"
  white: "#FFFFFF"
  page: "#F8FAFC"
  brand-page: "#F2F2F9"
  surface: "#FFFFFF"
  surface-hover: "#F1F5F9"
  surface-secondary: "#F1F5F9"
  surface-secondary-hover: "#E2E8F0"
  surface-tertiary: "#E2E8F0"
  on-surface: "#0F172B"
  on-surface-secondary: "#314158"
  on-surface-tertiary: "#45556C"
  on-surface-tertiary-fill: "#0F172B"
  placeholder: "#62748E"
  border: "#CAD5E2"
  border-hover: "#90A1B9"
  border-strong: "#62748E"
  focus: "#5E72F0"
  link: "#1447E6"
  disabled: "#F1F5F9"
  on-disabled: "#90A1B9"
  # Status. Info uses the Bright Blue palette, not a brand blue; warning is amber, not the accent yellow.
  error: "#C10007"
  error-hover: "#9F0712"
  error-border: "#C10007"
  error-subtle: "#FEF2F2"
  on-error: "#FFFFFF"
  on-error-subtle: "#82181A"
  error-text: "#9F0712"
  success: "#00A63E"
  success-subtle: "#F0FDF4"
  success-text: "#0D542B"
  on-success-subtle: "#0D542B"
  warning: "#E17100"
  warning-subtle: "#FFFBEB"
  warning-text: "#BB4D00"
  on-warning-subtle: "#7B3306"
  info: "#155DFC"
  info-subtle: "#EFF6FF"
  info-text: "#193CB8"
  # Marketing only (decisions 4 and 40): never on buttons, cards, form controls or states.
  # The accent yellow has no token. The gradient stops are tokens; each gradient runs left to right
  # (90deg) and is a class and a CSS variable: bg-gradient-primary / var(--gradient-primary),
  # bg-gradient-secondary, bg-gradient-line-navy, bg-gradient-line-light.
  accent-yellow: "#FFC000"
  gradient-primary-start: "#063E89"
  gradient-primary-end: "#000A16"
  gradient-secondary-start: "#003B6C"
  gradient-secondary-end: "#006FCD"
  gradient-line-navy-start: "#006FCD"
  gradient-line-navy-middle: "#2B7FFF"
  gradient-line-navy-end: "#95C93C"
  gradient-line-light-start: "#0F1F8F"
  gradient-line-light-middle: "#006FCD"
  gradient-line-light-end: "#7EAD2E"
  # Dark values for every role above that changes. Roles not listed keep their Light value.
  dark:
    primary: "#172BCC"
    primary-hover: "#0F1F8F"
    primary-active: "#0C1875"
    primary-text: "#C2CCFF"
    primary-subtle: "#314158"
    primary-subtle-active: "#0F172B"
    secondary-hover: "#A3E52E"
    secondary-subtle: "#314158"
    secondary-text: "#95C93C"
    on-secondary: "#0F172B"
    tertiary-hover: "#88D2F1"
    tertiary-subtle: "#314158"
    tertiary-text: "#58C1E9"
    on-tertiary: "#0F172B"
    page: "#0F172B"
    brand-page: "#0A0F4C"
    surface: "#1D293D"
    surface-hover: "#314158"
    surface-secondary: "#314158"
    surface-secondary-hover: "#45556C"
    surface-tertiary: "#CAD5E2"
    on-surface: "#F8FAFC"
    on-surface-secondary: "#E2E8F0"
    on-surface-tertiary: "#CAD5E2"
    on-surface-tertiary-fill: "#020618"
    placeholder: "#CAD5E2"
    border: "#314158"
    border-hover: "#45556C"
    border-strong: "#90A1B9"
    focus: "#95A5FF"
    link: "#58C1E9"
    disabled: "#314158"
    on-disabled: "#62748E"
    error-border: "#FB2C36"
    error-subtle: "#9F0712"
    on-error-subtle: "#FFFFFF"
    error-text: "#FFC9C9"
    success-subtle: "#7BF1A8"
    success-text: "#7BF1A8"
    on-success-subtle: "#020618"
    warning-subtle: "#FFD230"
    warning-text: "#E17100"
    on-warning-subtle: "#020618"
    info-text: "#BEDBFF"
typography:
  # Desktop sizes (1366px and up). Headings get smaller at Tablet and Mobile; see Typography.
  display:
    fontFamily: Jost
    fontSize: 56px
    fontWeight: 600
    lineHeight: 64px
  h1:
    fontFamily: Jost
    fontSize: 48px
    fontWeight: 600
    lineHeight: 56px
  h2:
    fontFamily: Jost
    fontSize: 40px
    fontWeight: 600
    lineHeight: 48px
  h3:
    fontFamily: Jost
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
  h4:
    fontFamily: Jost
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
  h5:
    fontFamily: Jost
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
  h6:
    fontFamily: Jost
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  body-18:
    fontFamily: Open Sans
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
  body-16:
    fontFamily: Open Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  body-14:
    fontFamily: Open Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
  body-12:
    fontFamily: Open Sans
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
  body-10:
    fontFamily: Open Sans
    fontSize: 10px
    fontWeight: 400
    lineHeight: 16px
  label-16:
    fontFamily: Open Sans
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
  label-14:
    fontFamily: Open Sans
    fontSize: 14px
    fontWeight: 600
    lineHeight: 22px
  label-12:
    fontFamily: Open Sans
    fontSize: 12px
    fontWeight: 600
    lineHeight: 18px
rounded:
  none: 0px
  r2: 2px
  r4: 4px
  r6: 6px
  r8: 8px
  r12: 12px
  r14: 14px
  r16: 16px
  r20: 20px
  r24: 24px
  r32: 32px
  full: 999px
spacing:
  # The padding and gap scales share these steps (padding-12, gap-12 and so on).
  s0: 0px
  s2: 2px
  s4: 4px
  s6: 6px
  s8: 8px
  s10: 10px
  s12: 12px
  s14: 14px
  s16: 16px
  s20: 20px
  s24: 24px
  s28: 28px
  s32: 32px
  s40: 40px
  s48: 48px
  s64: 64px
  s80: 80px
  s96: 96px
  s128: 128px
  # The proposed page grid (Storybook: Foundations > Spacing). Not yet tokens per breakpoint.
  margin-mobile: 16px
  margin-tablet: 24px
  margin-desktop: 40px
  gutter-mobile: 16px
  gutter-tablet: 24px
  gutter-desktop: 32px
  columns-mobile: 4
  columns-tablet: 8
  columns-desktop: 12
motion:
  state-change:
    duration: 150ms
    timingFunction: cubic-bezier(0.4, 0, 0.2, 1)
  surface-enter:
    duration: 100ms
    timingFunction: ease
  surface-exit:
    duration: 100ms
    timingFunction: ease
  tooltip-enter:
    duration: 150ms
    timingFunction: ease
  panel-slide:
    duration: 200ms
    timingFunction: cubic-bezier(0.65, 0, 0.35, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.on-secondary}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-secondary-hover:
    backgroundColor: "{colors.secondary-hover}"
  button-tertiary:
    backgroundColor: "{colors.tertiary}"
    textColor: "{colors.on-tertiary}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-tertiary-hover:
    backgroundColor: "{colors.tertiary-hover}"
  button-neutral:
    backgroundColor: "{colors.surface-secondary}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-neutral-hover:
    backgroundColor: "{colors.surface-secondary-hover}"
  button-outline-primary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary-text}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-outline-primary-hover:
    backgroundColor: "{colors.primary-subtle}"
  button-outline-primary-active:
    backgroundColor: "{colors.primary-subtle-active}"
  button-destructive:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-error}"
    typography: "{typography.label-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s12}"
    height: 36px
  button-destructive-hover:
    backgroundColor: "{colors.error-hover}"
  button-disabled:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.on-disabled}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-14}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s10}"
    height: 36px
  input-placeholder:
    textColor: "{colors.placeholder}"
  input-disabled:
    backgroundColor: "{colors.disabled}"
    textColor: "{colors.on-disabled}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-14}"
    rounded: "{rounded.r14}"
    padding: "{spacing.s16}"
  dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.r14}"
    padding: "{spacing.s16}"
  popover:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s10}"
  tooltip:
    backgroundColor: "{colors.surface-tertiary}"
    textColor: "{colors.on-surface-tertiary-fill}"
    typography: "{typography.body-12}"
    rounded: "{rounded.r8}"
    padding: "{spacing.s12}"
  badge-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-12}"
    rounded: "{rounded.r8}"
    padding: "{spacing.s8}"
    height: 22px
  badge-primary-soft:
    backgroundColor: "{colors.primary-subtle}"
    textColor: "{colors.primary-text}"
  badge-secondary:
    backgroundColor: "{colors.secondary-subtle}"
    textColor: "{colors.secondary-text}"
  badge-tertiary:
    backgroundColor: "{colors.tertiary-subtle}"
    textColor: "{colors.tertiary-text}"
  badge-destructive:
    backgroundColor: "{colors.error-subtle}"
    textColor: "{colors.on-error-subtle}"
  badge-success:
    backgroundColor: "{colors.success-subtle}"
    textColor: "{colors.on-success-subtle}"
  badge-warning:
    backgroundColor: "{colors.warning-subtle}"
    textColor: "{colors.on-warning-subtle}"
  alert:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-14}"
    rounded: "{rounded.r12}"
  alert-destructive:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.error-text}"
  alert-success:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.success-text}"
  alert-warning:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.warning-text}"
  alert-info:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.info-text}"
  toast:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.r12}"
    padding: "{spacing.s16}"
  link:
    textColor: "{colors.link}"
---

# Marlabs Design System

This file describes the look of the Marlabs design system (`@marlabs/design-system`) in the [DESIGN.md format](https://github.com/google-labs-code/design.md). The code is the source of truth: tokens come from the Figma variables in `tokens/figma/` and are generated into `src/styles/tokens/`. When a value here and the code disagree, the code wins. Fix this file.

## Overview

The product UI should feel **calm, trustworthy and precise**: deep brand blue for the one action that matters, cool slate neutrals for everything else, generous white space, and no decoration that doesn't help the task.

- **Product UI first.** The library is for working software: forms, tables, dashboards and settings. Brand expression (the accent yellow, large photography) belongs to marketing surfaces, not components; gradients are for backgrounds, such as marketing surfaces and sign-in or error screens.
- **Light and Dark.** Every color token has a Light and a Dark value. A `.dark` class on any element switches that subtree, and `.light` inside it switches back.
- **Built on shadcn/ui and Base UI.** Components keep shadcn's structure and names, restyled with Marlabs tokens. Icons are Lucide. The Marlabs marketing icons (`/marketing-icons`) are a supplementary set; they never replace Lucide in components or controls (decision 18).
- **Accessible by default.** Every control has a visible focus ring, text is meant to meet WCAG AA contrast, and motion stops for people who ask for reduced motion.

## Colors

Components use the **Color usage** tokens, named by role: `--{palette}-{property}-{role}-{state}`, for example `--brand-background-primary-hover` or `--neutral-foreground-placeholder`. Never hex values, and never the primitive palettes (`--color-dark-blue-600`) when a usage token fits. The names in the front matter are short forms of those tokens: `primary` is `--brand-background-primary`, `primary-text` is `--brand-foreground-primary`, `surface` is `--neutral-background-primary`, `on-surface` is `--neutral-foreground-primary`, `border` is `--neutral-border-primary`, and so on.

- **Primary (#0F1F8F)** is the Brand Book's Primary Blue: the main action on a screen, selected states and brand borders. Its hover and pressed steps get darker.
- **Secondary (#95C93C)**, the Brand Book's Light Green, and **Tertiary (#58C1E9)**, its Light Blue, are for supporting actions and soft badges. On them, text is near-black (#020618), not white, for contrast.
- **Neutrals** are the slate palette: page #F8FAFC, surfaces white, text #0F172B, borders #CAD5E2. Black is **#0D0D0D**, never pure black (decision 3).
- **Status colors** each have a solid fill, a light fill and a text color: error is red, success green, warning amber and info Bright Blue (decision 8). Warning is never the brand's accent yellow. The light fill is `-background-secondary` for error and `-background-tertiary` for success, warning and info.
- **Focus** is a soft blue (#5E72F0) border plus a 4px halo at 30% opacity; invalid controls use the red equivalent.
- **Disabled** controls use Figma's dimmed disabled colors (#F1F5F9 fill, #90A1B9 text), not opacity. They fall below AA on purpose; WCAG exempts disabled controls (decision 20).
- **The accent yellow** (#FFC000, which has no token) is marketing only, never product UI (decision 40).
- **Gradients are backgrounds**: marketing surfaces and full screens such as sign-in and error pages, never buttons, cards, form controls or states (decision 4). All four run left to right (90deg) and are classes and CSS variables (decision 41): `bg-gradient-primary` (cobalt #063E89 to ink #000A16) and `bg-gradient-secondary` (navy #003B6C to azure #006FCD), with white text on them (`text-brand-gradient-on-primary-gradient`), and the line backgrounds' strokes, `bg-gradient-line-navy` (#006FCD, #2B7FFF, #95C93C, on #0A0F4C) and `bg-gradient-line-light` (#0F1F8F, #006FCD, #7EAD2E, on white).

Dark mode lifts surfaces to slate #1D293D on a #0F172B page, makes primary a brighter blue (#172BCC), lightens brand text (#C2CCFF) and switches links to light blue (#58C1E9). `colors.dark` lists every role that changes.

## Typography

Headings are **Jost**, SemiBold (600). Body text is **Open Sans**, Regular (400), with SemiBold for labels, buttons and badges. Never Inter (decision 2).

Use the `type-*` classes (`type-h1`, `type-body-14`), which follow Figma's text styles. Never name a text style `text-*`, because `cn()` drops it. Plain `h1` to `h6` elements without a class get the heading styles, and a plain `p` gets paragraph spacing and line height (decision 25).

Body sizes stay the same at every width. Headings get smaller below Desktop:

| Style | Mobile | Tablet (768px+) | Desktop (1366px+) |
|---|---|---|---|
| display | 36 / 44 | 48 / 56 | 56 / 64 |
| h1 | 32 / 40 | 40 / 48 | 48 / 56 |
| h2 | 28 / 36 | 36 / 44 | 40 / 48 |
| h3 | 24 / 32 | 28 / 36 | 32 / 40 |
| h4 | 22 / 30 | 24 / 32 | 28 / 36 |
| h5 | 20 / 28 | 22 / 30 | 24 / 32 |
| h6 | 18 / 26 | 20 / 28 | 20 / 28 |

Sizes are font size / line height in px. The default UI text is 14px (body-14, or label-14 on buttons). Buttons and inputs at the `xs` size use 12px, the `xl` button uses 16px, and badges use label-12 (12px SemiBold).

## Layout

Spacing is on a 2px and 4px grid. Components use the Figma variable names directly: `p-padding-12`, `gap-gap-8`, `h-sizing-36`, `rounded-radius-12` (decision 17). Tailwind's own `p-4` scale is left alone for an app's own markup.

- **Breakpoints:** Mobile first; Tablet starts at 768px and Desktop at 1366px (decision 14).
- **Page grid (proposed):** 4 columns on Mobile, 8 on Tablet and 12 on Desktop, with page margins of 16, 24 and 40px and gutters of 16, 24 and 32px. The `--layout-columns-*`, `--layout-margin-*` and `--layout-gutter-*` tokens hold the values but don't switch by breakpoint, so set them per breakpoint yourself.
- **Density:** the default control height is 36px. Button sizes run `xs` 24px, `sm` 32px, `default` 36px, `lg` 40px and `xl` 48px; inputs and selects stop at `lg`. Buttons have a fixed height and 12px of side padding. Cards use 16px of padding (12px when `size="sm"`).

## Elevation & Depth

The UI is mostly flat: borders (#CAD5E2) and surface steps separate things, and shadows are reserved for some things that float.

- **Shadows** come from Figma's shadow styles and are tinted by the theme's shadow colors (#0D0D0D at 5% and 10% in Light; white at 5% and 10% in Dark): `shadow-xs` and `shadow-sm` for raised controls, `shadow-md` for menus, selects and popovers, and `shadow-lg` for sheets and toasts. `shadow-xl` is available but not in Figma, and no component uses it.
- **Dialogs** (Dialog and Alert Dialog) have a border and no shadow.
- **Overlays** dim the page lightly behind dialogs and sheets: #0D0D0D at 20% (`--overlay-dark-weak`) with a slight backdrop blur.
- **Focus** is shown as depth too: `shadow-focus` is a 4px halo plus a 1px soft drop shadow.

## Shapes

Corners are rounded but not pill-shaped. Controls (buttons, inputs, selects) are **12px**; the `xs` size and small parts such as badges and tooltips are **8px**; cards and dialogs are **14px**; checkboxes are 4px. Icon-only buttons are rounded squares, never circles. `full` (999px) is for circular and pill parts: avatars, switches, radios, slider thumbs, progress bars, round badges and pill tabs.

## Motion & Micro-interaction

Motion is short and functional; it confirms a change and gets out of the way.

- Color, border and shadow changes on hover, press and focus take 150ms.
- Popovers, menus and dialogs fade and zoom in (from 95%) over 100ms; tooltips over 150ms. Sheets slide over 200ms, and the sidebar collapses over 200ms at a linear pace.
- Nothing bounces. Nothing moves on its own except loading indicators (spinners, the skeleton pulse) and the one-time code input's blinking caret.
- Under `prefers-reduced-motion: reduce`, every animation and transition ends at once.

## Voice & Content Strategy

- Plain, short words. Keep labels short and plain.
- **Sentence case** for every label, title, button and menu item ("Save changes", not "Save Changes").
- Buttons say what happens: a verb, or a verb and an object ("Delete project"). Don't use "Yes" and "No" as button names, or "Click here" as a label.
- Errors say what went wrong and how to fix it, next to the field, without blame.
- Empty states say what goes here and offer the first action.

## Components

There are more than 40 components in `src/components/ui/`, each documented with stories in Storybook and matched to its Figma component. The front matter lists tokens for the most common ones.

- **Button:** five colors (`primary`, `secondary`, `tertiary`, `neutral`, `destructive`) in three appearances (`filled`, `outline`, `ghost`) and five sizes plus icon-only sizes.
- **Input, Textarea, Select, Combobox:** a white surface with a #CAD5E2 border that darkens on hover; a blue border and halo on focus; red when invalid. The pale edge (about 1.5:1) is deliberate: the label, value and focus ring identify the field (decision 42). Textarea can show a "count / limit" counter in its bottom corner.
- **Card:** white, a 1px border, 14px corners, no shadow.
- **Badge:** 22px tall, in `filled`, `outline` and `ghost` appearances, with 8px or round corners. Soft fills for primary-soft, secondary, tertiary, destructive, success and warning.
- **Alert:** a white surface with a border and 12px corners. The status shows in the title and icon color; the description stays neutral, except for errors.
- **Toast (Sonner):** a white surface with `shadow-lg`, 12px corners, 16px padding and a status-colored icon.
- **Dialog, Alert Dialog:** white, a border, 14px corners, 16px padding, no shadow. **Sheet:** `shadow-lg`. **Popover:** 12px corners, 10px padding, `shadow-md`.
- **Tooltip:** the tertiary neutral fill (#E2E8F0), 8px corners, 12px by 6px padding, 12px text.

## Do's and Don'ts

- **Do** use the Color usage tokens (`bg-brand-background-primary`, `text-neutral-foreground-secondary`); **don't** write hex values or Tailwind's default palette (`bg-blue-600`).
- **Do** use `type-*` classes for text styles; **don't** set font families or use Inter.
- **Don't** use the accent yellow in product UI; it is for marketing surfaces.
- **Do** use a gradient class (`bg-gradient-primary`) for a full-screen background such as a sign-in or error page; **don't** put one on a button, card or form control.
- **Don't** "fix" the #0D0D0D black or the dimmed disabled colors; both are deliberate.
- **Don't** fake a disabled state with opacity; use the disabled tokens.
- **Do** check every new screen in Light and Dark.
