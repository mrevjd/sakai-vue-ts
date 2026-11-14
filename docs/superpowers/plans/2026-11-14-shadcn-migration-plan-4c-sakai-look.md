# Sakai Look and Feel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page, component and setting looks and feels exactly like the Sakai template on `main` under each PrimeVue preset (Aura by default, Lara and Nora when picked), in light and dark mode, built with shadcn-vue and Tailwind only.

**Architecture:** One token layer, then components. The preset design tokens (`@primeuix/themes` 2.0.3, the version `main` used) are resolved once into committed data: CSS custom properties per preset and mode, whose values reference the runtime palette variables. `applyTheme()` writes them on `<html>` alongside the palette scales it already writes. Tailwind exposes the scales (`surface-0` to `surface-950`, `primary-50` to `primary-950`) and the utilities Sakai's pages used (the `tailwindcss-primeui` vocabulary), so the original page classes return verbatim. The vendored shadcn components' variant classes then read the component tokens through Tailwind arbitrary values. Acceptance for every task is a screenshot comparison against a build of `main`, not code reading alone.

**Tech Stack:** Vue 3.5, TypeScript 6, Tailwind 4.3, shadcn-vue 2.8.2 on Reka UI 2.10.4, Vitest 4.1, Bun; Playwright 1.60 with its cached Chromium (already on this machine, used only from outside the project) for screenshots.

**Spec:** `docs/superpowers/specs/2026-09-12-shadcn-vue-migration-design.md`, section 11 (the user's decisions: no gaps; a surface scale; reproduce the preset look; PrimeIcons glyphs; "the look and feel of the sakai template with all its colors, spacing, fonts, settings etc ported to use shadcn-vue").

**Gap list:** the "Look (4c)" rows L1 to L150 in `.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/parity-gaps-final.md`, grouped 1 to 14. Each task below owns a set of rows; the rows carry the original value, its token source and the required end state.

**Runs after:** Plan 4b (behaviour). **Runs before:** Plan 5 (shell, docs, gate). Shell look rows (L99 sidebar icons, L107 configurator panel, L108 masks in the shell, L111 profile popup per preset) are delivered by Plan 5's shell task on this plan's tokens; this plan supplies the tokens they need.

## Global Constraints

- shadcn-vue and Tailwind only: no PrimeVue runtime, no `@primeuix/*` import, no PrimeVue CSS copied into the app. Token values are data with a provenance comment, as `src/layout/presets.ts` already is.
- References (read-only): `/home/evan/.claude/jobs/b0bbb9a0/tmp/primevue-ref/` holds `@primeuix-themes` (tokens), `@primeuix-styles` (PrimeVue's component CSS, read to learn which token drives which property), `@primeuix-styled` (how PrimeVue turns tokens into CSS variables), `primevue`, `@primevue/core`, `tailwindcss-primeui` 0.6.1 (the Tailwind vocabulary Sakai used) and `primeicons` 7.0.0 (raw SVGs, MIT).
- The original is `git show main:<path>`, and as a running build: `/tmp/b0bbb9a0-parity/main-dist` served on port 4802 (rebuild from `/tmp/b0bbb9a0-parity/main-src` if missing; it must be built outside `~/.claude`, where an ancestor `.gitignore` stops Tailwind scanning).
- Vendored files under `src/components/ui` change as this plan says; each changed file keeps its exports and gains no logic beyond styling.
- Bun only; tests select by `data-slot`, ARIA or role; never weaken or skip a test; no em dashes; comments say why; no AI attribution; stage by name; never stage `.superpowers/`.
- No new dependency. Playwright and Chromium are used from the main checkout's `node_modules` by scripts that live outside the repository.

## Review Focus

- Switching preset at runtime: every component restyles with no reload (Aura to Lara to Nora and back), in both modes.
- Switching primary or surface palette: the surface and primary scales and every token that references them update.
- Dark mode: PrimeVue's dark values, not light values on a dark background.
- The `noir` primary, where primary shades come from the surface scale.
- Small screens: the original's responsive sizes (for example dialog widths at 75vw).

---

### Task 1: Screenshot comparison harness

**Files:** outside the repository only: `/home/evan/.claude/jobs/b0bbb9a0/tmp/parity/compare.mjs` and its output folder.

- [ ] Write `compare.mjs`: given a list of routes, for each of light and dark, each preset (Aura, Lara, Nora) and two widths (1280 and 390), screenshot the original (port 4802) and the port (a build of the branch's committed HEAD served on port 4803, rebuilt by the script from `git archive HEAD` into `/tmp/b0bbb9a0-parity/port-src` with the worktree's `node_modules` symlinked), and write side-by-side PNGs (original left, port right) per route, mode, preset and width.
- [ ] Setting state on the original: dark mode through the `layoutConfig` localStorage key (main restores `darkTheme` on mount); the preset by opening the palette button and clicking the preset (main does not apply a stored preset on load). On the port: the `layoutConfig` key for both.
- [ ] Wait for network idle and fonts (`document.fonts.ready`) before each shot; disable animations with an injected stylesheet so the two sides are comparable.
- [ ] Verify by running it on `/` and `/uikit/button` and reading the images.

Every later task runs `compare.mjs` on the routes it touches, attaches the image paths to its report, and the task reviewer (a model that reads images) compares them.

### Task 2: Preset token data and runtime write

**Files:**

- Create: `src/layout/tokens/aura.ts`, `lara.ts`, `nora.ts` (generated data), `src/layout/tokens/index.ts`
- Modify: `src/utils/theme.ts`, `src/layout/composables/theme.ts`, `src/utils/theme.test.ts`
- Generator: `/home/evan/.claude/jobs/b0bbb9a0/tmp/parity/gen-tokens.mjs` (outside the repository)

- [ ] Write the generator: load each preset from the reference copy, and produce, for the components this template uses (button, badge, tag, chip, avatar, message, toast, inputtext, textarea, select, multiselect, autocomplete, listbox, checkbox, radiobutton, toggleswitch, slider, rating, knob, colorpicker, datepicker, inputnumber, inputgroup, floatlabel, password, selectbutton, togglebutton, treeselect, tree, datatable, paginator, dataview, menu, tieredmenu, contextmenu, megamenu, menubar, panelmenu, breadcrumb, steps, tabs, dialog, drawer, popover, confirmpopup, confirmdialog, tooltip, fileupload, progressbar, skeleton, scrollpanel, accordion, panel, fieldset, divider, splitter, toolbar, card, carousel, galleria, timeline, orderlist, picklist, overlaybadge, editor) plus the preset's `primitive` and `semantic` sections, a flat record of CSS custom properties for `common`, `light` and `dark`. Name each variable after its token path in PrimeVue's own convention (`--p-button-padding-x`, `--p-form-field-border-color`), and turn each `{reference}` into `var(--p-reference)`, so a token that points at `{primary.color}` follows the runtime palette. Read `@primeuix-styled` to reproduce its naming and reference rules exactly.
- [ ] Emit each preset as a TypeScript module with a header comment: source package and version, date, and that the file is generated (do not hand-edit; rerun the generator).
- [ ] Test first in `src/utils/theme.test.ts`: `themeVars()` for Aura light includes `--p-button-padding-x` and resolves `--p-button-primary-background` to `var(--p-primary-color)`; Lara and Nora differ from Aura where the token sources differ (for example the focus ring); dark mode selects the dark scheme.
- [ ] Extend `themeVars()` to merge the chosen preset's `common` and scheme records, and to write the full primary scale (`--p-primary-50` to `--p-primary-950`) and surface scale (`--p-surface-0` to `--p-surface-950`) from the picked palettes, with `noir`'s primary scale taken from the surface scale as PrimeVue's noir does. The shadcn tokens (`--primary`, `--background`, `--card`, ...) keep their current mapping, now expressed through the same semantic variables.
- [ ] Verify: type-check, lint, the theme tests, the full suite, build; then `compare.mjs` on `/` to confirm nothing regressed visibly.

### Task 3: Surface and primary scales and the Sakai Tailwind vocabulary (group 13, group 14, L148)

**Files:** `src/assets/tailwind.css`; every page and component file whose classes the spec 5.11 map rewrote.

- [ ] In `tailwind.css`, expose `--color-surface-0` to `--color-surface-950` and `--color-primary-50` to `--color-primary-950` in `@theme inline` from the `--p-` variables, and reproduce, by reading `tailwindcss-primeui` 0.6.1's `v4` folder, every utility Sakai's pages used (for example `text-muted-color`, `text-color`, `bg-emphasis`, `bg-highlight`, `rounded-border`, `border-surface`, `text-primary-contrast`, `text-primary-emphasis`, `bg-primary`, `text-primary`), each defined on the `--p-` variables.
- [ ] Restore the original class strings verbatim wherever the port rewrote a `surface-N`, `primary-N` or `tailwindcss-primeui` class to a shadcn token: rows L131 to L147 name them; `git diff main -- <file>` shows each rewrite. Code blocks (L148) read `--p-` surface shades as `main`'s variables did.
- [ ] Verify with `compare.mjs` on `/`, `/landing`, `/blocks/free`, `/auth/login`, `/auth/access`, `/auth/error`, `/pages/notfound`, light and dark, Aura.

### Tasks 4 to 14: components, one look group each

Each task restyles the vendored shadcn components (and the local wrappers in `src/components`) for its group so they draw from the `--p-` component tokens exactly as PrimeVue's component CSS (`@primeuix-styles/dist/<component>`) uses them: the same token on the same property, for every state (hover, active, focus-visible, disabled, invalid, checked, selected) and every variant the pages use. Severity and outline variants map to PrimeVue's per-severity tokens. Sizes come from tokens, never from fixed Tailwind sizes, so Lara and Nora change them.

| Task | Group                                                                                                                                                                                                                                                                   | Rows                                     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 4    | 1 Button (all variants, sizes, icon-only, raised, rounded, text, outlined, link, groups, SplitButton)                                                                                                                                                                   | L1-L16                                   |
| 5    | 2 Badge, Tag, Chip, Avatar, OverlayBadge, ProgressBar, Skeleton, ScrollPanel, ScrollTop                                                                                                                                                                                 | L17-L33                                  |
| 6    | 3 Message, Toast                                                                                                                                                                                                                                                        | L34-L38                                  |
| 7    | 5 Form controls (Input, Textarea, Select, MultiSelect, AutoComplete, Listbox, Checkbox, RadioButton, ToggleSwitch, Slider, Rating, Knob, ColorPicker, DatePicker, InputNumber, InputGroup, FloatLabel, Password, SelectButton, ToggleButton, TreeSelect, Label, Editor) | L42-L68                                  |
| 8    | 6 DataTable, Paginator, DataView                                                                                                                                                                                                                                        | L69-L82                                  |
| 9    | 7 Menus and popups (Menu, TieredMenu, ContextMenu, MegaMenu, Menubar, PanelMenu, Breadcrumb, Steps, Tabs)                                                                                                                                                               | L83-L98                                  |
| 10   | 8 Overlays (Tooltip, Dialog, Drawer, Popover, ConfirmPopup, ConfirmDialog, masks outside the shell)                                                                                                                                                                     | L100-L106, L108                          |
| 11   | 11 Lists, media, timeline, panels, card, tree (OrderList, PickList, Carousel, Galleria, Timeline, Card, Tree, Accordion, Panel, Fieldset, Divider, Splitter, Toolbar)                                                                                                   | L114-L127                                |
| 12   | 4 FileUpload and Chart; 12 Dashboard, Landing, Auth, NotFound                                                                                                                                                                                                           | L39-L41, L128-L130                       |
| 13   | 10 Icons: PrimeIcons glyphs as local components                                                                                                                                                                                                                         | L113, and the brand marks of B94 and S4  |
| 14   | 9 Presets: Lara and Nora specifics, focus rings, layout tokens                                                                                                                                                                                                          | L109-L112 (shell parts handed to Plan 5) |

For each of Tasks 4 to 14:

- [ ] Read the task's rows, the PrimeVue component CSS for each component in the group, and the three presets' tokens for it.
- [ ] Where a component has behaviour that a style change could break (focus handling, open state), keep its existing tests green; add a test only where the task adds a state hook (for example a `data-severity` attribute a variant now keys on).
- [ ] Restyle; keep each vendored component's public props, slots and exports.
- [ ] Task 13 specifically: replace the Lucide re-exports in `src/components/icons.ts` with local components built from `primeicons` 7.0.0's raw SVGs (`raw-svg/<name>.svg`, MIT, licence kept in a header comment), one per glyph the template uses, keeping every export name, so no caller changes. `pi-star-fill` and the brand marks (Prime, GitHub, Discord, Facebook, Google, Microsoft) come from the same set.
- [ ] Run `compare.mjs` on every route that uses the group, light and dark, all three presets, both widths; fix until the port matches; attach the image paths.
- [ ] Verify: type-check, lint, full test, build, prettier on touched files. Commit per component or per coherent sub-group.

### Task 15: Full visual sweep

- [ ] Run `compare.mjs` on every route in `src/router/index.ts`, light and dark, all three presets, both widths. List every remaining difference as a row, fix them in one wave, and rerun until clean or until a difference is a question for the user (stated as such).
- [ ] Verify the full suite, type-check, lint, build.
