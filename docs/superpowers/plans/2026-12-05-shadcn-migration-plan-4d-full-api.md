# Full PrimeVue API Implementation Plan (Plan 4d)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every ported component exposes the full PrimeVue 4.5.5 public API (props with defaults, emits and payloads, slots and scopes, exposed and service methods) in PrimeVue's markup shape, and every page uses it, with no PrimeVue code at runtime.

**Architecture:** Foundations first (a config provider for locale, z-index, input variant and filter match modes; a Fluid provider; one BaseInput contract; PrimeVue's ButtonProps; FilterMatchMode, FilterOperator and FilterService; overlay and message helpers). Then PrimeVue-API wrappers over the shadcn-vue parts the pages use directly, each moving its pages. Then DataTable and TreeTable as PrimeVue-shaped facades (`<DataTable :value :dataKey>` with `<Column>`, `<ColumnGroup>` and `<Row>` children, read from the default slot as PrimeVue's HelperSet does) over the existing TanStack engine, which keeps its 4b behaviour; the remaining DataTable features land one interaction model per task. Then the per-component API sweeps, ordered so that every page renders and every test passes after each task.

**Tech Stack:** Vue 3.5, TypeScript 6 strict, TanStack Table 9.2.4 (engine under the DataTable facade), shadcn-vue 2.8.2 on Reka UI 2.10.4, Tailwind 4.3, `@lucide/vue` 1.45.0 icons through `src/components/icons.ts`, Vitest 4.1 with jsdom, Bun.

**Spec:** `docs/superpowers/specs/2026-09-12-shadcn-vue-migration-design.md`, section 11 (items 11.1 no gaps, 11.5 full API, 11.6 no PrimeVue at runtime, 11.7 the API shape, 11.8 the user's answers on this plan's draft: the five directives, the items ruled out before 11.5 brought back, PrimeVue's component names, `ui/tabs` and `ui/resizable` removed). Requirements per component come from the Plan 4d audit at `/home/evan/.claude/jobs/b0bbb9a0/tmp/plan-4d-audit.md` (section 2, with index.d.ts line references) and from the ledger `.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/progress.md` (every "Plan 4d carry" line is a requirement, every "Ruling:" line binds). This plan copies each task's items so a task brief is self-contained; where this plan and the audit disagree, this plan wins (it corrects the audit against PrimeVue's runtime source, see "Source over d.ts" below).

**Adaptation of the writing-plans format (read this first):** the port adds roughly 1,300 API items. Writing every body would make the plan a transcript of the program. So this plan gives exact code for the shared interfaces every task relies on (config, Fluid, BaseInput, ButtonProps, filter API, overlay and message helpers, the Column facade's types, the DataTable event types, the Paginator's PrimeVue props) and one worked example per pattern: a prop and a slot (Task 5, Tag), an emit (Task 6, Checkbox), a slot carried through the facade (Task 9, Column `body`) and an exposed method (Task 37, Popover `toggle`). For everything else each task gives the complete item list with PrimeVue's default, payload or scope and its `index.d.ts` line, plus the PrimeVue source file to port from. The implementer turns each item into a failing test and then code. "Complete" is literal: an item in a task's list that has no test or no code at the end of the task is a gap, and the task is not done.

**Runs after:** Plan 4b (all its tasks, including Task 23, Timeline/Tabs/Splitter with its fix round that deletes the vendored `src/components/ui/tabs` and `src/components/ui/resizable`, and Task 24, demo images and `THIRD_PARTY_NOTICES.md`). **Runs before:** Plan 4c (look), which styles the markup this plan adds; see "Look work for Plan 4c" at the end.

**Execution models:** Task 9 (the DataTable facade) is an architecture task: its implementer runs on the `fable` model. Every other task's implementer runs on `opus`. Every task reviewer runs on `sonnet`.

## Global Constraints

- **No PrimeVue at runtime** (11.6): no PrimeVue or PrimeFaces package, stylesheet, font or hosted file; no `@primeuix/*` import. Logic ported from PrimeVue's MIT source is credited: each task that ports logic adds or extends its entry in `THIRD_PARTY_NOTICES.md` (created by Plan 4b Task 24).
- **Reference, read-only:** PrimeVue 4.5.5 at `/home/evan/.claude/jobs/b0bbb9a0/tmp/primevue-ref/` (`primevue/<component>/index.d.ts` for the API, `primevue/<component>/index.mjs` and `Base<Component>.vue` for behaviour and defaults, `@primevue/core/` for BaseInput, BaseEditableHolder, config, api and utils). The original pages: `git show main:<path>`.
- **Source over d.ts:** a prop's default and whether it exists come from the component's `Base*.vue` props block (or the `props:` block of `index.mjs`), not the d.ts `@defaultValue`. Names that exist only in the d.ts are not added (audit Appendix C: Message `sticky`, Toast `message`, SelectButton `focus`/`blur`, Timeline `layout` default is `vertical`, ToggleButton labels are `Yes`/`No`). Names the source declares but never reads (DataTable `breakpoint`) are added as props with no behaviour. Emits the source declares but the d.ts omits are added (DataTable `update:totalRecords`, PickList and OrderList `focus` and `blur`).
- **Out of scope by ruling or spec:** `pt`, `ptOptions`, `unstyled`, `dt` (progress.md:148); look, meaning colour, size, padding, radius, shadow and animation, is Plan 4c's; the `p-*` class contract and `data-pc-*` attributes (audit section 5); the theme engine functions; `@primevue/forms` (`formControl` is accepted with PrimeVue's no-Form behaviour, Task 2); Dialog `_instance` and `dialogRef` (DynamicDialog only, which is not ported; progress.md:209); SplitButton `buttoncontent` (progress.md:177 and 11.8: PrimeVue declares it but never renders it). The other items progress.md:209 left out (Dialog `baseZIndex`/`autoZIndex`, ConfirmationService with `$confirm`, the ConfirmPopup overlay event bus) are in scope by 11.8 (Tasks 2 and 38).
- **Functional PrimeVue defects are not copied; quirks that do not break function are copied.** Every ruled defect in progress.md stays ruled (for example :91, :120, :158, :159, :172, :173, :185, :208, :239, :249, :295, :304, :321, :347, :356, :373, :374, :401, :428, :440, :451). A new defect found while porting is reported in the task report with the PrimeVue source line and a one-line reason, and is not copied; a quirk is copied.
- **Icons:** icon props take a Vue component (a Lucide component exported from `src/components/icons.ts`), typed `Component | undefined`, never a class string (11.7). Default icons come from `src/components/icons.ts`; add an export there when a component needs a glyph it lacks.
- **Bun only:** `bun install`, `bun run <script>`, `bunx <tool>`. Never npm, npx or yarn; never bare `bun test` or `bun build`.
- **Dependencies:** ask before adding any. VirtualScroller (Task 19), every drag and drop (Tasks 17, 18, 29) and the five directives (Tasks 45 to 47) are built locally from PrimeVue's source and DOM events; no package is added for them.
- **Directives** live in `src/directives/` and are registered the way `vTooltip` is: exported as a `vName` object directive and imported per file into `<script setup>`, so `v-name` resolves locally (no global registration).
- **Test first, red then green:** each item with logic gets a failing test that states PrimeVue's behaviour (cite the PrimeVue source line in the test name or a comment), then the code. A pure markup item (a `data-*` hook, a slot that only renders content) still gets a test that the slot renders or the attribute is set. Tests select by `data-slot`, ARIA attributes or role, never Tailwind classes. Keyboard behaviour is tested by dispatching the key on the focused element and asserting focus or state.
- **Never weaken, skip or delete a test** to go green. A test whose expectation encoded a gap is corrected to PrimeVue's behaviour and the task report says so, naming the test.
- **Fake timers:** under `vi.useFakeTimers()` a raw `dispatchEvent` reaching a Vue listener needs `vi.useFakeTimers({ toFake: [...] })` without `Date` (Vue skips a listener attached at the same `Date.now()` as the event; progress.md Task 15b).
- **Browser check for jsdom-only reasoning:** any behaviour about layout, scrolling, sizing, pointer drags, focus order or event dispatch order that a test asserts from jsdom alone is checked in Chromium against `main`'s build before the task closes (progress.md Task 17 lesson). Harness, all outside the repository:
    ```bash
    mkdir -p /tmp/b0bbb9a0-parity/main-src
    git archive main | tar -x -C /tmp/b0bbb9a0-parity/main-src
    ln -sfn /data/Projects/sakai-vue-ts/node_modules /tmp/b0bbb9a0-parity/main-src/node_modules
    cd /tmp/b0bbb9a0-parity/main-src && ./node_modules/.bin/vite build --outDir ../main-dist
    cd /tmp/b0bbb9a0-parity/main-src && ./node_modules/.bin/vite preview --outDir ../main-dist --port 4802
    ```
    Drive it with Playwright from a script outside the repository that imports `/data/Projects/sakai-vue-ts/node_modules/playwright/index.mjs`; run the port with `bun run dev` from the worktree (or a `vite preview` of a branch build on 4803) and compare. Reuse `/tmp/b0bbb9a0-parity/main-dist` when it exists. Put the steps and results in the task report.
- **Files:** each file under about 500 lines; split by responsibility before a file crosses it. `<script setup lang="ts">`, Composition API, TypeScript strict.
- **Every component is imported explicitly** (no auto-import plugin): a missing import only warns at runtime, so every page migration is followed by a test or a Chromium load of the page that would show "Failed to resolve component" (assert no Vue warn in a mount test: spy `console.warn`).
- **Vendored `src/components/ui`** changes only when the behaviour cannot be reached through props or a local wrapper, with a comment saying why. Wrappers live in `src/components` (families in a folder with an `index.ts`).
- **Writing:** comments say why, never what; no em dashes anywhere (code, comments, tests, commits, reports); match the surrounding file's conventions.
- **Git:** stage files by name, never `.superpowers/` or `components.d.ts`; no amend, reset, rebase or stash; no AI attribution; one commit per task, or one per component when a task spans several; commit messages in the repo's style (`feat:`/`fix:`/`refactor:`/`test:` then what changed). Before each commit, `git status` and `git log -1` to confirm nobody else moved HEAD (another session may share the worktree); stop and report if it moved.
- **Unused files:** a vendored folder or local component that a migration leaves unused is listed in the task report for the user; nothing is deleted without the user's approval (precedent: progress.md, sonner and embla).
- **Pages keep working after every task:** a task that changes a component's public API migrates every caller in the same task (`grep -rn` for the import), so `bun run build` and the full suite pass at each commit.

### Task verification (every task runs all of it; each task lists its covering tests and any Chromium checks)

```bash
bun run test <each covering test file>
bun run type-check
bun run lint
bun run test
bun run build
bunx prettier --check <every touched file>
```

Expected: covering tests pass and were seen failing first; type-check exits 0; lint reports 0 errors; the full suite passes with no Vue "Failed to resolve component" warning; build exits 0; prettier reports no changes needed. Paste the tails of the outputs into the task report.

## Review Focus

The spec says what the API must be, not every way it will be used. These five inputs are the most likely to bite a person copying PrimeVue markup into a project built from this template, and no task's item list exercises them on its own. Each has its test added to the owning task (marked **RF1** to **RF5** there).

- **RF1. Columns that are conditional, looped or wrapped.** `<Column v-if>`, `<Column v-for="col of columns" :key="col.field">` and a `<template>` around columns must render in slot order and update when the condition or the array changes, as PrimeVue's HelperSet reads vnodes in order. A naive "register on mount" facade appends a re-shown column at the end. Test in Task 9.
- **RF2. Nested and function fields.** `field="representative.name"` and `:field="(row) => row.price * 2"` must work for the body value, sorting, the column filter, the global filter and CSV export, through `resolveFieldData`, as on main's TableDoc. Test in Task 9.
- **RF3. No dataKey.** PrimeVue's `dataKey` defaults to null: selection, row expansion and editing then compare rows by `compareSelectionBy` (`deepEquals`) or reference. The port's engine required a row key. A table without `dataKey` must select, expand and edit the right row, including after the data array is replaced by equal copies. Test in Task 14 (selection) and Task 15 (expansion).
- **RF4. Lazy tables whose data arrives later than the event.** With `lazy`, `totalRecords` and async data, a page or sort event must carry the new `first`, `rows`, `sortField` and `filters`; the table must not slice the already-sliced data; and `first` beyond the new total after a filter must clamp as PrimeVue's Paginator does. Test in Task 12.
- **RF5. A non-English locale, changed at runtime.** A locale passed to the config plugin, then changed (PrimeVue's config is reactive), must reach Paginator aria labels, the filter menu's match mode labels, DatePicker day and month names and `firstDayOfWeek`, and the option-list empty messages, without remounting. Test in Task 1 (Paginator, filter labels, DatePicker) and Task 22 (Select messages).

---

## Shared interfaces (exact code; later tasks consume these names)

These are written by Tasks 1, 2, 7 and 9 and quoted here so every task sees the same names.

### Config (Task 1): `src/config/index.ts`

```ts
import { inject, reactive, type InjectionKey, type Plugin } from 'vue';
import { FilterMatchMode } from '@/api/filter';

/** Copy every field of PrimeVueLocaleAriaOptions verbatim from @primevue/core/config/index.d.ts:33-80. */
export interface PrimeVueLocaleAriaOptions {
    trueLabel?: string;
    falseLabel?: string;
    // ... the remaining fields of index.d.ts:33-80, same names and types
}

/** Copy every field of PrimeVueLocaleOptions verbatim from @primevue/core/config/index.d.ts:82-156. */
export interface PrimeVueLocaleOptions {
    startsWith?: string;
    // ... the remaining fields of index.d.ts:82-156, same names and types
    aria?: PrimeVueLocaleAriaOptions;
}

export interface PrimeVueZIndexOptions {
    modal?: number;
    overlay?: number;
    menu?: number;
    tooltip?: number;
}

export interface PrimeVueFilterMatchModeOptions {
    text: string[];
    numeric: string[];
    date: string[];
}

export interface PrimeVueConfiguration {
    /** Turns the v-ripple ink on for every element that carries the directive (Task 47); false by default, as PrimeVue. */
    ripple: boolean;
    /** @deprecated since PrimeVue 4.0, kept because BaseInput still reads it: use inputVariant. */
    inputStyle?: 'filled' | 'outlined';
    inputVariant?: 'filled' | 'outlined';
    locale: PrimeVueLocaleOptions;
    filterMatchModeOptions: PrimeVueFilterMatchModeOptions;
    zIndex: Required<PrimeVueZIndexOptions>;
}

/** Values copied from @primevue/core/config/index.mjs:14-150 (theme, unstyled, pt, ptOptions and csp left out by ruling). */
export const defaultOptions: PrimeVueConfiguration;

export const configKey: InjectionKey<PrimeVueConfiguration>;

/** app.use(Config, options): deep-merges options over defaultOptions (port of @primeuix/utils mergeKeys), provides one reactive config, sets app.config.globalProperties.$primevue = { config }. */
declare const Config: Plugin<[Partial<PrimeVueConfiguration>?]>;
export default Config;

/** PrimeVue's public usePrimeVue(): throws Error('PrimeVue is not installed!') without the plugin, as @primevue/core/config/index.mjs:165. */
export function usePrimeVue(): { config: PrimeVueConfiguration };

/**
 * What components read. Falls back to a module-level reactive copy of defaultOptions when the plugin is absent, so a
 * component mounted alone (every component test, a component copied into another app) still renders; PrimeVue would
 * throw on an undefined $primevue there, a crash rather than behaviour.
 */
export function useConfig(): PrimeVueConfiguration;
```

`src/main.ts` installs it: `app.use(Config)`. `src/test/setup.ts` does not install it (components fall back), except tests that pass a locale.

### Fluid (Task 2): `src/components/Fluid.vue`, `src/composables/useFluid.ts`

```ts
// src/composables/useFluid.ts
import { computed, inject, type ComputedRef, type InjectionKey } from 'vue';
export const fluidKey: InjectionKey<true> = Symbol('fluid');
/** BaseInput's $fluid: the prop when not null or undefined, else whether a <Fluid> ancestor exists (@primevue/core/baseinput/index.mjs:33-36). */
export function useFluid(fluid: () => boolean | null | undefined): ComputedRef<boolean> {
    const parent = inject(fluidKey, undefined);
    return computed(() => fluid() ?? parent === true);
}
```

`Fluid.vue` renders `<div data-slot="fluid"><slot /></div>` and `provide(fluidKey, true)` (primevue/fluid/Fluid.vue).

### BaseInput contract (Task 2): `src/composables/useBaseInput.ts`

```ts
import type { ComputedRef, Ref } from 'vue';

export interface FormControl {
    name?: string;
    novalidate?: boolean;
    [key: string]: unknown;
}

/** BaseEditableHolder (@primevue/core/baseeditableholder/index.mjs:8-33). invalid defaults to undefined, disabled to false. */
export interface BaseEditableHolderProps<T> {
    modelValue?: T;
    defaultValue?: T;
    name?: string;
    invalid?: boolean;
    disabled?: boolean;
    formControl?: FormControl;
}

/** BaseInput (@primevue/core/baseinput/index.mjs:6-19). All three default to null. */
export interface BaseInputProps<T> extends BaseEditableHolderProps<T> {
    size?: 'small' | 'large' | null;
    fluid?: boolean | null;
    variant?: 'outlined' | 'filled' | null;
}

export type EditableEmit<T> = {
    (event: 'update:modelValue', value: T): void;
    (event: 'value-change', value: T): void;
};

export interface EditableHolder<T> {
    value: Ref<T | undefined>;
    writeValue: (value: T) => void;
    /** $filled: isNotEmpty(d_value). */
    filled: ComputedRef<boolean>;
    /** $invalid with no Form present: props.invalid unless formControl.novalidate. */
    invalid: ComputedRef<boolean>;
    /** $formName with no Form present: props.name, else formControl.name, unless formControl.novalidate. */
    formName: ComputedRef<string | undefined>;
}

/** Builds on the existing useEditableHolder (src/composables/useEditableHolder.ts), whose controlled/uncontrolled rule it keeps. */
export function useBaseEditableHolder<T>(props: BaseEditableHolderProps<T>, emit: EditableEmit<T>): EditableHolder<T>;

export interface BaseInput<T> extends EditableHolder<T> {
    /** $variant: props.variant ?? config.inputStyle || config.inputVariant. */
    variant: ComputedRef<'outlined' | 'filled' | undefined>;
    /** $fluid, through useFluid. */
    fluid: ComputedRef<boolean>;
}

export function useBaseInput<T>(props: BaseInputProps<T>, emit: EditableEmit<T>): BaseInput<T>;
```

Every form control renders `data-invalid`, `data-variant` (`filled` when the resolved variant is filled), `data-size` and `data-fluid` hooks on its root for Plan 4c, and `name` (the resolved `formName`) on its native input.

### PrimeVue ButtonProps (Task 2): `src/components/buttonProps.ts`

Replaces `ShadcnButtonProps` (X5).

```ts
import type { ButtonHTMLAttributes, Component, HTMLAttributes, StyleValue } from 'vue';

export type ButtonSeverity = 'secondary' | 'success' | 'info' | 'warn' | 'help' | 'danger' | 'contrast';
export type BadgeSeverity = 'secondary' | 'info' | 'success' | 'warn' | 'danger' | 'contrast';

/** primevue/button/index.d.ts:85-191, icons as components (11.7). Defaults are BaseButton.vue's. */
export interface ButtonProps {
    label?: string | null;
    icon?: Component;
    iconPos?: 'left' | 'right' | 'top' | 'bottom';
    iconClass?: HTMLAttributes['class'];
    badge?: string | null;
    badgeClass?: HTMLAttributes['class'];
    badgeSeverity?: BadgeSeverity | null;
    loading?: boolean;
    loadingIcon?: Component;
    as?: string | Component;
    asChild?: boolean;
    link?: boolean;
    severity?: ButtonSeverity | null;
    raised?: boolean;
    rounded?: boolean;
    text?: boolean;
    outlined?: boolean;
    size?: 'small' | 'large' | null;
    variant?: 'outlined' | 'text' | 'link' | null;
    plain?: boolean;
    fluid?: boolean | null;
    class?: HTMLAttributes['class'];
    style?: StyleValue;
}

/** What every `*ButtonProps` prop of a ported component takes and binds on the Button wrapper. */
export type ButtonPassThroughProps = ButtonProps & Omit<ButtonHTMLAttributes, 'class' | 'style'>;

/** Interim mapping onto the vendored shadcn Button until Plan 4c styles the wrapper from tokens. */
export function shadcnButtonVariant(props: ButtonProps): {
    variant: 'default' | 'outline' | 'secondary' | 'ghost' | 'destructive' | 'link' | 'success' | 'warning' | 'info' | 'help' | 'contrast';
    size: 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm' | 'icon-lg';
};
```

The mapping: `link` or `variant: 'link'` gives `link`; `text` or `variant: 'text'` gives `ghost`; `outlined` or `variant: 'outlined'` gives `outline`; otherwise severity `secondary` to `secondary`, `success` to `success`, `info` to `info`, `warn` to `warning`, `help` to `help`, `danger` to `destructive`, `contrast` to `contrast`, none to `default`. Size `small` to `sm` (`icon-sm` when icon-only), `large` to `lg` (`icon-lg`), none to `default` (`icon`). The wrapper also renders `data-severity`, `data-variant` (resolved `outlined`/`text`/`link`), `data-raised`, `data-rounded`, `data-plain`, `data-size`, `data-fluid`, `data-icon-only`, `data-loading` for Plan 4c; tests assert these, not classes.

### Filter API (Task 2): `src/api/filter.ts`

```ts
/** @primevue/core/api/index.mjs:3-20. */
export const FilterMatchMode = {
    STARTS_WITH: 'startsWith',
    CONTAINS: 'contains',
    NOT_CONTAINS: 'notContains',
    ENDS_WITH: 'endsWith',
    EQUALS: 'equals',
    NOT_EQUALS: 'notEquals',
    IN: 'in',
    LESS_THAN: 'lt',
    LESS_THAN_OR_EQUAL_TO: 'lte',
    GREATER_THAN: 'gt',
    GREATER_THAN_OR_EQUAL_TO: 'gte',
    BETWEEN: 'between',
    DATE_IS: 'dateIs',
    DATE_IS_NOT: 'dateIsNot',
    DATE_BEFORE: 'dateBefore',
    DATE_AFTER: 'dateAfter'
} as const;
export type FilterMatchModeValue = (typeof FilterMatchMode)[keyof typeof FilterMatchMode];

/** @primevue/core/api/index.mjs:22-25. */
export const FilterOperator = { AND: 'and', OR: 'or' } as const;
export type FilterOperatorValue = (typeof FilterOperator)[keyof typeof FilterOperator];

export type FilterRule = (value: unknown, filter: unknown, filterLocale?: string) => boolean;
export type FieldAccessor<T> = string | ((item: T) => unknown);

/** @primevue/core/api/index.mjs:30-260: filter() over fields with resolveFieldData, the built-in rules, register() for custom rules. */
export const FilterService: {
    filter<T>(value: readonly T[] | null | undefined, fields: readonly FieldAccessor<T>[], filterValue: unknown, filterMatchMode: string, filterLocale?: string): T[];
    filters: Record<string, FilterRule>;
    register(rule: string, fn: FilterRule): void;
};
```

The six text rules stay in `src/utils/textFilters.ts` and are what `FilterService.filters` holds for those names; `data-table/filters.ts`'s `MatchMode` becomes `FilterMatchModeValue | (string & {})` so a registered rule is a valid mode, and its `matchModeFns` delegate to `FilterService.filters`.

### Overlay and message helpers (Task 2)

```ts
// src/utils/overlayProps.ts
import type { HTMLAttributes, Ref, StyleValue } from 'vue';
/** The positioning props PrimeVue overlays share (Select, MultiSelect, AutoComplete, DatePicker, Password, TreeSelect, Popover, ColorPicker, menus). */
export interface OverlayProps {
    appendTo?: 'body' | 'self' | string | HTMLElement;
    autoZIndex?: boolean;
    baseZIndex?: number;
    panelClass?: HTMLAttributes['class'];
    panelStyle?: StyleValue;
    overlayClass?: HTMLAttributes['class'];
    overlayStyle?: StyleValue;
}
/** Resolves appendTo as PrimeVue's Portal: 'self' keeps the overlay in place, 'body' or a selector or an element teleports. */
export function resolveAppendTo(appendTo: OverlayProps['appendTo']): 'self' | HTMLElement;
/**
 * ZIndex.set(key, el, baseZIndex || config.zIndex[key]) on show when autoZIndex (PrimeVue's `this.baseZIndex || this.$primevue.config.zIndex.<key>`,
 * dialog/index.mjs:218, popover/index.mjs:138), ZIndex.clear(el) on hide and unmount.
 * Every popup in the port, Reka-based content included, goes through this or ZIndex directly, so the shared stack in
 * src/utils/overlay.ts orders them by opening: a popup opened inside a dialog gets a higher z-index than the dialog.
 */
export function useOverlayZIndex(element: Ref<HTMLElement | null>, key: 'modal' | 'overlay' | 'menu' | 'tooltip', props: Pick<OverlayProps, 'autoZIndex' | 'baseZIndex'>): { set: () => void; clear: () => void };

// src/utils/overlayEventBus.ts
/** Port of primevue/overlayeventbus (an @primeuix/utils EventBus). Overlays emit 'overlay-click' with { originalEvent, target } on a click inside them, so a parent overlay (DataTable's filter menu, Popover) does not treat it as an outside click. */
export interface OverlayClickEvent {
    originalEvent: Event;
    target: EventTarget | null;
}
export const OverlayEventBus: {
    on(type: 'overlay-click', handler: (event: OverlayClickEvent) => void): void;
    off(type: 'overlay-click', handler: (event: OverlayClickEvent) => void): void;
    emit(type: 'overlay-click', event: OverlayClickEvent): void;
};

// src/utils/formatMessage.ts
/** PrimeVue's message props: every '{0}' (then '{1}') replaced, as the components' replaceAll calls do. */
export function formatMessage(template: string | null | undefined, ...values: (string | number)[]): string;
```

Emitters of `overlay-click`, each in its owning task with its PrimeVue source line: Select (Task 22, select/index.mjs:533), MultiSelect (24, :530), AutoComplete (27, :570), TreeSelect (30, :441), DatePicker (31, :2418), Password (33, :368), ColorPicker (35, :558), Popover (37, :316), ConfirmPopup (38, :228), Menu and TieredMenu popups (44, menu/index.mjs:466, tieredmenu/index.mjs:577), DataTable's filter overlay (13, datatable/index.mjs:2885). Listeners: DataTable's filter menu (13, :2913) and Popover (37, :147).

### Paginator props (Task 7): `src/components/Paginator.vue`

```ts
export interface PaginatorPageState {
    page: number;
    first: number;
    rows: number;
    pageCount: number;
}
// defineProps, defaults from primevue/paginator/index.mjs:8-50
interface PaginatorProps {
    totalRecords?: number; // 0
    rows?: number; // 0
    first?: number; // 0
    pageLinkSize?: number; // 5
    rowsPerPageOptions?: number[] | null; // undefined
    template?: string | Record<string, string>; // 'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown'
    currentPageReportTemplate?: string; // '({currentPage} of {totalPages})'
    alwaysShow?: boolean; // true
}
// emits: 'update:first' [first: number], 'update:rows' [rows: number], 'page' [state: PaginatorPageState]
```

The required `pageCount`, `total`, `pageSize`, `pageSizeOptions`, `reportTemplate`, `v-model:page` and `v-model:pageSize` go; the page count is derived as PrimeVue's `Math.ceil(totalRecords / rows)`.

### Column facade (Task 9): `src/components/data-table/column.ts`

```ts
import type { Component, ComponentInternalInstance, HTMLAttributes, InjectionKey, StyleValue, VNode } from 'vue';
import type { FilterMatchModeValue } from '@/api/filter';

export type FieldValue<T = any> = string | ((item: T) => unknown); // eslint-disable-line @typescript-eslint/no-explicit-any

/** primevue/column/index.d.ts:368-562; defaults from BaseColumn (primevue/column/index.mjs props block): reorderableColumn and exportable default true. */
export interface ColumnProps {
    columnKey?: string | null;
    field?: FieldValue | null;
    sortField?: FieldValue | null;
    filterField?: FieldValue | null;
    dataType?: 'text' | 'numeric' | 'date' | (string & {});
    sortable?: boolean;
    header?: string | null;
    footer?: string | null;
    style?: StyleValue;
    class?: HTMLAttributes['class'];
    headerStyle?: StyleValue;
    headerClass?: HTMLAttributes['class'];
    bodyStyle?: StyleValue;
    bodyClass?: HTMLAttributes['class'];
    footerStyle?: StyleValue;
    footerClass?: HTMLAttributes['class'];
    showFilterMenu?: boolean;
    showFilterOperator?: boolean;
    showClearButton?: boolean;
    showApplyButton?: boolean;
    showFilterMatchModes?: boolean;
    showAddButton?: boolean;
    filterMatchModeOptions?: { label: string; value: string }[] | null;
    maxConstraints?: number;
    excludeGlobalFilter?: boolean;
    filterHeaderStyle?: StyleValue;
    filterHeaderClass?: HTMLAttributes['class'];
    filterMenuStyle?: StyleValue;
    filterMenuClass?: HTMLAttributes['class'];
    selectionMode?: 'single' | 'multiple' | null;
    expander?: boolean;
    colspan?: number | null;
    rowspan?: number | null;
    rowReorder?: boolean;
    rowReorderIcon?: Component;
    reorderableColumn?: boolean;
    rowEditor?: boolean;
    frozen?: boolean;
    alignFrozen?: 'left' | 'right';
    exportable?: boolean;
    exportHeader?: string | null;
    exportFooter?: string | null;
    filterMatchMode?: FilterMatchModeValue | (string & {}) | null;
    hidden?: boolean;
}

/** PrimeVue's ColumnNode (primevue/column/index.d.ts:1050) as the facade passes it to slots: the vnode's resolved props and its slot functions. */
export interface ColumnNode {
    props: ColumnProps;
    children: Partial<Record<string, (scope: Record<string, unknown>) => VNode[]>>;
    key?: PropertyKey;
}

/** The registries the facade provides, as DataTable provides $columns and $columnGroups (primevue/datatable/index.mjs:4467-4471). */
export const columnsKey: InjectionKey<Set<ComponentInternalInstance>>;
export const columnGroupsKey: InjectionKey<Set<ComponentInternalInstance>>;
export const rowsKey: InjectionKey<Set<ComponentInternalInstance>>;

/** Port of HelperSet._recursive (@primevue/core/utils/index.mjs:91-140): vnodes of `type` in slot order, through fragments and keyed wrappers. */
export function collectColumns(slotContent: VNode[] | null | undefined, type: 'Column' | 'ColumnGroup' | 'Row', registered: ReadonlySet<ComponentInternalInstance>): VNode[];

/** Port of getVNodeProp (@primevue/core/utils/index.mjs:145-155): camel or kebab key, Boolean '' as true, BaseColumn's default when absent. */
export function columnProp<K extends keyof ColumnProps>(vnode: VNode, prop: K): ColumnProps[K];

/** The ColumnNode a slot receives for a column vnode. */
export function toColumnNode(vnode: VNode): ColumnNode;
```

`Column.vue`, `ColumnGroup.vue` and `Row.vue` declare their props (ColumnGroup: `type?: 'header' | 'footer'`, columngroup/index.d.ts:76; Row: none), inject their registry, add `getCurrentInstance()` on mount and delete it on unmount, and render nothing, as primevue/column/index.mjs:194-210. Their component `name` is `Column`, `ColumnGroup` and `Row`, which `collectColumns` matches.

`src/components/data-table/columnDefs.ts`:

```ts
import type { ColumnDef } from '@tanstack/vue-table';
import type { DataTableFeatures } from './features';
/** Compiles a Column vnode to the engine's ColumnDef: id from columnKey, else field when a string, else the column index; accessor through resolveFieldData; header, cell, filter and meta from the props and slots. */
export function toColumnDef<TData>(vnode: VNode, index: number, context: ColumnDefContext<TData>): ColumnDef<DataTableFeatures, TData>;
export interface ColumnDefContext<TData> {
    /** Row index within the rendered page, as PrimeVue's rowIndex. */
    rowIndex: (row: TData) => number;
    /** Callbacks the body scope carries; Tasks 15 and 16 fill them. */
    rowTogglerCallback: (event: Event, row: TData) => void;
    editorInitCallback: (event: Event, row: TData) => void;
}
```

### DataTable event and model types (Task 9 creates, later tasks append): `src/components/data-table/types.ts`

Copy these verbatim (types only, `any` replaced by the generic `T` where PrimeVue has `T = any`) from `primevue/datatable/index.d.ts`: `DataTableFilterMetaData` (:90), `DataTableOperatorFilterMetaData` (:104), `DataTableFilterMeta` (:118), `DataTableSortMeta` (:128), `DataTableExpandedRows` (:142), `DataTableEditingRows` (:149), `DataTableExportCSVOptions`, `DataTableSortEvent` (:235), `DataTablePageEvent` (:276), `DataTableFilterEvent` (:292), `DataTableRowClickEvent` (:303), `DataTableRowDoubleClickEvent`, `DataTableRowContextMenuEvent`, `DataTableRowSelectEvent` (:336), `DataTableRowUnselectEvent` (:360) and every other `DataTable*Event` interface between :160 and :640 that an emit in this plan names. Task 9 adds the ones its emits use (`DataTableRowClickEvent`, `DataTableFilterMeta` and its parts, `DataTableSortMeta`); each later task adds the ones its emits use, from the same file.

---

### Task 1: Config provider and locale

**Files:**

- Create: `src/config/index.ts`, `src/config/locale.ts` (the `defaultOptions.locale` data, kept apart so `index.ts` stays small), `src/config/config.test.ts`
- Modify: `src/main.ts`; `src/utils/overlay.ts` (replace `MENU_Z_INDEX`, `OVERLAY_Z_INDEX`, `MODAL_Z_INDEX` with `useConfig().zIndex` reads at the call sites); `src/directives/tooltip.ts` (tooltip z-index, tooltip.ts:58); `src/components/data-table/filters.ts` (`MATCH_MODE_LABELS` and `DEFAULT_MATCH_MODES` come from the config's `locale` and `filterMatchModeOptions`); `src/components/Paginator.vue` (aria labels); `src/components/DatePicker.vue` and `src/components/date-picker/*` (day names, month names, `firstDayOfWeek`, `showMonthAfterYear`, today, clear, aria labels); `src/components/file-upload/FileUpload.vue` (choose, upload, cancel, file size types); `src/components/PasswordInput.vue` (prompt, weak, medium, strong labels); `src/components/list/ListItems.vue`, `PickList.vue`, `OrderList.vue` (move button aria labels); `src/components/Carousel.vue`, `Galleria.vue`, `ImagePreview.vue` (previous, next, close, zoom aria); `src/components/tabs/TabList.vue` (the navigators' hard-coded `Previous` and `Next` aria labels become `locale.aria.previous` and `locale.aria.next`); `src/components/ScrollTop.vue` (scrollTop aria); `src/components/StarRating.vue` (star, stars aria); `src/components/tree/*`, `src/components/MultiSelect.vue`, `src/components/Listbox.vue`, `src/components/AutoComplete.vue` (empty and selection messages); `src/components/data-table/DataTableFilterMenu.vue` (filter menu labels: matchAll, matchAny, addRule, removeRule, apply, clear, and the aria labels)
- Test: `src/config/config.test.ts`, plus one locale case in each modified component's existing test file

**Interfaces:**

- Consumes: nothing.
- Produces: `Config` (default export), `usePrimeVue()`, `useConfig()`, `configKey`, `defaultOptions`, `PrimeVueConfiguration`, `PrimeVueLocaleOptions`, `PrimeVueLocaleAriaOptions`, `PrimeVueZIndexOptions`, `PrimeVueFilterMatchModeOptions` (exact code above). `FilterMatchMode` is created here as a dependency of `defaultOptions` (move the constant into `src/api/filter.ts` now; Task 2 adds `FilterOperator` and `FilterService` beside it).

**Items (audit X4, section 2.0; section 5):**

- Config fields: `ripple` (false; read by Task 47's directive), `inputVariant` (null), deprecated `inputStyle` (read by BaseInput's `$variant`), `locale` (the full default object from @primevue/core/config/index.mjs:18-138), `filterMatchModeOptions` (:139-143), `zIndex` (`modal` 1100, `overlay` 1000, `menu` 1000, `tooltip` 1100, :144-149). Reactive: changing `config.locale.x` at runtime updates every component that reads it.
- `usePrimeVue()` throws `PrimeVue is not installed!` without the plugin; `this.$primevue` is set by the plugin.
- Every hard-coded English string or z-index in the files listed above reads the config instead, with the same default text as today (the defaults are PrimeVue's; where the port's text differs from PrimeVue's locale default, PrimeVue's wins and the report lists each change).

**Carried:** progress.md:301 (DatePicker locale part), progress.md:296 ("Locale and the remaining public API go to Plan 4d").

- [ ] **Step 1: Write the failing tests** in `src/config/config.test.ts`: `defaultOptions.zIndex` equals `{ modal: 1100, overlay: 1000, menu: 1000, tooltip: 1100 }`; `defaultOptions.locale.aria.firstPageLabel` equals `'First Page'` (core/config/index.mjs locale block); `app.use(Config, { locale: { accept: 'Oui' } })` keeps every other default (deep merge); `usePrimeVue()` inside a component of an app without the plugin throws `PrimeVue is not installed!`; `useConfig()` without the plugin returns the defaults. **RF5:** mount Paginator inside an app with `Config` and `locale.aria.nextPageLabel = 'Suivant'`, assert the next button's `aria-label`, then set `config.locale.aria.nextPageLabel = 'Page suivante'` and assert it updates after `nextTick`; same pattern for the filter menu's match mode option label (`locale.contains`) and for DatePicker's month name (`locale.monthNames[0]`) and `firstDayOfWeek: 1` (first header cell is Mo).
- [ ] **Step 2: Run** `bun run test src/config/config.test.ts`. Expected: FAIL, module `@/config` not found.
- [ ] **Step 3: Implement** `src/config/index.ts` and `locale.ts` to the interface above; port `mergeKeys` from `@primeuix-utils` (read its source in the reference folder). Install in `src/main.ts`.
- [ ] **Step 4: Sweep the listed files** to read `useConfig()`; one locale assertion per component in its existing test file, failing first.
- [ ] **Step 5: Task verification** (covering: `src/config/config.test.ts` and every touched component test).
- [ ] **Step 6: Commit** (`feat: config provider with PrimeVue's locale, zIndex, inputVariant and filterMatchModeOptions; components read it`).

### Task 2: Shared input, button, filter and overlay contracts

**Files:**

- Create: `src/components/Fluid.vue`, `src/composables/useFluid.ts`, `src/composables/useBaseInput.ts`, `src/api/filter.ts` (extend), `src/utils/overlayProps.ts`, `src/utils/overlayEventBus.ts`, `src/utils/formatMessage.ts`, and tests `src/components/Fluid.test.ts`, `src/composables/useBaseInput.test.ts`, `src/composables/useEditableHolder.test.ts`, `src/api/filter.test.ts`, `src/utils/overlayProps.test.ts`, `src/utils/overlayEventBus.test.ts`, `src/utils/formatMessage.test.ts`
- Modify: `src/components/buttonProps.ts` (ButtonProps; `ShadcnButtonProps` stays exported until Task 3 retypes its users, then Task 3 removes it); `src/components/data-table/filters.ts` (`MatchMode`, `FilterOperator` types from `src/api/filter.ts`); `src/utils/filterOptions.ts` (delegate to `FilterService.filter`); `src/utils/optionAccess.ts`
- Test: as listed

**Interfaces:**

- Consumes: `useConfig()` (Task 1).
- Produces: `Fluid`, `fluidKey`, `useFluid`, `useBaseEditableHolder`, `useBaseInput`, `BaseEditableHolderProps`, `BaseInputProps`, `FormControl`, `EditableEmit`, `ButtonProps`, `ButtonPassThroughProps`, `ButtonSeverity`, `BadgeSeverity`, `shadcnButtonVariant`, `FilterMatchMode`, `FilterOperator`, `FilterService`, `FilterRule`, `FieldAccessor`, `OverlayProps`, `resolveAppendTo`, `useOverlayZIndex`, `OverlayEventBus`, `OverlayClickEvent`, `formatMessage` (exact code above).

**Items:**

- Fluid (audit X3, section 3): `Fluid` with a default slot (fluid/index.d.ts:100); `useFluid` as above.
- BaseInput and BaseEditableHolder (X2, X9): `defaultValue`, `name`, `invalid` (undefined), `disabled` (false), `formControl` (undefined; `formControl.name` names the field when `name` is absent, `formControl.novalidate` suppresses `invalid` and the name, baseeditableholder/index.mjs:112-131), `size`, `fluid`, `variant` (null), emit `value-change`, `$filled`, `$invalid`, `$variant`, `$fluid`.
- ButtonProps (X5) as above, and `shadcnButtonVariant`.
- FilterMatchMode, FilterOperator, FilterService (`filter`, `filters`, `register`) as above, from @primevue/core/api/index.mjs:3-260. `FilterService.filters.in`, `between`, `lt`, `lte`, `gt`, `gte`, `dateIs`, `dateIsNot`, `dateBefore`, `dateAfter` ported from :130-250 (the data table's existing date and number rules are replaced by these, keeping the existing data-table filter tests green).
- Overlay props (X6) and `formatMessage` (X8) as above.
- The overlay event bus (X11; 11.8 brings back ConfirmPopup's use of it) as above: `on`, `off`, `emit` with handlers called in registration order and a handler removed by `off` not called again, as @primeuix/utils EventBus. Each emitter and listener is wired in its owning task (list above).

**Carried:** progress.md:343, items "optionAccess optionValue/optionLabel follow resolveFieldData (primitive option with a string key gives undefined; dotted paths)" and "a direct useEditableHolder unit test" and "inputClass string | object" (as the `HTMLAttributes['class']` type wherever an `inputClass` prop is declared from now on).

- [ ] **Step 1: Write the failing tests.** `Fluid.test.ts`: an input-like test component using `useFluid(() => props.fluid)` reports true inside `<Fluid>`, false outside, false inside `<Fluid>` with `fluid: false`. `useBaseInput.test.ts`: uncontrolled with `defaultValue: 'a'` writes emit `value-change` but not `update:modelValue`; controlled emits both; `variant` resolves `filled` from `config.inputVariant` when the prop is null and the prop wins otherwise; `invalid: true` with `formControl: { novalidate: true }` gives `invalid` false and `formName` undefined; `formControl: { name: 'email' }` with no `name` gives `formName` `'email'`. `useEditableHolder.test.ts`: the controlled rule and the empty-to-undefined rule (progress.md:338) directly. `filter.test.ts`: `FilterService.filter(rows, ['representative.name'], 'amy', 'contains')` matches the nested field; `register('custom', fn)` then `filter(..., 'custom')` uses it; `between` with `[null, 5]` passes every row as PrimeVue (:146-153). `overlayProps.test.ts`: `resolveAppendTo('self')`, `('body')`, a selector and an element; `useOverlayZIndex` on an empty stack sets `1001` for `overlay` with no `baseZIndex` and `6` with `baseZIndex: 5` (the base replaces the config value, then ZIndex adds one), and clears on unmount; two overlays set in order get increasing z-indexes. `overlayEventBus.test.ts`: `emit` reaches every handler registered with `on` and none removed with `off`. `formatMessage('{0} results are available', 3)`. `optionAccess.test.ts`: a primitive option with a string key gives undefined, `optionLabel({ a: { b: 'x' } }, 'a.b')` gives `'x'`.
- [ ] **Step 2: Run** each new test file. Expected: FAIL (modules missing or assertions failing).
- [ ] **Step 3: Implement** to the interfaces above. `useBaseInput` wraps `useEditableHolder`; `FilterService.filter` uses `resolveFieldData` from `src/utils/fieldSort.ts`.
- [ ] **Step 4: Task verification** (covering: the seven new test files, `src/utils/optionAccess.test.ts`, `src/components/data-table/filters.test.ts`, `src/utils/filterOptions.test.ts`).
- [ ] **Step 5: Commit** (`feat: Fluid provider, BaseInput contract, PrimeVue ButtonProps, FilterMatchMode/FilterOperator/FilterService, overlay helpers and the overlay event bus`).

### Task 3: Button and ButtonGroup wrappers; PrimeVue button props everywhere

**Files:**

- Create: `src/components/Button.vue`, `src/components/ButtonGroup.vue`, `src/components/Button.test.ts`, `src/components/ButtonGroup.test.ts`
- Modify: `src/components/buttonProps.ts` (remove `ShadcnButtonProps` once unused); `src/components/Dialog.vue` (`closeButtonProps` default `{ severity: 'secondary', rounded: true, text: true }`, `maximizeButtonProps` same, primevue/dialog BaseDialog.vue); `src/components/SplitButton.vue` (`buttonProps`, `menuButtonProps` typed `ButtonPassThroughProps`, rendered through the new Button; `fluid` default null through `useFluid`); `src/composables/useConfirm.ts` and `src/components/confirmButton.ts` (`acceptProps`, `rejectProps` typed `ButtonPassThroughProps`; port-only `acceptVariant`/`rejectVariant` replaced by the PrimeVue props, callers updated); their tests
- Test: `src/components/Button.test.ts`, `ButtonGroup.test.ts`, `Dialog.test.ts`, `SplitButton.test.ts`, `src/composables/useConfirm.test.ts`

**Interfaces:**

- Consumes: `ButtonProps`, `ButtonPassThroughProps`, `shadcnButtonVariant`, `useFluid` (Task 2); `useConfig()` for nothing here.
- Produces: `Button` (props `ButtonProps`, slots `default` with `{ class, a11yAttrs }`, `icon` with `{ class }`, `loadingicon` with `{ class }`); `ButtonGroup` (default slot). Every later `*ButtonProps` prop is typed `ButtonPassThroughProps` and bound with `<Button v-bind="props.xButtonProps">`.

**Items (audit 2.x Button and ButtonGroup; button/index.d.ts):**

- Props: `label` (null) L97; `icon` (Component) L101; `iconPos` ('left') L106; `iconClass` L110; `badge` L114; `badgeClass` L118; `badgeSeverity` ('secondary') L122; `loading` (false) L127; `loadingIcon` (Component, default `IconSpinner`) L131; `as` ('BUTTON') L136; `asChild` (false) L141; `link` (false) L146; `severity` (null) L150; `raised` (false) L155; `rounded` (false) L160; `text` (false) L165; `outlined` (false) L170; `size` (null: small, large) L174; `variant` (undefined: outlined, text, link) L179; `plain` (false) L185; `fluid` (null, through `useFluid`) L190.
- Slots: `default` L230 (replaces label, icon and badge; scope `{ class, a11yAttrs }` with `a11yAttrs` `{ 'aria-label': defaultAriaLabel, 'aria-disabled': disabled }`); `icon` L245 (`{ class }`); `loadingicon` L255 (`{ class }`).
- Behaviour from primevue/button/index.mjs: `disabled` attribute is `$attrs.disabled || $attrs.disabled === '' || loading`; `defaultAriaLabel` is `label` plus `' ' + badge` when a badge is set, else `$attrs.ariaLabel`; the badge renders the Badge wrapper (Task 5) with `badgeSeverity` and `badgeClass`, so until Task 5 a minimal `data-slot="button-badge"` span (Task 5 swaps it); `iconPos` top and bottom render the icon above or below the label (`data-icon-pos`); `loading` shows the loading icon in place of the icon and sets `data-loading`; `asChild` renders the default slot only with the computed attributes, as PrimeVue's `asChild` branch.
- ButtonGroup: default slot L90, `role="group"`.

**Carried:** progress.md:340 ("SplitButton fluid injection from it"), audit SplitButton difference "fluid defaults to false where PrimeVue defaults to null".

- [ ] **Step 1: Write the failing tests** in `Button.test.ts`: label renders; `severity: 'danger', outlined: true` sets `data-severity="danger"` and `data-variant="outlined"`; `variant: 'text'` sets `data-variant="text"`; `badge: '2', label: 'Emails'` gives `aria-label="Emails 2"`; `loading` disables the button and renders the `loadingicon` slot; `iconPos: 'right'` puts the icon after the label in DOM order; `icon` without `label` sets `data-icon-only`; inside `<Fluid>` it sets `data-fluid`; `asChild` renders the slot with the attributes. Retype tests: Dialog's close button has `data-severity="secondary"`, `data-variant="text"`, `data-rounded`; SplitButton inside `<Fluid>` sets `data-fluid`; `useConfirm` with `acceptProps: { severity: 'danger' }` renders the accept button with `data-severity="danger"`.
- [ ] **Step 2: Run** the test files. Expected: FAIL.
- [ ] **Step 3: Implement** `Button.vue` over the vendored `ui/button` `Button` with `shadcnButtonVariant`, and the retypes. Port the markup order and attribute logic from primevue/button/index.mjs.
- [ ] **Step 4: Task verification** (covering: the five test files).
- [ ] **Step 5: Commit** (`feat: Button and ButtonGroup with PrimeVue's API; every *ButtonProps prop takes PrimeVue Button props`).

### Task 4: Pages and local components move to Button and ButtonGroup

**Files:**

- Modify (pages, as main renders them; read `git show main:<path>` for each): `src/components/dashboard/BestSellingWidget.vue`, `NotificationsWidget.vue`, `RecentSalesWidget.vue`; `src/components/landing/HeroWidget.vue`, `PricingWidget.vue`, `TopbarWidget.vue`; `src/views/pages/NotFound.vue`, `Crud.vue`, `auth/Access.vue`, `auth/Login.vue`, `auth/Error.vue`; `src/views/uikit/ButtonDoc.vue`, `FormLayout.vue`, `FileDoc.vue`, `ListDoc.vue`, `MediaDoc.vue`, `MenuDoc.vue`, `MiscDoc.vue`, `MessagesDoc.vue`, `PanelsDoc.vue`, `TableDoc.vue`, `TimelineDoc.vue`, `OverlayDoc.vue`; `src/views/utilities/Blocks.vue` (and `blocksCode.ts` where its code samples show Button markup)
- Modify (local components whose PrimeVue original imports `primevue/button`, checked with `grep -c "from 'primevue/button'" primevue/<name>/index.mjs`): `src/components/Panel.vue`, `Carousel.vue`, `ScrollTop.vue`, `SplitButton.vue`, `Dialog.vue`, `ConfirmPopover.vue`, `ConfirmDialogHost.vue`, `DatePicker.vue`, `date-picker/DatePickerPanel.vue`, `list/OrderList.vue`, `list/PickList.vue`, `file-upload/FileUpload.vue`, `data-table/DataTableFilterMenu.vue`; and `src/components/FloatingConfigurator.vue` (a Sakai component that renders `<Button>` on main). Inside each, the buttons PrimeVue renders as `<Button>` use the wrapper; buttons it renders as plain `<button>` stay plain.
- Not modified (their PrimeVue originals render plain buttons, the same grep gives 0): `Chip.vue`, `PasswordInput.vue`, `Message.vue`, `Paginator.vue`, `Galleria.vue`, `galleria/GalleriaThumbnails.vue`, `ImagePreview.vue`, and `data-table/DataTableRowToggle.vue` (DataTable's row toggler is a plain button in its BodyCell). They keep their current element; the report lists them.
- Not modified: `src/layout/*` (Plan 5 rewrites the shell; progress.md:23).
- Test: each page's or component's existing test where one exists, plus `src/views/pages.test.ts` (create): mounts every route component listed above with the router and asserts no `console.warn` containing `Failed to resolve component`.

**Interfaces:**

- Consumes: `Button`, `ButtonGroup` (Task 3).
- Produces: no page or local component imports `@/components/ui/button` or `@/components/ui/button-group` except `Button.vue` and `ButtonGroup.vue` (checked by `grep -rln "components/ui/button" src --include=*.vue | grep -v "src/components/ui/"`, expected: only those two, plus files PrimeVue renders plain buttons in, each named in the report).

**Items:** every `<Button variant=... size=...>` call site becomes main's `<Button label icon severity outlined text rounded raised size ...>` markup with the Lucide icon component; the button content that main put in `label` goes back to `label`. ButtonDoc renders every variant main's ButtonDoc renders (the "shadcn-vue" label of B90 stays, 11.3).

- [ ] **Step 1: Write the failing test** `src/views/pages.test.ts` (no resolve warnings; each page's primary button has `data-severity` where main's has `severity`). Run it: FAIL on the first page still using shadcn props (`data-severity` missing).
- [ ] **Step 2: Migrate** file by file against `git show main:<path>`.
- [ ] **Step 3: Chromium check:** load `/uikit/button`, `/pages/crud`, `/` on main (4802) and the port; every button main shows is present with the same label, icon position and disabled state.
- [ ] **Step 4: Task verification** (covering: `src/views/pages.test.ts` and every touched component test).
- [ ] **Step 5: Commit** per group (pages; local components).

### Task 5: Display wrappers: Tag, Badge, Skeleton, Card, InputGroup, InputGroupAddon, IconField, InputIcon, ScrollPanel

**Files:**

- Create: `src/components/Tag.vue`, `Badge.vue`, `Skeleton.vue`, `Card.vue`, `input-group/InputGroup.vue`, `input-group/InputGroupAddon.vue`, `input-group/index.ts`, `icon-field/IconField.vue`, `icon-field/InputIcon.vue`, `icon-field/index.ts`, `ScrollPanel.vue`, with a test file each
- Modify: `src/components/OverlayBadge.vue` (render the Badge wrapper; add `size`), `src/components/Button.vue` (badge through Badge), `src/components/file-upload/FileUpload.vue` (Badge); pages: `src/views/pages/Crud.vue`, `src/views/uikit/ListDoc.vue`, `MediaDoc.vue`, `MiscDoc.vue`, `TableDoc.vue` (ui/badge becomes Tag or Badge per main's tag), `src/views/uikit/MiscDoc.vue` (Skeleton, ScrollPanel in place of the overflow div at MiscDoc.vue:125), `src/views/uikit/PanelsDoc.vue`, `TimelineDoc.vue` (Card with main's slots), `src/views/uikit/InputDoc.vue`, `TableDoc.vue`, `MenuDoc.vue`, `PanelsDoc.vue`, `src/views/utilities/Blocks.vue`, `src/views/pages/Crud.vue` (InputGroup, or IconField and InputIcon where main used them: Crud.vue:166-167, InputDoc.vue:86-92, MenuDoc.vue:429-430, PanelsDoc.vue:46-47, TableDoc.vue:166-167, Blocks.vue:501-506, :671-676 on main)

**Interfaces:**

- Consumes: `BadgeSeverity` (Task 2); icons from `src/components/icons.ts`.
- Produces: `Tag` (`value`, `severity`, `rounded`, `icon`; slots `default`, `icon`), `Badge` (`value`, `severity`, `size`; slot `default`), `Skeleton`, `Card` (slots), `InputGroup`, `InputGroupAddon`, `IconField`, `InputIcon`, `ScrollPanel` (`step`; exposed `refresh()`, `scrollTop(scrollTop: number)` per scrollpanel/index.mjs).

**Items:**

- Tag (tag/index.d.ts): `value` L81; `severity` L85 (secondary, info, success, warn, danger, contrast); `rounded` (false) L90; `icon` (Component) L94; slots `default` L123, `icon` L127.
- Badge (badge/index.d.ts): `value` (null) L69; `severity` (null) L73; `size` (null: small, large, xlarge) L77; slot `default` L106. PrimeVue renders a dot when `value` is empty and there is no slot content (`data-dot`).
- OverlayBadge: `size` (null) overlaybadge/index.d.ts:93.
- Skeleton (skeleton/index.d.ts): `shape` ('rectangle'; circle) L73; `size` L77 (sets width and height); `width` ('100%') L82; `height` ('1rem') L87; `borderRadius` L91; `animation` ('wave'; none) L96. `aria-hidden="true"`, inline style as primevue/skeleton containerStyle.
- Card (card/index.d.ts): slots `header` L122, `title` L126, `subtitle` L130, `content` L134, `footer` L138; built on `ui/card` parts.
- InputGroup default slot L98; InputGroupAddon default slot L94 (inputgroupaddon/index.d.ts).
- IconField default slot (iconfield/index.d.ts:98), InputIcon default slot (inputicon/index.d.ts:94). IconField has no props in 4.5.5; the icon's side follows DOM order (InputIcon before the input sits at the start), as primevue/iconfield's style keys on child order; render `data-slot` hooks and let the input carry start or end padding through a data attribute.
- ScrollPanel (scrollpanel/index.d.ts): `step` (5) L119; slot `default` L148; custom scrollbars with keyboard: ArrowUp/Down and Left/Right on the focused bar scroll by `step`, port from primevue/scrollpanel/index.mjs (`onKeyDown`, `moveBar`, `refresh`). The bars are `tabindex="0"` with `role="scrollbar"`, `aria-orientation`, `aria-valuenow`, `aria-controls`.

**Worked example (a prop and a slot): Tag.**

```ts
// src/components/Tag.test.ts
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { IconCheck } from './icons';
import Tag from './Tag.vue';

// primevue/tag/index.mjs:43-57: the icon slot (or the icon prop) renders before the label; the default slot
// replaces only the label, which renders when value is set or a default slot is given.
describe('Tag', () => {
    it('renders value with severity and rounded hooks', () => {
        const wrapper = mount(Tag, { props: { value: 'New', severity: 'success', rounded: true } });
        const root = wrapper.get('[data-slot=tag]');
        expect(root.attributes('data-severity')).toBe('success');
        expect(root.attributes('data-rounded')).toBe('true');
        expect(wrapper.get('[data-slot=tag-label]').text()).toBe('New');
    });

    it('renders the icon slot in place of the icon prop', () => {
        const wrapper = mount(Tag, { props: { value: 'Ok', icon: IconCheck }, slots: { icon: '<b data-test="custom" />' } });
        expect(wrapper.find('[data-test=custom]').exists()).toBe(true);
        expect(wrapper.find('svg').exists()).toBe(false);
    });

    it('replaces only the label with the default slot, keeping the icon', () => {
        const wrapper = mount(Tag, { props: { icon: IconCheck }, slots: { default: '<i data-test="content" />' } });
        expect(wrapper.find('[data-test=content]').exists()).toBe(true);
        expect(wrapper.find('[data-slot=tag-label]').exists()).toBe(false);
        expect(wrapper.find('svg').exists()).toBe(true);
    });

    it('renders no label without value or default slot', () => {
        const wrapper = mount(Tag, { props: { icon: IconCheck } });
        expect(wrapper.find('[data-slot=tag-label]').exists()).toBe(false);
    });
});
```

```vue
<!-- src/components/Tag.vue -->
<script setup lang="ts">
    import type { Component } from 'vue';
    import type { BadgeSeverity } from '@/components/buttonProps';

    // primevue/tag/index.d.ts:77-95; BaseTag.vue defaults.
    const props = withDefaults(defineProps<{ value?: string | number; severity?: BadgeSeverity | null; rounded?: boolean; icon?: Component }>(), {
        value: undefined,
        severity: null,
        rounded: false,
        icon: undefined
    });
    defineSlots<{ default?(): unknown; icon?(): unknown }>();
</script>

<template>
    <span data-slot="tag" :data-severity="props.severity ?? undefined" :data-rounded="props.rounded || undefined">
        <!-- PrimeVue renders the icon slot as a component, so its attributes land on the slot's root. -->
        <component :is="$slots.icon" v-if="$slots.icon" data-slot="tag-icon" />
        <component :is="props.icon" v-else-if="props.icon" data-slot="tag-icon" />
        <slot v-if="props.value != null || $slots.default">
            <span data-slot="tag-label">{{ props.value }}</span>
        </slot>
    </span>
</template>
```

- [ ] **Step 1: Write the failing tests** for every item above, starting with Tag as shown; ScrollPanel's keyboard and `refresh` tests mock `scrollHeight` and `clientHeight` on the content element.
- [ ] **Step 2: Run** them. Expected: FAIL (components missing).
- [ ] **Step 3: Implement** each wrapper; migrate the listed pages against `git show main:<path>` (Tag for main's `<Tag>`, Badge for main's `<Badge>`).
- [ ] **Step 4: Chromium check** for ScrollPanel: on `/uikit/misc` drag the vertical bar and press ArrowDown on it, on main and the port; the content scrolls by the same amount.
- [ ] **Step 5: Task verification** (covering: the nine new test files, `OverlayBadge`, `Button`, `FileUpload` tests, `src/views/pages.test.ts`).
- [ ] **Step 6: Commit** per component.

### Task 6: Form wrappers: InputText, Checkbox, RadioButton, ToggleSwitch

**Files:**

- Create: `src/components/InputText.vue`, `Checkbox.vue`, `RadioButton.vue`, `ToggleSwitch.vue`, with a test file each
- Modify: local components PrimeVue builds on these (`PasswordInput.vue`, `MaskedInput.vue`, `PaginatorJumpInput.vue`, `data-table/DataTableFilterMenu.vue`, `tree/Tree.vue` filter input use InputText; `MultiSelect.vue`, `tree/TreeCheckbox.vue` and the data table's selection column in `data-table/builtInColumns.ts` use Checkbox where PrimeVue uses Checkbox); pages: `src/views/pages/Crud.vue`, `auth/Login.vue`, `src/views/uikit/FormLayout.vue`, `InputDoc.vue`, `MessagesDoc.vue`, `PanelsDoc.vue`, `OverlayDoc.vue`, `src/views/utilities/Blocks.vue` (InputText); `auth/Login.vue`, `FormLayout.vue`, `InputDoc.vue`, `TableDoc.vue`, `Blocks.vue` (Checkbox); `Crud.vue`, `InputDoc.vue` (RadioButton, replacing RadioGroup); `InputDoc.vue` (ToggleSwitch); and `<Fluid>` around the sections main wrapped (InputDoc.vue:75, :212, FormLayout.vue:22, ChartDoc.vue:231 on main), dropping the explicit `fluid` props and width classes the port added in its place (progress.md:337)

**Interfaces:**

- Consumes: `useBaseInput`, `useBaseEditableHolder`, `useFluid`, `Fluid` (Task 2).
- Produces: `InputText`, `Checkbox`, `RadioButton`, `ToggleSwitch`, each emitting `update:modelValue`, `value-change`, and (Checkbox, RadioButton, ToggleSwitch) `change`, `focus`, `blur` with the native `Event`.

**Items (audit 2.x; full PrimeVue lists, since these are new components):**

- InputText (inputtext/index.d.ts): `modelValue` L89; `defaultValue` L93; `name` L97; `size` L101; `invalid` (false) L106; `variant` (null) L111; `fluid` (null) L116; `formControl` L120; emits `update:modelValue` L155, `value-change` (string | undefined) L160. Native attributes fall through to the `<input>`.
- Checkbox (checkbox/index.d.ts): `value` L100; `modelValue` L104; `defaultValue` L108; `name` L112; `binary` L117; `indeterminate` (false) L122; `size` L126; `invalid` (false) L131; `disabled` L136; `variant` (null) L141; `readonly` L146; `required` L151; `tabindex` L155; `trueValue` (true) L160; `falseValue` (false) L165; `inputId` L169; `inputClass` L173; `inputStyle` L177; `ariaLabelledby` L181; `ariaLabel` L185; `formControl` L189; emits `update:modelValue` L264, `update:indeterminate` (false) L269, `value-change` L274, `change` (Event) L279, `focus` L284, `blur` L289; slot `icon` L240 (`{ checked, indeterminate, class, dataP }`). Non-binary mode toggles `value` in an array model, as primevue/checkbox `onChange`.
- RadioButton (radiobutton/index.d.ts): `value` L99; `modelValue` L103; `defaultValue` L107; `name` L111; `binary` L116; `size` L120; `invalid` (false) L125; `disabled` (false) L130; `variant` (null) L135; `readonly` L140; `tabindex` L144; `inputId` L148; `inputStyle` L152; `inputClass` L156; `ariaLabelledby` L160; `ariaLabel` L164; `formControl` L168; emits `update:modelValue` L216, `value-change` L221, `change` L226, `focus` L231, `blur` L236. Each RadioButton is standalone with a native `<input type="radio">` (PrimeVue has no group component here), so arrow keys move between radios of the same `name` natively.
- ToggleSwitch (toggleswitch/index.d.ts): `modelValue` (false) L90; `defaultValue` L94; `name` L98; `trueValue` (true) L103; `falseValue` (false) L108; `invalid` (false) L113; `disabled` (false) L118; `readonly` L123; `tabindex` L127; `inputId` L131; `inputClass` L135; `inputStyle` L139; `ariaLabelledby` L143; `ariaLabel` L147; `formControl` L151; emits `update:modelValue` L210, `value-change` L215, `change` L220, `focus` L225, `blur` L230; slot `handle` L194 (`{ checked }`). Native `<input type="checkbox" role="switch">`.

**Worked example (an emit): Checkbox `change` and `value-change`.**

```ts
// src/components/Checkbox.test.ts (excerpt)
// primevue/checkbox onChange: writeValue(newModelValue) then emit('change', event); value-change comes from writeValue.
it('emits update:modelValue, value-change and change with the native event on click', async () => {
    const wrapper = mount(Checkbox, { props: { modelValue: false, binary: true } });
    await wrapper.get('input[type=checkbox]').trigger('change');
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
    expect(wrapper.emitted('value-change')).toEqual([[true]]);
    expect(wrapper.emitted('change')![0]![0]).toBeInstanceOf(Event);
});

it('uncontrolled with defaultValue emits value-change but not update:modelValue', async () => {
    const wrapper = mount(Checkbox, { props: { defaultValue: false, binary: true } });
    await wrapper.get('input[type=checkbox]').trigger('change');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(wrapper.emitted('value-change')).toEqual([[true]]);
});
```

```ts
// src/components/Checkbox.vue (script excerpt)
const emit = defineEmits<{
    'update:modelValue': [value: unknown];
    'update:indeterminate': [value: false];
    'value-change': [value: unknown];
    change: [event: Event];
    focus: [event: Event];
    blur: [event: Event];
}>();
const { value, writeValue } = useBaseInput(props, emit);
// PrimeVue keeps its own d_indeterminate copy, cleared on the first change.
const indeterminate = ref(props.indeterminate);
watch(
    () => props.indeterminate,
    (next) => (indeterminate.value = next)
);
// primevue/checkbox/index.mjs:155-158.
const checked = computed(() => (indeterminate.value ? false : props.binary ? value.value === props.trueValue : contains(props.value, value.value)));

// primevue/checkbox/index.mjs:117-136, same order: indeterminate cleared and emitted, then the value written, then change.
function onChange(event: Event): void {
    if (props.disabled || props.readonly) return;
    const current = value.value as unknown[] | null | undefined;
    const next = props.binary
        ? indeterminate.value
            ? props.trueValue
            : checked.value
              ? props.falseValue
              : props.trueValue
        : checked.value || indeterminate.value
          ? (current ?? []).filter((item) => !equals(item, props.value))
          : [...(current ?? []), props.value];
    if (indeterminate.value) {
        indeterminate.value = false;
        emit('update:indeterminate', false);
    }
    writeValue(next);
    emit('change', event);
}
```

(`contains` and `equals` come from `src/utils/equals.ts`; add `contains` there if it is missing, ported from `@primeuix-utils`.)

- [ ] **Step 1: Write the failing tests** for every item, the two above first.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the four wrappers over native inputs (styled later by Plan 4c; the shadcn parts may be used for the visual box if their state can follow the native input; say which in the report), then migrate the local components and pages.
- [ ] **Step 4: Task verification** (covering: the four new test files, the touched component tests, `src/views/pages.test.ts`).
- [ ] **Step 5: Commit** per component.

### Task 7: Paginator with PrimeVue's names

**Files:**

- Modify: `src/components/Paginator.vue`, `src/components/PaginatorJumpInput.vue` if its props mirror the renames, `src/components/DataView.vue` (pass PrimeVue names), `src/components/data-table/DataTable.vue` (internal binding only: `:total-records`, `:rows`, `:first`, `@update:first`, `@update:rows`), `src/components/Paginator.test.ts`, `src/components/DataView.test.ts`

**Interfaces:**

- Consumes: `useConfig()` (Task 1) for aria labels.
- Produces: the Paginator props, emits and `PaginatorPageState` above. Tasks 9, 10, 12, 21 bind these names.

**Items (audit Paginator; paginator/index.d.ts):**

- Renames: `total` to `totalRecords` (0) L221; `pageSize` to `rows` (0) L226; `pageSizeOptions` to `rowsPerPageOptions` L240; `reportTemplate` to `currentPageReportTemplate` ('({currentPage} of {totalPages})') L267; `v-model:page` to `v-model:first` (`update:first`, an offset) L491; `v-model:pageSize` to `v-model:rows` L496; required `pageCount` removed (derived).
- `template` default is PrimeVue's `'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown'` (index.mjs:37-40): the port's rule that appends `CurrentPageReport` when a report template is passed goes (callers pass a template, as main's pages do). `template` also takes an object of breakpoint templates (`{ '640px': '...', default: '...' }`), applied by a matchMedia per breakpoint, as primevue/paginator `createStyle`/`templateItems`.
- Slots missing: `firstpagelinkicon` L320 and its deprecated alias `firsticon` L330; `prevpagelinkicon` L341 / `previcon` L351; `nextpagelinkicon` L362 / `nexticon` L372; `lastpagelinkicon` L383 / `lasticon` L393; `rowsperpagedropdownicon` L403; `jumptopagedropdownicon` L413 (each `{ class }`).
- Existing behaviour kept: page state payload `{ page, first, rows, pageCount }`; the rows-change rulings (progress.md:111, :112, and the JumpToPageInput rulings :120-:124).

- [ ] **Step 1: Correct the existing tests** to the new names first (a rename, not a weakening: the report lists them), and add failing tests for `v-model:first` (clicking Next emits `update:first` with `rows`), the derived page count (`totalRecords: 25, rows: 10` gives 3 page links), the default template rendering no report, an object template switching at a mocked breakpoint, and each icon slot.
- [ ] **Step 2: Run** `bun run test src/components/Paginator.test.ts src/components/DataView.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**; update DataView and the DataTable engine's internal binding.
- [ ] **Step 4: Task verification** (covering: Paginator, DataView and the data-table test files).
- [ ] **Step 5: Commit** (`feat: Paginator takes PrimeVue's totalRecords, rows, first, rowsPerPageOptions, currentPageReportTemplate and v-model:first/rows; icon slots`).

### Task 8: DataTable extraction (no API change)

**Files:**

- Create: `src/components/data-table/useTableState.ts` (sorting, filters, pagination, pinning, grouping, visibility state and the `allColumns` builder, DataTable.vue:113-226), `useSections.ts` (sections, `pageRows`, sticky group header measurement, :246-290), `useRowActivation.ts` (`rowTabindex`, `activateRow`, `onRowClick`, `onRowKeydown`, :292-354), `DataTableBody.vue` (the `<TableBody>` block, :400-480); `src/test/fixtures/products.ts` (the Product fixture duplicated in DataTable.test.ts and DataTable.tree.test.ts); test files split from `DataTable.test.ts` by concern: `DataTable.render.test.ts`, `DataTable.filters.test.ts`, `DataTable.selection.test.ts`, `DataTable.grouping.test.ts`, `DataTable.paging.test.ts`, `DataTable.keyboard.test.ts`, each under 500 lines
- Modify: `src/components/data-table/DataTable.vue` (under 250 lines after the moves), `DataTable.tree.test.ts` (shared fixture and press helper from `src/test/keys.ts`)
- Delete: nothing; `DataTable.test.ts` is emptied into the split files (a move, so the file goes; say so in the commit)

**Interfaces:**

- Consumes: nothing new.
- Produces: the same public DataTable API and behaviour; composables Task 9 composes: `useTableState`, `useSections`, `useRowActivation`, component `DataTableBody`.

**Carried:** progress.md:362 and :369 ("DataTable.vue now 496 lines"; "DataTable.test.ts 1350 and DataTable.tree.test.ts 584 lines with a duplicated Product fixture and press helper (share from src/test or split)"; "'deferred ArrowDown step' test title names ArrowRight's step", renamed to what it tests).

- [ ] **Step 1: Run the data-table suites** and record the test count and names (`bun run test src/components/data-table`).
- [ ] **Step 2: Move tests** into the split files with no assertion change; run them: same count, all pass. Show a scripted comparison of test names before and after (a `grep -h "it('" ... | sort` diff, empty except the renamed title).
- [ ] **Step 3: Extract** the composables and `DataTableBody.vue`; run the suites after each extraction.
- [ ] **Step 4: Task verification** (covering: all data-table test files; `wc -l src/components/data-table/*.vue src/components/data-table/*.ts` shows none over 500).
- [ ] **Step 5: Commit** (`refactor: split DataTable into state, sections, row activation and body; split its tests and share the Product fixture`).

### Task 9: DataTable facade: DataTable, Column, ColumnGroup, Row; the DataTable pages move

**Files:**

- Rename: `src/components/data-table/DataTable.vue` to `DataTableEngine.vue` (internal; keeps the columns-array props)
- Create: `src/components/data-table/DataTable.vue` (facade), `Column.vue`, `ColumnGroup.vue`, `Row.vue`, `column.ts`, `columnDefs.ts`, `types.ts`, `facadeFilters.ts` (PrimeVue `filters` model to and from the engine's column filters and global filter), tests `DataTable.facade.test.ts`, `Column.test.ts`, `columnDefs.test.ts`, `facadeFilters.test.ts`
- Modify: `src/components/data-table/index.ts` (export `DataTable`, `Column`, `ColumnGroup`, `Row` and the types; keep `createColumns` and `DataTableEngine` exported only until Task 10 moves TreeDoc, then remove them); every existing data-table test file (mount the facade with `<Column>` children; the engine tests that test engine internals mount `DataTableEngine`)
- Pages (to main's markup, Lucide icons): `src/views/pages/Crud.vue`, `src/views/uikit/TableDoc.vue`, `src/views/uikit/OverlayDoc.vue`, `src/components/dashboard/RecentSalesWidget.vue`. `src/views/uikit/TreeDoc.vue` imports `DataTableEngine` for one task (Task 10 moves it to TreeTable).

**Interfaces:**

- Consumes: Task 7's Paginator names; Task 6's Checkbox (selection column); Task 2's `FilterMatchMode`, `FilterOperator`; `resolveFieldData` from `src/utils/fieldSort.ts`.
- Produces: `ColumnProps`, `ColumnNode`, `columnsKey`, `columnGroupsKey`, `rowsKey`, `collectColumns`, `columnProp`, `toColumnNode`, `toColumnDef`, `ColumnDefContext` (exact code above); the facade props and emits below; `types.ts` with the types listed above. Rule for every later DataTable task: a port-only facade prop (`initialSorting`, `initialFilters`, `globalFilter`, `groupBy`, `expandable`, `selectable`, `selectionColumnClass`) and port-only exposed method (`table`, `visibleRows`, `selectedRows`, `clearFilters`, `expandAll`, `collapseAll`) is not part of the facade; where a page needs the behaviour before its PrimeVue prop lands, the facade maps the PrimeVue prop onto the engine now (below).

**Items:**

- Facade props (datatable/index.d.ts; defaults from its index.mjs props block): `value` (null) L887 (was `data`); `dataKey` (null; string or function) L891 (was required `rowKey`; without it rows get index ids here, and RF3 identity lands in Tasks 14 and 15); `rows` (PrimeVue 0; keep 10 when `paginator` is set and `rows` is 0 or absent, by the DataView ruling progress.md:110, and say so in a comment) L896; `paginator` L911; `rowsPerPageOptions` (null) L945; `currentPageReportTemplate` L957 (passed to the Paginator, which only shows it when `paginatorTemplate` contains `CurrentPageReport`; until Task 12 adds `paginatorTemplate`, the facade passes main's template when a report template is set, and Task 12 removes that bridge); `loading` L967; `selection` L1024 (`T` in single mode, `T[]` in multiple); `selectionMode` L1028 (`'single'` here; `'multiple'` in Task 14); `rowHover` L1057; `globalFilterFields` L1016 (fields, resolved through `resolveFieldData`); `filters` (null; watched deep, so `filters.global.value` typed in a page filters, as main's Crud and TableDoc do; two-way `update:filters` lands in Task 13) L1008; `sortField` and `sortOrder` (one-way initial sort here; models and events in Task 12) L975, L979; `rowGroupMode` (`'subheader'` here) L1102 and `groupRowsBy` L1106 (was `groupBy`); `scrollHeight` L1152; `showGridlines` L1176; `csvSeparator` L1062; `exportFilename` L1067; `exportFunction` L1071.
- Facade emits: `update:selection` (`T` in single mode, `T[]` in multiple; was always `TData[]`) L1512; `row-click` (`DataTableRowClickEvent { originalEvent, data, index }`; was the row) L1562; `row-select` and `row-unselect` keep the row payload until Task 14 changes them (say so in a comment).
- Facade slots: `header` L1260, `empty` L1268, `loading` L1301, `expansion` with `{ data, index }` (was `{ row }`) L1306, `groupheader` with `{ data, index }` (was `groupHeader` with `{ row, value, count }`) L1273, `groupfooter` with `{ data, index }` (was `groupFooter`) L1287.
- Facade exposed: `exportCSV(options?: DataTableExportCSVOptions)` (the `data` argument lands in Task 20).
- Column props mapped onto the engine here: `field` L376 (string, dotted path or function); `header` L397; `sortable` (false) L393 (PrimeVue's default: a column without `sortable` has no sort control; the TanStack default does not leak); `dataType` ('text') L388 (to the filter type); `class` L409 (body cells here; header and footer cells in Task 11); `headerClass` L417; `showFilterOperator` (true) L443; `showFilterMatchModes` (true) L458; `filterMatchModeOptions` L467; `maxConstraints` (2) L472; `filterMatchMode` L556 (initial match mode; PrimeVue reads the mode from `filters` first); `selectionMode` (`'multiple'`: the engine's checkbox column with its header select-all) L497; `expander` L502 (tree expander in Task 10; row expander for non-tree tables, the engine's `expandable` column, here); `frozen` (false) L534 with `alignFrozen` ('left') L539; `exportable` (true, BaseColumn) L544; `exportHeader` L548; `exportFooter` L552.
- Column slots here: `body` L660 with `{ data, node, column, field, index, frozenRow, editorInitCallback, rowTogglerCallback }`; `header` L740 with `{ column }`; `filter` L796 with `{ field, filterModel, filterCallback, applyFilter }` (was the table slot `filter-<id>` with `{ index, value, setValue, matchMode, setMatchMode, ... }`); `filterclear` L857 and `filterapply` L876 with `{ field, filterModel, filterCallback }` (were `filter-clear-<id>` with `{ clear }` and `filter-apply-<id>` with `{ apply }`). Remove the `filter-*` table slot mechanism.
- ColumnGroup and Row register here (rendering in Task 11).

**Worked example (a slot through the facade): Column `body`.**

```ts
// src/components/data-table/columnDefs.test.ts (excerpt)
// primevue/datatable BodyCell: the body slot gets { data, node, column, field, index, frozenRow, editorInitCallback, rowTogglerCallback }; index counts within the rendered page.
it('renders a Column body slot with PrimeVue scope', async () => {
    const wrapper = mount({
        components: { DataTable, Column },
        data: () => ({
            rows: [
                { id: 1, name: 'Amy' },
                { id: 2, name: 'Bo' }
            ]
        }),
        template: `<DataTable :value="rows" dataKey="id">
            <Column field="name" header="Name">
                <template #body="{ data, field, index, column }"><span data-test="cell">{{ index }}:{{ data[field] }}:{{ column.props.header }}</span></template>
            </Column>
        </DataTable>`
    });
    expect(wrapper.findAll('[data-test=cell]').map((cell) => cell.text())).toEqual(['0:Amy:Name', '1:Bo:Name']);
});
```

```ts
// src/components/data-table/columnDefs.ts (excerpt)
const node = toColumnNode(vnode);
const field = columnProp(vnode, 'field') ?? undefined;
return {
    id,
    accessorFn: (row: TData) => resolveFieldData(row, field),
    header: () => node.children.header?.({ column: node }) ?? columnProp(vnode, 'header') ?? '',
    cell: (ctx) =>
        node.children.body?.({
            data: ctx.row.original,
            node: ctx.row.original,
            column: node,
            field,
            index: context.rowIndex(ctx.row.original),
            frozenRow: false,
            editorInitCallback: (event: Event) => context.editorInitCallback(event, ctx.row.original),
            rowTogglerCallback: (event: Event) => context.rowTogglerCallback(event, ctx.row.original)
        }) ?? String(resolveFieldData(ctx.row.original, field) ?? ''),
    enableSorting: columnProp(vnode, 'sortable') === true,
    meta: toColumnMeta(vnode)
};
```

(Read the column vnodes during render, as PrimeVue's `columns` computed is read during render, so Vue does not warn "Slot invoked outside of the render function"; a test spies `console.warn` and expects no warning.)

**Review Focus tests here:**

- **RF1:** a table with three columns where the middle one is `v-if="show"`: toggle it off and on, header order stays Name, Code, Price; a `v-for` over a reactive column array: push and splice reorder the headers; a `<template>` wrapping two columns keeps them in place.
- **RF2:** `field="representative.name"` renders, sorts (header click), filters (column filter `contains`), global-filters (`globalFilterFields: ['representative.name']`) and exports (`exportCSV` content) the nested value; a function `field` renders and sorts.

- [ ] **Step 1: Write the failing tests** for each facade prop, emit, slot and mapped Column prop above, the worked example, RF1 and RF2.
- [ ] **Step 2: Run** them. Expected: FAIL (facade missing).
- [ ] **Step 3: Implement** `column.ts` (port HelperSet and getVNodeProp), `Column.vue`, `ColumnGroup.vue`, `Row.vue`, `columnDefs.ts`, `facadeFilters.ts`, the facade; then port the existing data-table tests to mount the facade (the expectations do not change; the report lists any that encoded a removed port-only API and how each moved).
- [ ] **Step 4: Migrate the pages** to main's markup (`git show main:src/views/pages/Crud.vue` and the others), with `FilterMatchMode` and `FilterOperator` from `@/api/filter` as main imports them.
- [ ] **Step 5: Chromium check:** `/pages/crud`, `/uikit/table`, `/uikit/overlay`, `/` (recent sales) on main and the port: same rows, same sort on header click, same filter menu results for one filter per column type, same selection behaviour.
- [ ] **Step 6: Task verification** (covering: every data-table test file, `src/views/pages.test.ts`).
- [ ] **Step 7: Commit** (`feat: DataTable takes PrimeVue's markup: value, dataKey and Column children compiled onto the TanStack engine; Crud, TableDoc, OverlayDoc and Recent Sales move to it`).

### Task 10: TreeTable facade (shape, selection, expansion); TreeDoc moves

**Files:**

- Create: `src/components/data-table/TreeTable.vue`, `treeTableColumns.ts` (TreeNode `{ key, data, children }` accessors over `node.data`), tests `TreeTable.test.ts`, `TreeTable.keyboard.test.ts`
- Modify: `src/components/data-table/index.ts` (export `TreeTable`; remove `createColumns` and the `DataTableEngine` export); `DataTable.tree.test.ts` (mount TreeTable; move to `TreeTable.*.test.ts` where it tests TreeTable behaviour); `src/views/uikit/TreeDoc.vue` (main's `<TreeTable :value="treeTableValue" selectionMode="checkbox" v-model:selectionKeys ...><Column field="name" header="Name" expander />`); `src/service/NodeService.ts` only if its tree-table data is not already TreeNode-shaped (check main)

**Interfaces:**

- Consumes: Task 9's `collectColumns`, `columnProp`, `toColumnNode`, `toColumnDef`; the engine's tree mode (`subRowsKey`, `useTreeTable`).
- Produces: `TreeTable` with the props, emits and slots below. Tasks 12, 13, 17 and 21 extend it.

**Items (treetable/index.d.ts; defaults from its index.mjs props block):**

- Props here: `value` (null; `TreeNode[]`) L441; `dataKey` ('key') L446; `expandedKeys` (null) L451; `selectionKeys` (null) L456; `selectionMode` (single, multiple, checkbox) L460; `metaKeySelection` (false) L466; `rows` L479, `paginator` L493, `rowsPerPageOptions` L528, `currentPageReportTemplate` L541 (Paginator names, Task 7); `loading` L551; `rowHover` (false) L565; `indentation` (1) L626; `showGridlines` (false) L631; `scrollHeight` L640.
- Emits here: `update:expandedKeys` L838; `update:selectionKeys` L843; `node-select` L893, `node-unselect` L898, `node-expand` L903, `node-collapse` L908 (the TreeNode).
- Slots here: `header` L685, `footer` L689, `empty` L693; Column `body` with `{ node, column }` and Column `node` slot (column/index.d.ts:700); Column icon slots `nodetogglericon` L1025 and its alias `nodetoggleicon` L1029 (`{ node, expanded }`); `checkboxicon` L701 (`{ checked, partialChecked }`).
- Behaviour from the audit and R17: node `selectable: false` disables the row's selection and checkbox; node `leaf: false` shows a toggle on a node with no children (lazy loading) and `node-expand` lets the page load them; `selectionKeys` stored as given (not re-derived from rows), so a value set from outside that breaks the parent/child invariant renders as given; selection modes `single` and `multiple` with `metaKeySelection` as primevue/treetable `onNodeClick`.
- TreeTable has no `selection` model (progress.md:360 described the port's DataTable tree; the PrimeVue API has none, so it goes). The first-data-column fallback when no column is `expander` stays (progress.md:359).

**Carried:** progress.md:369 ("TreeTable onPage clears d_expandedKeys and emits update:expandedKeys (treetable/index.mjs:1514-1524), the port does not on a paginated tree"; "pin a row filtered out and back in keeping its expansion").

- [ ] **Step 1: Write the failing tests** for each item and the two carried items.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** TreeTable over the engine's tree mode; port `onNodeClick`, `onNodeToggle`, `onCheckboxChange` from primevue/treetable/index.mjs; move TreeDoc.
- [ ] **Step 4: Chromium check:** `/uikit/tree` on main and the port: expand, collapse, check a parent, ArrowRight and ArrowLeft on rows (the real-browser ArrowRight behaviour, progress.md Task 17).
- [ ] **Step 5: Task verification** (covering: TreeTable test files, the remaining data-table tests, `src/views/pages.test.ts`).
- [ ] **Step 6: Commit** (`feat: TreeTable with PrimeVue's TreeNode value, Column children, selection modes and keys; TreeDoc moves to it`).

### Task 11: DataTable Column remainder, footer row, header and footer column groups

**Files:**

- Create: `src/components/data-table/DataTableFooter.vue`, `DataTableColumnGroupHeader.vue`, tests `DataTable.columns.test.ts` (extend), `DataTable.columnGroups.test.ts`
- Modify: `columnDefs.ts`, `DataTableHeaderCell.vue`, `DataTableFilterMenu.vue`, `DataTable.vue` (facade), `DataTableEngine.vue`

**Interfaces:**

- Consumes: Task 9's facade and `columnProp`.
- Produces: footer rendering and column-group rendering reused by TreeTable (Task 21).

**Items (column/index.d.ts unless noted):**

- Props: `columnKey` (null) L372 (column id and the key reorder and state use); `sortField` L380 (field the sort uses, else `field`); `filterField` L384 (field the filter uses, else `field`); `footer` (null) L401; `style` L405 (all cells of the column); `class` L409 reaching header and footer cells too; `headerStyle` L413; `bodyStyle` L421; `bodyClass` L425; `footerStyle` L429; `footerClass` L433; `showFilterMenu` (true) L438; `showClearButton` (false) L448; `showApplyButton` (true) L453; `showAddButton` (true) L463; `excludeGlobalFilter` (false) L477; `filterHeaderStyle` L481, `filterHeaderClass` L485 (row filter cell, Task 13 renders it; set them here on the cell Task 13 creates, or carry to Task 13 if the row filter cell does not exist yet: say which); `filterMenuStyle` L489, `filterMenuClass` L493 (the filter overlay); `colspan` L506 and `rowspan` L510 (inside ColumnGroup rows); `hidden` (false) L561.
- Slots: `footer` L750 (`{ column }`); `filterheader` L819 and `filterfooter` L838 (`{ field, filterModel, filterCallback }`, top and bottom of the filter menu); `loading` L895 (cell content while lazy loading with the virtual scroller; render it in Task 19 when that exists, and say so); `filtericon` L976; `filterclearicon` L980; `filterremoveicon` L984; `filteraddicon` L988; `sorticon` L993 (`{ sorted, sortOrder }`); `headercheckboxicon` L1011 (`{ checked, partialChecked }`); `rowcheckboxicon` L955 (`{ checked, class }`).
- DataTable: `footer` slot L1264 (below the table); the `<tfoot>` row of column footers when any column has `footer` or a footer slot; ColumnGroup `type` header (replaces the generated header rows with the group's Rows and their Columns, `colspan`/`rowspan`) and footer (replaces the footer row), columngroup/index.d.ts:76, as primevue/datatable TableHeader and TableFooter.

- [ ] **Step 1: Write the failing tests** for every item (one header ColumnGroup with two rows and a `colspan` 2 cell; one footer ColumnGroup; `hidden` hides the column's cells; `excludeGlobalFilter` keeps the column out of the global filter; each icon slot renders).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**, porting TableHeader, TableFooter, HeaderCell, FooterCell and ColumnFilter's template from primevue/datatable/index.mjs.
- [ ] **Step 4: Task verification** (covering: the data-table test files).
- [ ] **Step 5: Commit**.

### Task 12: DataTable paging, lazy loading and sorting

**Files:**

- Create: `src/components/data-table/useSortModel.ts`, `usePageModel.ts`, tests `DataTable.sorting.test.ts`, `DataTable.lazy.test.ts`, `DataTable.paging.test.ts` (extend)
- Modify: `DataTable.vue`, `DataTableEngine.vue`, `useTableState.ts`, `DataTableHeaderCell.vue`; pages using port-only sort (TableDoc: main's `sortMode="single" sortField="representative.name" :sortOrder="1"`)

**Interfaces:**

- Consumes: Task 7 Paginator; Task 9 facade.
- Produces: `useSortModel(props, emit)` and `usePageModel(props, emit)` that TreeTable (Task 21) reuses; `DataTableSortEvent`, `DataTablePageEvent` in `types.ts`.

**Items (datatable/index.d.ts):**

- Props: `first` (0) L901; `totalRecords` (0) L906; `paginatorPosition` ('bottom'; top, both) L916; `alwaysShowPaginator` (true) L921; `paginatorTemplate` (default above) L936 (remove Task 9's bridge); `pageLinkSize` (5) L941; `lazy` (false) L962 (no local sort, filter or slice; `totalRecords` drives the paginator); `loadingIcon` L971; `sortField` and `sortOrder` as models L975, L979; `nullSortOrder` (1) L984; `defaultSortOrder` (1) L989; `multiSortMeta` (null) L993; `sortMode` ('single'; multiple, with Ctrl/Meta adding a column) L998; `removableSort` (false; a third click clears) L1003.
- Emits: `update:first` L1487; `update:rows` L1492; `update:sortField` L1497; `update:sortOrder` L1502; `update:multiSortMeta` L1507; `page` (`DataTablePageEvent`) L1542; `sort` (`DataTableSortEvent`) L1547; `value-change` (processed rows) L1557; `update:totalRecords` (index.mjs:4555, source over d.ts).
- Slots: `loadingicon` L1319; `paginatorcontainer` L1352; `paginatorstart` L1413; `paginatorend` L1417; `paginatorfirstpagelinkicon` L1421; `paginatorprevpagelinkicon` L1431; `paginatornextpagelinkicon` L1441; `paginatorlastpagelinkicon` L1451; `paginatorrowsperpagedropdownicon` L1462; `paginatorjumptopagedropdownicon` L1472.
- Behaviour: sorting from primevue/datatable `onColumnHeaderClick`, `sortSingle`, `sortMultiple`, `multisortField`, null ordering through `nullSortOrder`, localeCompare as PrimeVue's `sort` comparator (the port's `localeComparator` in `src/utils/fieldSort.ts`); the page resets on a header sort as today (progress.md comment at DataTable.vue:213-215).

**Review Focus test here:** **RF4:** a lazy table with `totalRecords: 100` whose `value` is replaced asynchronously after each `page` event: the event carries `{ first: 10, rows: 10, page: 1, pageCount: 10, sortField, sortOrder, multiSortMeta, filters, filterMatchModes }`; the rendered rows are the new `value` unsliced; after a filter that makes `totalRecords: 5`, `first` clamps to 0 and `update:first` is emitted, as the Paginator's last-page clamp.

- [ ] **Step 1: Write the failing tests** for every item and RF4.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; move TableDoc's sort to main's props.
- [ ] **Step 4: Task verification** (covering: the data-table test files, `src/views/pages.test.ts`).
- [ ] **Step 5: Commit**.

### Task 13: DataTable filtering API

**Files:**

- Create: `src/components/data-table/DataTableFilterRow.vue` (filterDisplay row), tests `DataTable.filterModel.test.ts`, `DataTable.filterRow.test.ts`
- Modify: `facadeFilters.ts`, `DataTable.vue`, `DataTableEngine.vue`, `DataTableFilterMenu.vue`, `filterDrafts.ts`, `filters.ts`; pages: Crud and TableDoc on `v-model:filters` and main's `initFilters()`/clear (TableDoc's clear button resets `filters` as main does; `clearFilters` exposed method goes)

**Interfaces:**

- Consumes: Task 2 `FilterService` and `OverlayEventBus`, Task 1 `useConfig().filterMatchModeOptions` and locale; Task 6 InputText; the existing `src/components/InputNumber.vue`.
- Produces: `DataTableFilterEvent` in `types.ts`; the filter model TreeTable reuses (Task 21).

**Items (datatable/index.d.ts):**

- Props: `filters` two-way L1008; `filterDisplay` (null; menu, row) L1012 (row: a filter row under the header with the column `filter` slot or a default input, applying on input, as primevue/datatable ColumnFilter display row); `filterLocale` L1020; `filterInputProps` L1206; `filterButtonProps` (object default at datatable/index.mjs:311-348: `filter`, `inline.clear`, `popover.addRule`, `popover.removeRule`, `popover.apply`, `popover.clear`) L1222.
- Emits: `update:filters` L1532; `filter` (`DataTableFilterEvent` with `filteredValue`) L1552.
- The global filter is `filters.global` `{ value, matchMode }` (port-only `v-model:globalFilter` goes).
- Behaviour from the audit: the filter button's aria-label is the locale's `aria.showFilterMenu` ("Show Filter Menu"), not "Filter Activity"; the menu's default numeric filter renders the InputNumber component, not `type="number"`; `filterLocale` reaches the text rules.
- Overlay event bus (Task 2): the filter overlay emits `overlay-click` on a click inside it (datatable/index.mjs:2885) and the menu listens while open so a click in a nested overlay (a DatePicker or Select opened from the menu) is not an outside click (:2913, removed on hide and unmount, :2930). The port's current nested-overlay handling (Reka dismissable layers, DatePicker.nested.test.ts) is replaced by this where the two disagree; DatePicker.nested.test.ts stays green.

**Carried:** progress.md:326, :331, :280 ("DataTable has no filterLocale prop").

- [ ] **Step 1: Write the failing tests** for every item and carried item (row mode: typing in the Name row filter filters after input and emits `filter`; `filterButtonProps.filter.severity` reaches the funnel button's `data-severity`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**, porting ColumnFilter (`onRowMatchModeChange`, `onMenuMatchModeChange`, `onOperatorChange`, `addConstraint`, `removeConstraint`, `clearFilter`, `applyFilter`) and DataTable's `filter()`/`filterLocal()` from primevue/datatable/index.mjs; migrate Crud and TableDoc.
- [ ] **Step 4: Task verification** (covering: the data-table test files, `src/views/pages.test.ts`).
- [ ] **Step 5: Commit**.

### Task 14: DataTable selection, context menu and row events

**Files:**

- Create: `src/components/data-table/useRowSelection.ts` (table-level multiple, meta key, range), `DataTableRadioCell.vue`, tests `DataTable.multiSelection.test.ts`, `DataTable.contextMenu.test.ts`
- Modify: `useSelectionModel.ts`, `multiSelection.ts`, `singleSelection.ts`, `rowKeys.ts`, `useRowActivation.ts`, `builtInColumns.ts`, `DataTable.vue`; pages: OverlayDoc and TableDoc where main binds `row-select` payloads (update handlers to `event.data`)

**Interfaces:**

- Consumes: Task 9 facade, Task 6 Checkbox and RadioButton.
- Produces: `DataTableRowSelectEvent`, `DataTableRowUnselectEvent`, `DataTableRowSelectAllEvent`, `DataTableRowUnselectAllEvent`, `DataTableSelectAllChangeEvent`, `DataTableRowDoubleClickEvent`, `DataTableRowContextMenuEvent` in `types.ts`; `useRowSelection` for TreeTable's `metaKeySelection` (Task 21).

**Items (datatable/index.d.ts):**

- Props: `selectionMode` `'multiple'` L1028 (row click selects; with `metaKeySelection` false a click toggles, with true Ctrl/Meta adds and a plain click replaces; Shift+click selects a range from the anchor row), primevue/datatable `onRowClick`, `selectRange`; `compareSelectionBy` ('deepEquals'; equals) L1033; `metaKeySelection` (false) L1039; `contextMenu` (false) L1044; `contextMenuSelection` (null) L1048; `selectAll` (null; controlled header checkbox) L1052; `highlightOnSelect` (false) L1186.
- Column `selectionMode` `'single'` (radio column) column/index.d.ts:497.
- Emits: `update:contextMenuSelection` L1517; `row-dblclick` L1567; `row-contextmenu` (`{ originalEvent, data, index }`) L1572; `row-select` and `row-unselect` with `{ originalEvent, data, index, type }` (`type` row, radiobutton, checkbox) L1577, L1592; `row-select-all` L1582; `row-unselect-all` L1587; `select-all-change` (`{ originalEvent, checked }`) L1597.
- Without `dataKey`, `isSelected` compares by `compareSelectionBy` (`deepEquals` by default, reference with `equals`), as `ObjectUtils.equals` in primevue/datatable.

**Carried:** progress.md:256 (table-level `selectionMode` multiple with row click, `metaKeySelection` and range); progress.md:258 ("select-all under groupBy uses group-contiguous order, not PrimeVue's flat data order; add a check-uncheck-recheck test").

**Review Focus test here:** **RF3 (selection):** a table with no `dataKey`, `selectionMode="multiple"`: click rows 1 and 3, replace `value` with deep copies of the same rows, rows 1 and 3 still show selected (`aria-selected="true"`) and the next click on row 1 removes it from `selection`; with `compareSelectionBy="equals"` the copies show unselected.

- [ ] **Step 1: Write the failing tests** for every item, the carried items and RF3.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; update page handlers.
- [ ] **Step 4: Chromium check:** Shift+click range and Ctrl+click on `/uikit/table` (a local test page is acceptable if no main page uses table-level multiple selection; build the same markup in a scratch route of both builds outside the repository and compare).
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 15: DataTable expansion and row groups

**Files:**

- Create: `src/components/data-table/useExpandedRows.ts`, `useRowGroups.ts`, tests `DataTable.expansion.test.ts`, `DataTable.rowGroups.test.ts`
- Modify: `useSections.ts`, `DataTableBody.vue`, `builtInColumns.ts`, `DataTableRowToggle.vue`, `DataTable.vue`; pages: TableDoc on `v-model:expandedRows`, main's expand all and collapse all (setting `expandedRows`), `rowGroupMode="rowspan"` sections if main has them, `expandableRowGroups` if main has them (check `git show main:src/views/uikit/TableDoc.vue`)

**Interfaces:**

- Consumes: Task 9, Task 12 (page events).
- Produces: `DataTableRowExpandEvent`, `DataTableRowCollapseEvent` in `types.ts`.

**Items (datatable/index.d.ts):**

- Props: `expandedRows` (null; array of rows, or `{ [dataKey]: true }` map with `dataKey`) L1090; `expandedRowIcon` L1094; `collapsedRowIcon` L1098; `rowGroupMode` `'rowspan'` L1102 (grouped column cell spans its group's rows, as primevue/datatable BodyRow `shouldRenderBodyCell` and `calculateRowGroupSize`); `groupRowsBy` string, array or function L1106; `expandableRowGroups` (false) L1111; `expandedRowGroups` (null) L1115.
- Emits: `update:expandedRows` L1522; `update:expandedRowGroups` L1527; `row-expand` L1617; `row-collapse` L1622; `rowgroup-expand` L1627; `rowgroup-collapse` L1632.
- Slots: `rowgrouptogglericon` L1342; Column `rowtogglericon` L927 and alias `rowtoggleicon` L941 (`{ rowExpanded }`).
- Exposed port-only `expandAll`/`collapseAll` go once TableDoc uses the model.

**Review Focus test here:** **RF3 (expansion):** no `dataKey`: expand row 2, replace `value` with equal copies, row 2 stays expanded when `expandedRows` holds the row (PrimeVue compares with `equals` against the array); `update:expandedRows` carries the array.

- [ ] **Step 1: Write the failing tests** for every item and RF3.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; migrate TableDoc.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 16: DataTable cell and row editing

**Files:**

- Create: `src/components/data-table/useEditing.ts`, `DataTableEditorCell.vue`, `DataTableRowEditor.vue`, tests `DataTable.cellEdit.test.ts`, `DataTable.rowEdit.test.ts`
- Modify: `columnDefs.ts` (`editorInitCallback`), `DataTableBody.vue`, `DataTable.vue`

**Interfaces:**

- Consumes: Task 3 Button (editor buttons with `editButtonProps`), Task 9.
- Produces: `DataTableCellEditInitEvent`, `DataTableCellEditCompleteEvent`, `DataTableCellEditCancelEvent`, `DataTableRowEditInitEvent`, `DataTableRowEditSaveEvent`, `DataTableRowEditCancelEvent` in `types.ts`.

**Items:**

- DataTable props: `editMode` (null; cell, row) L1128; `editingRows` (null; array or key map) L1132; `editButtonProps` (datatable/index.mjs:349-370: `init`, `save`, `cancel` each `{ severity: 'secondary', text: true, rounded: true }`) L1231.
- DataTable emits: `update:editingRows` L1537; `cell-edit-init` L1637; `cell-edit-complete` (`{ originalEvent, data, newData, value, newValue, field, index, type }`, `preventDefault()` keeps the editor open) L1642; `cell-edit-cancel` L1647; `row-edit-init` L1652; `row-edit-save` (`{ originalEvent, data, newData, field, index }`) L1657; `row-edit-cancel` L1662.
- Column: `rowEditor` (false) L529; slot `editor` L760 (`{ data, column, field, index, frozenRow, editorSaveCallback, editorCancelCallback }`); slots `roweditoriniticon` L964, `roweditorsaveicon` L968, `roweditorcancelicon` L972.
- Behaviour from primevue/datatable BodyCell (`onClick`, `onKeyDown` with Enter, Escape, Tab and Shift+Tab moving to the next or previous editable cell, `completeEdit`, `bindDocumentEditListener` for outside click completion, `onRowEditInit`, `onRowEditSave`, `onRowEditCancel`, the cloned `newData`).

- [ ] **Step 1: Write the failing tests** for every item (Enter completes, Escape cancels, Tab moves to the next editable cell, outside click completes, `preventDefault()` in `cell-edit-complete` keeps the editor, row edit save emits `newData`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** focus order with Tab across editable cells and outside-click completion, against a scratch page with main's PrimeVue (the same markup built into a scratch route of main's build outside the repository).
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 17: DataTable column resize and reorder

**Files:**

- Create: `src/components/data-table/useColumnResize.ts`, `useColumnReorder.ts`, tests `DataTable.resize.test.ts`, `DataTable.reorder.test.ts`
- Modify: `DataTableHeaderCell.vue`, `DataTableEngine.vue` (TanStack `columnSizing` and `columnOrder` state), `DataTable.vue`

**Interfaces:**

- Consumes: Task 9, Task 11 (`columnKey`).
- Produces: `DataTableColumnResizeEndEvent`, `DataTableColumnReorderEvent` in `types.ts`; both composables reused by TreeTable (Task 21).

**Items:**

- DataTable props: `resizableColumns` (false) L1076; `columnResizeMode` ('fit'; expand) L1081; `reorderableColumns` (false) L1086.
- Emits: `column-resize-end` (`{ element, delta }`) L1602; `column-reorder` (`{ originalEvent, dragIndex, dropIndex }`) L1607.
- Slots: `reorderindicatorupicon` L1324; `reorderindicatordownicon` L1333.
- Column: `reorderableColumn` (true, BaseColumn) L524.
- Behaviour: pointer resize from primevue/datatable `onColumnResizeStart`, `onColumnResize`, `onColumnResizeEnd`, `resizeTableCells` (fit keeps the table width, expand grows it); native drag and drop reorder from `onColumnHeaderDragStart`, `onColumnHeaderDragOver`, `onColumnHeaderDrop` with the up and down indicators. Built locally with DOM events, no package.

- [ ] **Step 1: Write the failing tests** (jsdom: dispatch `mousedown`/`mousemove`/`mouseup` with `pageX` on the resizer; `dragstart`/`dragover`/`drop` with a stub `DataTransfer`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** resize in fit and expand modes and reorder a header, against main's PrimeVue in a scratch route; widths after the drag within 1px, order identical.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 18: DataTable row reorder and frozen rows

**Files:**

- Create: `src/components/data-table/useRowReorder.ts`, `DataTableFrozenRows.vue`, tests `DataTable.rowReorder.test.ts`, `DataTable.frozenRows.test.ts`
- Modify: `DataTableBody.vue`, `columnDefs.ts`, `DataTable.vue`

**Interfaces:**

- Consumes: Task 9.
- Produces: `DataTableRowReorderEvent` in `types.ts`.

**Items:**

- Column: `rowReorder` (false) L515; `rowReorderIcon` (Component) L519; slot `rowreordericon` L1020.
- DataTable: `frozenValue` (null; rows pinned above the scrolling body, with `frozenRow: true` in the body scope) L1161; emit `row-reorder` (`{ originalEvent, dragIndex, dropIndex, value }`) L1612; slots `rowreorderindicatorupicon` L1328, `rowreorderindicatordownicon` L1337.
- Behaviour from primevue/datatable `onRowMouseDown` (drag only from the handle), `onRowDragStart`, `onRowDragOver`, `onRowDrop`, `onRowDragEnd`; frozen rows in the sticky `<tbody>` as TableBody `frozenRow`.

**Carried:** progress.md:256 (`frozenValue`).

- [ ] **Step 1: Write the failing tests**.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** row drag from the handle reorders; frozen rows stay above while the body scrolls under `scrollHeight`.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 19: VirtualScroller and DataTable virtual scrolling

**Files:**

- Create: `src/components/VirtualScroller.vue`, `src/components/virtual-scroller/useVirtualRange.ts` (range maths), tests `src/components/VirtualScroller.test.ts`, `src/components/virtual-scroller/useVirtualRange.test.ts`, `src/components/data-table/DataTable.virtual.test.ts`
- Modify: `DataTableEngine.vue`, `DataTableBody.vue`, `DataTable.vue`

**Interfaces:**

- Consumes: Task 9.
- Produces: `VirtualScroller` with the API below; `VirtualScrollerProps`, `VirtualScrollerItemOptions`, `VirtualScrollerLazyEvent` types (copied from primevue/virtualscroller/index.d.ts) exported from `src/components/virtual-scroller/types.ts`. Tasks 23, 25, 26, 28 bind `virtualScrollerOptions` to it.

**Items (virtualscroller/index.d.ts; component built locally from primevue/virtualscroller/index.mjs, no dependency):**

- Props: `id` L229; `style` L233; `class` L237; `items` L241; `itemSize` L245 (number or `[row, col]`); `scrollHeight` L249; `scrollWidth` L253; `orientation` ('vertical'; horizontal, both) L258; `numToleratedItems` L264; `delay` (0) L269; `resizeDelay` (10) L274; `lazy` (false) L279; `disabled` (false) L284; `loaderDisabled` (false) L289; `showLoader` (false) L294; `showSpacer` (true) L299; `loading` (false) L304; `tabindex` (0) L314; `inline` (false) L319; `step` (0) L324; `appendOnly` (false) L329; `autoSize` (false) L334.
- Emits: `update:numToleratedItems` L472; `scroll` L477; `scroll-index-change` (`{ first, last }`) L482; `lazy-load` (`{ first, last }`) L487.
- Slots: `content` L364 (`{ items, styleClass, contentRef, getItemOptions, loading, getLoaderOptions, itemSize, rows, columns, contentStyle, vertical, horizontal, both }`); `item` L432 (`{ item, options }`); `loader` L446 (`{ options }`); `loadingicon` L456.
- Methods: `scrollTo(options)` L497; `scrollToIndex(index, behavior?)` L503; `scrollInView(index, to, behavior?)` L510; `getRenderedRange()` L514.
- DataTable: `virtualScrollerOptions` (null) L1157, rendering the body through VirtualScroller's `content` slot; Column `loading` slot (column/index.d.ts:895, `{ data, column, field, index, frozenRow, loadingOptions }`) while `lazy` virtual rows load.

- [ ] **Step 1: Write the failing tests:** range maths as unit tests (first, last, tolerated items for vertical, horizontal and both); component tests with mocked `clientHeight`/`scrollTop`; DataTable rendering only the visible window of 10,000 rows.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; add the THIRD_PARTY_NOTICES entry.
- [ ] **Step 4: Chromium check:** scroll a 10,000-row DataTable and a 10,000-item VirtualScroller on both builds (scratch route); the same rows are rendered at the same scroll positions, lazy-load events fire with the same ranges.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 20: DataTable layout, state storage and export

**Files:**

- Create: `src/components/data-table/useTableStateStorage.ts`, tests `DataTable.state.test.ts`, `DataTable.layout.test.ts`
- Modify: `useCsvExport.ts`, `exportCsv.ts`, `DataTable.export.test.ts`, `DataTable.vue`, `DataTableEngine.vue`

**Interfaces:**

- Consumes: Tasks 12 to 17 (the state saved includes their models).
- Produces: `DataTableStateEvent` in `types.ts`.

**Items (datatable/index.d.ts):**

- Props: `stateStorage` ('session'; local) L1120; `stateKey` (null) L1124 (saves first, rows, sortField, sortOrder, multiSortMeta, filters, columnWidths, columnOrder, expandedRows, expandedRowKeys, expandedRowGroups, selection, selectionKeys, as primevue/datatable `saveState`, and restores on mount); `rowClass` (callback) L1137; `rowStyle` (callback) L1143; `scrollable` (false) L1148; `scrollHeight` `'flex'` L1152 (the table fills its flex parent); `breakpoint` ('960px', declared and unused in 4.5.5's runtime: a prop with no behaviour, with a comment) L1166; `showHeaders` (true) L1171; `stripedRows` (false) L1181; `size` (null; small, large) L1190; `tableStyle` L1194; `tableClass` L1198; `tableProps` L1202.
- Emits: `state-restore` L1667; `state-save` L1672.
- Method: `exportCSV(options?: { selectionOnly }, data?: any[])` exports `data` when given (lazy tables) L1683.

**Carried:** progress.md:258 ("the 40s revoke timer is left pending in export tests (fake timers or keep the stub)"; "selectionOnly with :selection='null' throws (use ?? [] as generateCSV's || [])").

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 21: TreeTable paging, sorting, filtering, lazy loading, resize and context menu

**Files:**

- Create: tests `TreeTable.paging.test.ts`, `TreeTable.filtering.test.ts`, `TreeTable.sorting.test.ts`
- Modify: `TreeTable.vue`, `useTreeTable.ts`

**Interfaces:**

- Consumes: `useSortModel`, `usePageModel` (Task 12), the filter model (Task 13), `useRowSelection` (Task 14), `useColumnResize` (Task 17), Task 11 footers.
- Produces: the complete TreeTable.

**Items (treetable/index.d.ts, the rest of its surface):**

- Props: `contextMenu` (false) L471; `contextMenuSelection` L475; `first` (0) L484; `totalRecords` L488; `paginatorPosition` ('bottom') L498; `alwaysShowPaginator` (true) L503; `paginatorTemplate` L519; `pageLinkSize` (5) L524; `lazy` (false) L546; `loadingIcon` L555; `loadingMode` ('mask'; icon) L560; `autoLayout` (false) L570; `sortField` L574; `sortOrder` L578; `defaultSortOrder` (1) L583; `multiSortMeta` L587; `sortMode` ('single') L592; `removableSort` (false) L597; `filters` L602; `filterMode` ('lenient'; strict) L607; `filterLocale` L611; `resizableColumns` (false) L616; `columnResizeMode` ('fit') L621; `scrollable` (false) L636; `size` L644; `tableStyle` L648; `tableClass` L652; `tableProps` L656.
- Emits: `update:contextMenuSelection` L848; `update:first` L853; `update:rows` L858; `update:sortField` L863; `update:sortOrder` L868; `update:multiSortMeta` L873; `page` L878; `sort` L883; `filter` L888; `column-resize-end` L913; `row-contextmenu` L918.
- Slots: `loadingicon` L697; `paginatorcontainer` L702; `paginatorstart` L763; `paginatorend` L767; `paginatorfirstpagelinkicon` L771; `paginatorprevpagelinkicon` L781; `paginatornextpagelinkicon` L791; `paginatorlastpagelinkicon` L801; `paginatorrowsperpagedropdownicon` L812; `paginatorjumptopagedropdownicon` L822.
- Behaviour: tree filtering lenient (a matching child keeps its ancestors) and strict, from primevue/treetable `filter`, `findFilteredNodes`, `isFilterMatched`; tree sorting of siblings at every level from `sortNodes`.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 22: Select A: options model, keyboard, field and events

**Files:**

- Create: `src/components/Select.vue`, `src/components/select/SelectOverlay.vue`, `src/composables/useOptionList.ts` (flattened options with groups, disabled, focus index, focus-on-hover, type-ahead search, scroll into view; shared by Tasks 24 to 28), tests `src/components/Select.test.ts`, `Select.keyboard.test.ts`, `src/composables/useOptionList.test.ts`
- Modify: `src/components/SelectContent.vue` and `SelectClear.vue` (folded into Select; their callers move, then they are reported unused), `src/components/Paginator.vue` (rows-per-page Select), `data-table/DataTableFilterMenu.vue` (match mode and operator Selects); pages: `src/views/pages/Crud.vue`, `src/views/uikit/FormLayout.vue`, `InputDoc.vue`, `TableDoc.vue` (main's `<Select v-model :options optionLabel placeholder>`)

**Interfaces:**

- Consumes: `useBaseInput`, `OverlayProps`, `useOverlayZIndex`, `resolveAppendTo`, `formatMessage`, `FilterService` (Task 2); `useConfig()` (Task 1); `useHideOnScrollOrResize`.
- Produces: `Select`; `useOptionList<T>(options: () => readonly T[], config: OptionListConfig)` returning `{ visibleOptions, focusedIndex, isOptionGroup, isOptionDisabled, label, value, findFirst, findLast, findNext, findPrev, searchAndFocus, scrollInView }` with `OptionListConfig { optionLabel?, optionValue?, optionDisabled?, optionGroupLabel?, optionGroupChildren?, focusOnHover, autoOptionFocus, selectOnFocus }`, ported from the `findFirstOptionIndex` family in primevue/select/index.mjs.

**Items (select/index.d.ts, this task's half):**

- Props: `modelValue` L297; `defaultValue` L301; `name` L305; `options` L309; `optionLabel` L313; `optionValue` L317; `optionDisabled` L321; `optionGroupLabel` L325; `optionGroupChildren` L329; `scrollHeight` ('14rem') L334; `editable` (false) L361; `placeholder` L365; `size` L369; `invalid` (false) L374; `disabled` (false) L379; `variant` (null) L384; `dataKey` L388; `showClear` (false) L393; `fluid` (null) L398; `inputId` L403; `inputStyle` L408; `inputClass` L413; `labelId` L417; `labelStyle` L421; `labelClass` L425; `autoOptionFocus` (false) L488; `selectOnFocus` (false) L498; `focusOnHover` (true) L503; `highlightOnSelect` (true) L508; `checkmark` (false) L513; `tabindex` L542; `ariaLabel` L546; `ariaLabelledby` L550; `formControl` L554.
- Emits: `update:modelValue` L748; `value-change` L753; `change` (`{ originalEvent, value }`) L758; `focus` L763; `blur` L768; `before-show` L772; `before-hide` L776; `show` L780; `hide` L784.
- Slots: `value` (`{ value, placeholder }`) L584; `header` (`{ value, options }`) L598; `footer` L612; `option` (`{ option, selected, index }`) L626; `optiongroup` (`{ option, index }`) L644; `empty` L661; `clearicon` (`{ class, clearCallback }`) L701; `dropdownicon` (`{ class }`) L712.
- Methods: `show(isFocus?: boolean)` L802; `hide(isFocus?: boolean)` L810.
- A click in the panel emits `overlay-click` on `OverlayEventBus` (select/index.mjs:533), and the panel is on the shared ZIndex stack through `useOverlayZIndex`.
- Keyboard from primevue/select `onKeyDown` (ArrowDown/Up opening and moving, Alt+ArrowDown/Up, Home/End, PageUp/PageDown, Enter, Space, Escape, Tab selecting the focused option, printable keys searching); no body scroll lock (progress.md:272); hide on ancestor scroll and resize.
- The Reka-based `SelectContent` was the port's Select; this Select is a port of PrimeVue's Select over the shared overlay utilities (Reka parts may be used only where they reach PrimeVue's behaviour, as the Tree ruling, progress.md:348).

**Review Focus test here:** **RF5 (messages):** with a locale whose `emptyMessage` is `Aucune option`, an empty Select shows it and the hidden status region reads it; changing the locale updates it.

- [ ] **Step 1: Write the failing tests** for every item and RF5.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** `useOptionList`, Select and its overlay; move the internal and page callers.
- [ ] **Step 4: Chromium check:** keyboard and mouse on `/uikit/input` and `/pages/crud` Selects against main.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 23: Select B: filter, messages, loading, overlay, icons and virtual scrolling

**Files:**

- Modify: `src/components/Select.vue`, `select/SelectOverlay.vue`; tests `src/components/Select.filter.test.ts`, `Select.overlay.test.ts`

**Interfaces:**

- Consumes: Task 22; VirtualScroller (Task 19).
- Produces: the complete Select.

**Items (select/index.d.ts, the rest):**

- Props: `filter` (false) L339; `filterPlaceholder` L343; `filterLocale` L347; `filterMatchMode` ('contains') L352; `filterFields` (null) L356; `panelStyle` L430; `panelClass` L435; `overlayStyle` L439; `overlayClass` L443; `appendTo` ('body') L448; `loading` (false) L453; `clearIcon` L457; `dropdownIcon` L461; `filterIcon` L465; `loadingIcon` L469; `resetFilterOnHide` (false) L474; `resetFilterOnClear` (false) L479; `virtualScrollerOptions` L483; `autoFilterFocus` (false) L493; `filterMessage` ('{0} results are available') L518; `selectionMessage` ('{0} items selected') L523; `emptySelectionMessage` ('No selected item') L528; `emptyFilterMessage` ('No results found') L533; `emptyMessage` ('No available options') L538.
- Emits: `filter` (`{ originalEvent, value }`) L789.
- Slots: `emptyfilter` L657; `content` L666; `loader` L691; `loadingicon` L722; `filtericon` L732.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 24: MultiSelect A: behaviour, groups, emits and methods

**Files:**

- Modify: `src/components/MultiSelect.vue` (on `useOptionList`; split into `src/components/multi-select/*` if it crosses 500 lines), `src/components/MultiSelect.test.ts`; create `MultiSelect.keyboard.test.ts`

**Interfaces:**

- Consumes: `useOptionList` (Task 22), `useBaseInput` (Task 2), Checkbox (Task 6).
- Produces: MultiSelect events and methods used by pages (InputDoc).

**Items (multiselect/index.d.ts):**

- Props: `defaultValue` L326; `name` L330; `optionDisabled` L346; `optionGroupLabel` L350; `optionGroupChildren` L354; `dataKey` L413; `autoOptionFocus` (false) L526; `autoFilterFocus` (false) L531; `focusOnHover` (true) L536; `highlightOnSelect` (false) L541; `tabindex` (0) L570; `ariaLabel` L574; `ariaLabelledby` L578; `formControl` L582.
- Emits: `value-change` L866; `change` (`{ originalEvent, value }`) L871; `focus` L876; `blur` L881; `before-show` L885; `before-hide` L889; `show` L893; `hide` L897.
- Methods: `show(isFocus?)` L919; `hide(isFocus?)` L926.
- A click in the panel emits `overlay-click` on `OverlayEventBus` (multiselect/index.mjs:530); the panel is on the shared ZIndex stack.
- Slots: `optiongroup` (`{ option, index }`) L688.
- Differences: `display` default `'comma'` (was chip) L459 (InputDoc passes `display="chip"` as main does); no option highlighted on open (PrimeVue highlights none); `filter` and `selectall-change` carry the real `originalEvent`; the `value` slot renders for an empty value with `{ value, placeholder }`; the `option` slot gets `{ option, selected, index }`.

**Carried:** progress.md:280 ("MultiSelect highlights an option on open where PrimeVue highlights none").

- [ ] **Step 1: Write the failing tests** for every item and the carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 25: MultiSelect B: field, overlay, icons, messages and slots

**Files:**

- Modify: `src/components/MultiSelect.vue` (or its folder); tests `MultiSelect.slots.test.ts`, `MultiSelect.overlay.test.ts`

**Interfaces:**

- Consumes: Task 24, VirtualScroller (Task 19), `OverlayProps` (Task 2).
- Produces: the complete MultiSelect.

**Items (multiselect/index.d.ts):**

- Props: `size` L367; `invalid` (false) L372; `variant` (null) L382; `fluid` (null) L387; `inputId` L391; `panelStyle` L396; `panelClass` L401; `overlayStyle` L405; `overlayClass` L409; `showClear` (false) L418; `clearIcon` L422; `resetFilterOnClear` (false) L427; `appendTo` ('body') L454; `selectedItemsLabel` (null) L464; `loading` (false) L482; `checkboxIcon` L486; `dropdownIcon` L490; `filterIcon` L494; `loadingIcon` L498; `removeTokenIcon` L502; `chipIcon` L506; `virtualScrollerOptions` L521; `filterMessage` L546; `selectionMessage` L551; `emptySelectionMessage` L556; `emptyFilterMessage` L561; `emptyMessage` L566.
- Slots: `chip` (`{ value, removeCallback }`) L626; `header` (`{ value, options }`) L642; `footer` L656; `emptyfilter` L701; `empty` L705; `content` L710; `loader` L735; `removetokenicon` L746; `chipicon` L766; `headercheckboxicon` (`{ checked, class }`) L786; `filtericon` L800; `itemcheckboxicon` (`{ checked, class }`) L810; `loadingicon` L824; `clearicon` L834; `dropdownicon` L845.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 26: Listbox

**Files:**

- Modify: `src/components/Listbox.vue` (on `useOptionList`), `src/components/Listbox.test.ts`; create `Listbox.keyboard.test.ts`

**Interfaces:**

- Consumes: `useOptionList` (Task 22), `useBaseInput`, VirtualScroller (Task 19).
- Produces: the complete Listbox.

**Items (listbox/index.d.ts):**

- Props: `defaultValue` L269; `name` L273; `optionDisabled` L289; `optionGroupLabel` L293; `optionGroupChildren` L297; `scrollHeight` ('14rem', replacing the fixed 16rem) L306; `invalid` (false) L311; `fluid` (null) L321; `dataKey` L325; `metaKeySelection` (false) L336; `virtualScrollerOptions` L363; `autoOptionFocus` (false) L368; `selectOnFocus` (false) L373; `focusOnHover` (true) L378; `highlightOnSelect` (true) L383; `checkmark` (false) L388; `filterMessage` L393; `selectionMessage` L398; `emptySelectionMessage` L403; `emptyFilterMessage` L408; `emptyMessage` L413; `striped` (false) L418; `tabindex` (0) L422; `filterIcon` L426; `ariaLabel` L430; `ariaLabelledby` L434; `formControl` L438.
- Emits: `value-change` L592; `change` L597; `focus` L602; `blur` L607; `filter` L612; `item-dblclick` L617 and `option-dblclick` L622 (`{ originalEvent, value }`).
- Slots: `header` L468; `footer` L482; `optiongroup` L514; `emptyfilter` L527; `empty` L531; `content` L536; `loader` L561; `filtericon` L571; `option` gets `{ option, selected, index }` (L496).

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** (Reka's Listbox may stay only where it reaches PrimeVue's keyboard model; otherwise port primevue/listbox).
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 27: AutoComplete A: keyboard composable, behaviour and events

**Files:**

- Create: `src/components/auto-complete/useAutoCompleteKeys.ts` (keyboard handling moved out of AutoComplete.vue), tests `AutoComplete.range.test.ts`
- Modify: `src/components/AutoComplete.vue` (under 500 lines), `AutoComplete.test.ts`, `AutoComplete.keyboard.test.ts`

**Interfaces:**

- Consumes: `useOptionList` (Task 22), `useBaseInput` (Task 2).
- Produces: `useAutoCompleteKeys` used only by AutoComplete.

**Items (autocomplete/index.d.ts):**

- Props: `defaultValue` L327; `name` L331; `optionDisabled` L343; `optionGroupLabel` L347; `optionGroupChildren` L351; `typeahead` (true) L356; `dataKey` (null) L413; `forceSelection` (false) L434; `autoOptionFocus` (false) L502; `selectOnFocus` (false) L507; `focusOnHover` (true) L512; `searchLocale` L516; `showEmptyMessage` (true) L541; `tabindex` (0) L545; `formControl` L562.
- Emits: `value-change` L817; `change` L822; `focus` L827; `blur` L832; `before-show` L872; `before-hide` L876; `show` L880; `hide` L884; `complete` carries `{ originalEvent, query }` (was `{ query }`).
- Slots: `optiongroup` L654; `option` gets `{ option, index }` (L640).
- Behaviour: Shift+ArrowUp/Down and Shift+Enter range selection in multiple mode, and Shift+Ctrl+Home/End (`onOptionSelectRange`, index.mjs:546-565); Escape sets dirty as `hide(true)` (intercept Escape in the capture handler, since Reka's close request cannot tell Escape from an outside press); `onBlur` resets the focused option (index.mjs:349-356); `hide()` timers tracked and cleared on unmount; Escape and blur close paths tested separately; the stale capture-handler comment at AutoComplete.vue:183-185 corrected; the dead `display` prop removed (PrimeVue 4.5.5 lacks it, R14); Enter with no highlighted option hides, Tab picks the focused option, Alt+ArrowUp, PageUp, PageDown, Space selects when an option is focused (audit R14 list, re-check each against the current file: several landed in Plan 4b Task 14 round 2).
- Hide on ancestor scroll and window resize (`useHideOnScrollOrResize`), the aria-live search-result status.
- A click in the list emits `overlay-click` on `OverlayEventBus` (autocomplete/index.mjs:570); the list is on the shared ZIndex stack.

**Carried:** progress.md:276, :286, :291.

- [ ] **Step 1: Move the keyboard code** into the composable with no behaviour change; the suites stay green.
- [ ] **Step 2: Write the failing tests** for every item and carried item.
- [ ] **Step 3: Run** them. Expected: FAIL.
- [ ] **Step 4: Implement**.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** (refactor and feature as two commits).

### Task 28: AutoComplete B: field, overlay, icons, messages and slots

**Files:**

- Modify: `src/components/AutoComplete.vue`; tests `AutoComplete.slots.test.ts`, `AutoComplete.overlay.test.ts`

**Interfaces:**

- Consumes: Task 27, VirtualScroller (Task 19), `OverlayProps` (Task 2).
- Produces: the complete AutoComplete.

**Items (autocomplete/index.d.ts):**

- Props: `showClear` (false) L381; `loading` (false) L390; `size` L394; `invalid` (false) L399; `variant` (null) L409; `appendTo` ('body') L429; `inputId` L443; `inputStyle` L447; `inputClass` L451; `panelStyle` L455; `panelClass` L459; `overlayStyle` L463; `overlayClass` L467; `dropdownIcon` L471; `dropdownClass` L475; `loadingIcon` L480; `loader` L484; `removeTokenIcon` L488; `chipIcon` L492; `virtualScrollerOptions` L497; `searchMessage` ('{0} results are available') L521; `selectionMessage` ('{0} items selected') L526; `emptySelectionMessage` ('No selected item') L531; `emptySearchMessage` ('No results found') L536; `fluid` (null) L550; `ariaLabel` L554; `ariaLabelledby` L558.
- Slots: `chip` (`{ value, index, removeCallback }`) L593; `header` (`{ value, suggestions }`) L612; `footer` L626; `content` L668; `loader` (`{ options }`) L693 and the icon `loader` (`{ class }`) L764 (same name, two declarations in the d.ts: render one slot named `loader` that receives both scopes' keys, matching PrimeVue's template, and say so); `empty` L702; `dropdownicon` L706; `removetokenicon` L717; `chipicon` L736; `loadingicon` L755; `dropdownbutton` (`{ toggleCallback }`) L774; `dropdown` L784; `clearicon` L795.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 29: Tree

**Files:**

- Create: `src/components/tree/useTreeDragDrop.ts`, tests `Tree.dragdrop.test.ts`, `Tree.api.test.ts`
- Modify: `src/components/tree/Tree.vue`, `TreeNode.vue`, `model.ts`

**Interfaces:**

- Consumes: Task 1 locale, Task 6 InputText (filter), Task 2 `FilterService`.
- Produces: `TreeNode` type extended with PrimeVue's fields; Tree events TreeSelect re-emits (Task 30).

**Items (tree/index.d.ts):**

- Props: `metaKeySelection` (false) L360; `loading` (false) L365; `loadingIcon` L369; `loadingMode` ('mask'; icon) L374; `filterBy` ('label') L384; `filterMode` ('lenient') L389; `filterLocale` L397; `highlightOnSelect` (false) L402; `scrollHeight` L406; `draggableNodes` L411; `droppableNodes` L416; `draggableScope` L421; `droppableScope` L426; `validateDrop` (false) L431; `ariaLabel` L435; `ariaLabelledby` L439.
- Emits: `update:value` L640 (after a drop); `node-drop` (`{ originalEvent, value, dragNode, dropNode, index, accept }`) L675; `node-dragenter` L680; `node-dragleave` L685; `filter` (`{ originalEvent, value }`) L690; `drag-enter` L695; `drag-leave` L700.
- Slots: `default` (`{ node, selected, expanded }`) L468; `loadingicon` L486; `searchicon` L497; `filtericon` L507; `togglericon` L518; `nodetogglericon` L533; `nodetoggleicon` L547; `nodeicon` (`{ node, class }`) L561; `checkboxicon` (`{ checked, partialChecked }`) L575; `header` (`{ value, expandedKeys, selectionKeys }`) L589; `footer` L607.
- TreeNode fields read: `type` (per-type slots by name), `style`, `styleClass`, `expandedIcon`, `collapsedIcon`, `loading`, `draggable`, `droppable`, a function `label` (R17).
- Drag and drop from primevue/tree TreeNode (`onDragStart`, `onDragOver`, `onDrop` above, inside or below a node) and Tree (`onDragEnter`, `onDrop` on the root, scopes, `validateDrop` with `accept()`), built locally with native drag events. The ruled Tree ARIA corrections stay (progress.md:347).

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** drag a node above, inside and below another on a scratch route in both builds; same resulting `value`.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 30: TreeSelect

**Files:**

- Modify: `src/components/tree/TreeSelect.vue` (split into `tree/tree-select/*` if it crosses 500 lines), `TreeSelect.test.ts`; create `TreeSelect.api.test.ts`

**Interfaces:**

- Consumes: Task 29, `useBaseInput`, `OverlayProps`, `useOverlayZIndex`, `resolveAppendTo` (Task 2).
- Produces: the complete TreeSelect.

**Items (treeselect/index.d.ts):**

- Props: `defaultValue` L183; `name` L187; `showClear` (false) L200; `clearIcon` L204; `fluid` (null) L218; `appendTo` ('body') L223; `display` ('comma'; chip) L228; `selectedItemsLabel` (null) L233; `maxSelectedLabels` (null) L237; `metaKeySelection` (false) L243; `loading` (false) L248; `loadingIcon` L252; `loadingMode` ('mask') L257; `filterBy` ('label') L267; `filterMode` ('lenient') L272; `filterPlaceholder` L276; `filterLocale` L280; `emptyMessage` ('No available options') L285; `size` L293; `invalid` (false) L298; `disabled` (false) L303; `variant` (null) L308; `tabindex` L312; `inputId` L316; `inputClass` L320; `inputStyle` L324; `inputProps` L328; `panelClass` L332; `ariaLabelledby` L336; `ariaLabel` L340; `formControl` L344.
- Emits: `value-change` L524; `change` L534; `before-show` L538; `before-hide` L542; `show` L546; `hide` L550; `node-expand` L565; `node-collapse` L570; `filter` L575.
- Slots: `value` (`{ value, placeholder }`) L374; `option` (`{ node, selected, expanded }`) L388; `header` (`{ value, options }`) L406; `footer` L420; `empty` L433; `triggericon` L439; `dropdownicon` L449; `itemtogglericon` L460; `itemtoggleicon` L474; `itemcheckboxicon` L488; `clearicon` (`{ clearCallback }`) L502.
- Methods: `show()` L586; `hide()` L592.
- A click in the panel emits `overlay-click` on `OverlayEventBus` (treeselect/index.mjs:441).
- Differences (R17): the label falls back to the empty state when there is no placeholder (not to the placeholder); checkbox-mode label order follows `Object.keys` of the model as PrimeVue; `appendTo` honoured instead of always teleporting.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 31: DatePicker A: selection modes, constraints, field and events

**Files:**

- Modify: `src/components/DatePicker.vue`, `src/components/date-picker/*` (add `dateConstraints.ts` for min, max, disabled dates and days); tests `DatePicker.selection.test.ts`, `DatePicker.constraints.test.ts`, and the carried test changes in `DatePicker.overlay.test.ts`, `DatePicker.keyboard.test.ts`

**Interfaces:**

- Consumes: Task 1 locale, Task 2 `useBaseInput`, `OverlayProps`, `OverlayEventBus`.
- Produces: DatePicker model types `Date | Date[] | (Date | null)[] | string | null`.

**Items (datepicker/index.d.ts):**

- Props: `defaultValue` L527; `name` L531; `selectionMode` ('single'; multiple, range) L536; `updateModelType` ('date'; string) L545; `showOtherMonths` (true) L555; `selectOtherMonths` (false) L560; `minDate` L613; `maxDate` L617; `disabledDates` L621; `disabledDays` L625; `maxDateCount` L629; `showOnFocus` (true) L634; `shortYearCutoff` ('+10') L654; `manualInput` (true) L714; `showClear` (false) L719; `size` L723; `invalid` (false) L728; `variant` (null) L738; `readonly` (false) L743; `required` L751; `inputId` L760; `inputStyle` L764; `inputClass` L768; `fluid` (null) L805; `ariaLabelledby` L809; `ariaLabel` L813; `formControl` L817.
- Emits: `value-change` L1181; `input` L1186; `date-select` L1191; `show` L1195; `hide` L1199; `today-click` L1204; `clear-click` L1209; `month-change` (`{ month, year }`) L1214; `year-change` L1219; `focus` L1224; `blur` (`{ originalEvent, value }`) L1229; `keydown` L1233.
- Behaviour (R15): string and array model values (`safeParse`), `isValidSelection` of typed text against min, max and disabled dates; panel click and mouseup `stopPropagation` with `overlay-click` emitted on `OverlayEventBus` (Task 2), which the DataTable filter menu listens to since Task 13, as primevue/datepicker `onOverlayClick` (index.mjs:2410-2423).

**Carried:** progress.md:301 (overlay click, remaining API), progress.md:317 ("expectAllRemoved compares add/remove counts per handler and drops the needless async; a sharper unrelated-scroll control (scrollable sibling); assert Tab does not propagate out of the overlay while other keys do").

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 32: DatePicker B: time, months, views, icons, buttons and slots

**Files:**

- Create: `src/components/date-picker/DatePickerTime.vue`, `datePickerTime.ts`; tests `DatePicker.time.test.ts`, `DatePicker.slots.test.ts`, `DatePicker.months.test.ts`
- Modify: `src/components/DatePicker.vue`, `date-picker/DatePickerPanel.vue`, `datePickerView.ts`

**Interfaces:**

- Consumes: Task 31, Task 3 Button (`*ButtonProps`), Task 2 `OverlayProps`.
- Produces: the complete DatePicker.

**Items (datepicker/index.d.ts):**

- Props: `iconDisplay` ('button'; input) L570; `icon` L574; `prevIcon` L578; `nextIcon` L582; `incrementIcon` L586; `decrementIcon` L590; `numberOfMonths` (1) L595; `responsiveOptions` L599; `breakpoint` ('769px') L604; `autoZIndex` (true) L639; `baseZIndex` (0) L644; `showTime` (false) L659; `timeOnly` (false) L664; `hourFormat` ('24') L669; `stepHour` (1) L674; `stepMinute` (1) L679; `stepSecond` (1) L684; `showSeconds` (false) L689; `hideOnDateTimeSelect` (false) L694; `hideOnRangeSelection` (false) L699; `timeSeparator` (':') L704; `showWeek` (false) L709; `appendTo` ('body'; self positions relatively) L756; `panelStyle` L772; `panelClass` L776; `todayButtonProps` ({ severity: 'secondary', text: true, size: 'small' }) L782; `clearButtonProps` (same) L788; `navigatorButtonProps` ({ severity: 'secondary', text: true }) L794; `timepickerButtonProps` (same) L800.
- Slots: `header` L872; `prevbutton` L877; `nextbutton` L893; `buttonbar` L909; `todaybutton` L925; `clearbutton` L941; `hourincrementbutton` L957; `hourdecrementbutton` L967; `minuteincrementbutton` L977; `minutedecrementbutton` L987; `secondincrementbutton` L997; `seconddecrementbutton` L1007; `ampmincrementbutton` L1017; `ampmdecrementbutton` L1033; `footer` L1048; `date` (`{ date }`) L1052; `decade` (`{ years }`) L1061; `weekheaderlabel` L1070; `weeklabel` (`{ weekNumber }`) L1075; `dropdownicon` L1085; `inputicon` (`{ class, clickCallback }`) L1095; `previcon` L1109; `nexticon` L1119; `incrementicon` L1129; `decrementicon` L1139; `dropdownbutton` (`{ toggleCallback }`) L1148; `clearicon` (`{ clearCallback }`) L1159.
- Behaviour: overlay sizing (day view min-width of the field, month and year views the field width); `parseDate` view defaults (month view starts on day 1, year view on day 1 of month 1, index.mjs:1688-1701) once the `view` path is used.

**Carried:** progress.md:301 ("parseDate day/month defaults for currentView month/year when view is added").

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** time picker spin buttons (hold to repeat), two months side by side, overlay width per view, against main's PrimeVue on a scratch route.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 33: Password

**Files:**

- Modify: `src/components/PasswordInput.vue` (split the meter into `src/components/password/PasswordMeter.vue`), `PasswordInput.test.ts`, `src/utils/passwordStrength.ts`; create `PasswordInput.api.test.ts`

**Interfaces:**

- Consumes: Task 1 locale (`passwordPrompt`, `weak`, `medium`, `strong`), Task 2 `useBaseInput`, `OverlayProps`, `useOverlayZIndex`, Task 6 InputText.
- Produces: the complete Password (the component name changes in Task 48).

**Items (password/index.d.ts):**

- Props: `defaultValue` L184; `name` L188; `promptLabel` L192; `mediumRegex` (PrimeVue's pattern) L197; `strongRegex` L202; `weakLabel` L206; `mediumLabel` L210; `strongLabel` L214; `appendTo` ('body') L224; `toggleMask` default false (was true) L229; `maskIcon` L233; `unmaskIcon` L237; `showClear` (false) L242; `size` L246; `invalid` (false) L251; `variant` (null) L261; `required` (false) L270; `fluid` (null) L275; `autofocus` L280; `inputId` L284; `inputStyle` L288; `inputClass` L292; `inputProps` L296; `panelId` L300; `panelClass` L304; `panelStyle` L308; `panelProps` L312; `overlayId` L316; `overlayClass` L320; `overlayStyle` L324; `overlayProps` L328; `ariaLabelledby` L332; `ariaLabel` L336; `formControl` L340.
- Emits: `value-change` L446; `change` L451.
- A click in the meter overlay emits `overlay-click` on `OverlayEventBus` (password/index.mjs:368).
- Slots: `header` L369; `footer` L373; `content` L377; `hideicon` and alias `maskicon` (`{ toggleCallback }`) L383, L393; `showicon` and alias `unmaskicon` L404, L414; `clearicon` (`{ clearCallback }`) L424.
- Pages: callers that relied on `toggleMask` defaulting true pass `toggleMask` explicitly as main does (`git show main:` FormLayout, InputDoc, Login).

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; update callers.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 34: Editable sweep A: Textarea, InputMask, ToggleButton, SelectButton

**Files:**

- Modify: `src/components/Textarea.vue`, `MaskedInput.vue`, `ToggleButton.vue`, `SelectButton.vue` and their tests

**Interfaces:**

- Consumes: `useBaseInput` (Task 2).
- Produces: the four components complete.

**Items:**

- Textarea (textarea/index.d.ts): `defaultValue` L97; `name` L101; `size` L110; `invalid` (false) L115; `variant` (null) L120; `fluid` (null) L125; `formControl` L129; emit `value-change` L169.
- InputMask (inputmask/index.d.ts, port named MaskedInput until Task 48): `defaultValue` L113; `autoClear` (true) L139; `readonly` (false) L149; `invalid` (false) L154; `name` L158; `size` L162; `variant` (null) L167; `fluid` (null) L172; emits `value-change` L217, `focus` L221, `blur` L225, `keydown` L229, `keypress` L233, `paste` L237, `complete` L241.
- ToggleButton (togglebutton/index.d.ts): `defaultValue` L110; `name` L114; `invalid` (false) L137; `fluid` (null) L147; `readonly` (false) L152; `tabindex` L156; `ariaLabelledby` L160; `size` L164; `formControl` L168; emits `value-change` L227, `change` L232, `focus` L237, `blur` L242; slots `default` L197, `icon` (`{ value, class }`) L202. Labels stay `Yes`/`No` (source).
- SelectButton (selectbutton/index.d.ts): `defaultValue` L131; `name` L135; `invalid` (false) L161; `fluid` (null) L171; `dataKey` L175; `ariaLabelledby` L184; `size` L188; `formControl` L192; emits `value-change` L247, `change` (`{ originalEvent, value }`) L252 (no `focus`/`blur`: PrimeVue never emits them).

**Carried:** progress.md:343 ("SelectButton multiple allowEmpty edge with a model value outside the options").

- [ ] **Step 1: Write the failing tests** for every item and the carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit** per component.

### Task 35: Editable sweep B: Slider, Knob, Rating, ColorPicker, InputNumber, Editor

**Files:**

- Modify: `src/components/Slider.vue`, `Knob.vue`, `StarRating.vue`, `ColorPicker.vue`, `InputNumber.vue`, `QuillEditor.vue` and their tests

**Interfaces:**

- Consumes: `useBaseInput` and `OverlayEventBus` (Task 2; ColorPicker emits `overlay-click`, colorpicker/index.mjs:558).
- Produces: the six components complete.

**Items:**

- Slider (slider/index.d.ts): `name` L111; `invalid` (false) L141; `formControl` L162.
- Knob (knob/index.d.ts): `defaultValue` L125; `name` L129; `invalid` (false) L139; `tabindex` (0) L199; `ariaLabelledby` L203; `ariaLabel` L207; `formControl` L211; emit `value-change` L251.
- Rating (rating/index.d.ts, port named StarRating until Task 48): `defaultValue` L150; `invalid` (false) L159; `formControl` L186; `onicon` and `officon` slots get `{ class }` too (L216, L235).
- ColorPicker (colorpicker/index.d.ts): `formControl` L210; `defaultValue` drives the displayed value; `name` reaches the hidden input; `overlay-click` on the overlay event bus.
- InputNumber (inputnumber/index.d.ts): `formControl` L391; `fluid` through `useFluid` (was explicit only).
- Editor (editor/index.d.ts, port named QuillEditor until Task 48): `defaultValue` L208; `name` L212; `invalid` (false) L226; `disabled` (Quill `enable(false)`); `formats` L230; `modules` L238 (spread so a consumer's `modules.toolbar` overrides the built-in toolbar); `formControl` L242; emits `value-change` L287, `selection-change` (`{ range, oldRange, source, htmlValue, textValue, instance }`) L297, `load` (`{ instance }`) L302; `editorStyle` default none; `modelValue` and `placeholder` default undefined. Editor output still goes through `sanitizeHtml()` wherever it is rendered (CLAUDE.md).

**Carried:** progress.md:343 ("Slider '' comment and a non-zero-min assertion"; "StarRating toggle comment wording"; "ColorPicker defaultValue driving the display"); progress.md:377, :381.

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit** per component.

### Task 36: FileUpload

**Files:**

- Create: `src/components/file-upload/xhrUpload.ts`, tests `FileUpload.xhr.test.ts`, `FileUpload.slots.test.ts`
- Modify: `src/components/file-upload/FileUpload.vue` (split if it crosses 500 lines), `FileUpload.test.ts`, `src/views/uikit/FileDoc.vue` (listeners for `error` per PrimeVue's meaning)

**Interfaces:**

- Consumes: Task 3 Button, Task 5 Badge, Task 1 locale, Task 38's Message.
- Produces: the complete FileUpload.

**Items (fileupload/index.d.ts):**

- Props: `url` (null) L334; `invalidFileSizeMessage` ('{0}: Invalid file size, file size should be smaller than {1}.') L367; `invalidFileLimitMessage` ('Maximum number of files exceeded, limit is {0} at most.', from BaseFileUpload) L372; `invalidFileTypeMessage` ('{0}: Invalid file type, allowed file types: {1}.') L377 (the three defaults verified in fileupload/index.mjs:50-65); `fileLimit` (null) L381; `withCredentials` (false) L386; `previewWidth` (50) L391; `showUploadButton` (true) L413; `showCancelButton` (true) L418; `chooseIcon` L422; `uploadIcon` L426; `cancelIcon` L430; `chooseButtonProps` (null) L444; `uploadButtonProps` ({ severity: 'secondary' }) L450; `cancelButtonProps` ({ severity: 'secondary' }) L456; `customUpload` default false (was true) L408.
- Emits: `before-upload` (`{ xhr, formData }`) L592; `progress` (`{ originalEvent, progress }`) L597; `upload` (`{ xhr, files }`) L602; `before-send` (`{ xhr, formData }`) L617; `removeUploadedFile` (`{ file, files }`) L631; `error` takes PrimeVue's meaning `{ xhr, files }` on XHR failure, and the port's validation `error` event goes (PrimeVue shows messages and emits nothing).
- Slots: `header` (`{ files, uploadedFiles, chooseCallback, uploadCallback, clearCallback }`) L486; `content` (`{ files, uploadedFiles, removeUploadedFileCallback, removeFileCallback, progress, messages }`) L512; `chooseicon` L547; `uploadicon` L551; `cancelicon` L555; `fileremoveicon` (`{ file, index }`) L560; `filelabel` (`{ files }`) L574.
- Exposed (callable through a ref in PrimeVue): `choose()`, `remove(index)`, `removeUploadedFile(index)`, `upload()`, `clear()`.
- `class` and `style` land on the Choose button in basic mode as PrimeVue (R20).

**Carried:** progress.md:430, :434 ("tests that previews are revoked on remove, Cancel and unmount and not on Upload; createObjectURL out of the fileRows computed (create on select); data-highlight versus data-p-highlight name noted").

- [ ] **Step 1: Write the failing tests** for every item and carried item (XHR through a stub `XMLHttpRequest` class with `upload.onprogress`).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; FileDoc keeps `customUpload` where main sets it.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 37: Drawer and Popover

**Files:**

- Create: `src/components/Drawer.vue`, `src/components/Popover.vue`, tests `Drawer.test.ts`, `Popover.test.ts`
- Modify: `src/views/uikit/OverlayDoc.vue` (main's `<Drawer v-model:visible position header>` and `<Popover ref="op">` with `op.toggle($event)`)

**Interfaces:**

- Consumes: Task 3 Button (`closeButtonProps`), Task 2 `OverlayProps`, `useOverlayZIndex`, `resolveAppendTo`, `OverlayEventBus`; `src/utils/overlay.ts` (`absolutePosition`, `blockBodyScroll`).
- Produces: `Drawer`, `Popover` (exposed `toggle`, `show`, `hide`, `alignOverlay`).

**Items:**

- Drawer (drawer/index.d.ts): `visible` (false) L135; `position` ('left'; right, top, bottom, full) L140; `header` L144; `baseZIndex` (0) L149; `autoZIndex` (true) L154; `dismissable` (true) L159; `showCloseIcon` (true) L164; `closeButtonProps` ({ severity: 'secondary', text: true, rounded: true }) L169; `closeIcon` L173; `modal` (true) L178; `blockScroll` (false) L183; `closeOnEscape` (true) L207; emits `update:visible` L272, `show` L276, `before-hide` L280, `hide` L284, `after-hide` L288, `after-show` L293; slots `default` L217, `header` L222, `closebutton` (`{ closeCallback }`) L232, `closeicon` L242, `container` (`{ closeCallback }`) L252, `footer` L261. Focus moves into the drawer on show and back on hide, as primevue/drawer `focus` and `onAfterLeave`; the ruled Dialog departures apply equally (progress.md:208: nothing focusable focuses the first tabbable, Escape closes only the top overlay). Built on the vendored Sheet parts or on Reka Dialog directly, whichever reaches these props without changing the vendored files; say which.
- Popover (popover/index.d.ts): `dismissable` (true) L121; `appendTo` ('body') L126; `baseZIndex` (0) L131; `autoZIndex` (true) L136; `breakpoints` L140 (per-breakpoint width, a style element on mount removed on unmount); `closeOnEscape` (true) L164; emits `show` L199, `hide` L203; slots `default` L174, `container` (`{ closeCallback }`) L179; methods `alignOverlay()` L212, `toggle(event, target?)` L220, `show(event, target?)` L228, `hide()` L234. Positioned with `absolutePosition` against `target ?? event.currentTarget` and the arrow offset as primevue/popover `alignOverlay`; outside click hides when `dismissable`; the ConfirmPopover outside-click ruling applies (progress.md:208). A click inside emits `overlay-click` on `OverlayEventBus` (popover/index.mjs:316), and while shown the Popover listens for it (:147, removed on hide and unmount, :100, :159) so a click inside a nested overlay does not hide it.

**Worked example (an exposed method): Popover `toggle`.**

```ts
// src/components/Popover.test.ts (excerpt)
// primevue/popover toggle(event, target): show anchored to target or event.currentTarget when hidden, hide when visible.
it('toggle shows anchored to the event target, then hides', async () => {
    const wrapper = tracked(mount({ components: { Popover }, template: `<button data-test="anchor" @click="$refs.op.toggle($event)">Open</button><Popover ref="op"><p data-test="body">Hi</p></Popover>` }, { attachTo: document.body }));
    await wrapper.get('[data-test=anchor]').trigger('click');
    expect(document.querySelector('[data-test=body]')).not.toBeNull();
    expect(wrapper.findComponent(Popover).emitted('show')).toHaveLength(1);
    await wrapper.get('[data-test=anchor]').trigger('click');
    await nextTick();
    expect(document.querySelector('[data-test=body]')).toBeNull();
    expect(wrapper.findComponent(Popover).emitted('hide')).toHaveLength(1);
});
```

```ts
// src/components/Popover.vue (script excerpt)
const visible = ref(false);
const target = ref<HTMLElement | null>(null);
// primevue/popover/index.mjs:111-121: eventTarget is kept apart from target for the outside-click check.
const eventTarget = ref<HTMLElement | null>(null);
function show(event: Event, anchor?: HTMLElement): void {
    visible.value = true;
    eventTarget.value = event.currentTarget as HTMLElement | null;
    target.value = anchor ?? eventTarget.value;
}
function hide(): void {
    visible.value = false;
}
function toggle(event: Event, anchor?: HTMLElement): void {
    if (visible.value) hide();
    else show(event, anchor);
}
defineExpose({ toggle, show, hide, alignOverlay });
```

(Port `onEnter` (`show` emit, z-index, `alignOverlay`), `onLeave` (`hide` emit), `bindOutsideClickListener` and the `selfClick`/`target` checks from primevue/popover/index.mjs:100-260.)

- [ ] **Step 1: Write the failing tests** for every item, the example first.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; migrate OverlayDoc.
- [ ] **Step 4: Chromium check:** Popover position under its anchor and repositioning on scroll; Drawer focus on open and close; against `/uikit/overlay` on main.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** per component.

### Task 38: Toast, Message, Chip, ConfirmPopup, Dialog; services and the shared z-index stack

**Files:**

- Modify: `src/components/toast/Toast.vue`, `toast/ToastMessage.vue`, `src/composables/useToast.ts` (ToastService plugin), `src/main.ts` (`app.use(ToastService)`), `src/test/setup.ts` only if a global plugin install is needed for existing tests (prefer installing per test), `src/components/Message.vue`, `src/components/Chip.vue`, `src/components/ConfirmPopover.vue`, `src/components/ConfirmDialogHost.vue`, `src/composables/useConfirm.ts` (ConfirmationService plugin), `src/main.ts` (`app.use(ConfirmationService)`), `src/components/Dialog.vue`, `src/components/data-table/DataTableFilterMenu.vue`, `src/components/FloatingConfigurator.vue` (z-index only; Plan 5 Task 3 replaces its popover with main's `v-styleclass`, see Task 45), `src/utils/overlay.ts`, and their tests; create `src/components/overlayStacking.test.ts`

**Interfaces:**

- Consumes: Task 3 Button (`closeButtonProps`), Task 1 locale and `zIndex`, Task 2 `useOverlayZIndex` and `OverlayEventBus`.
- Produces: `ToastService` (plugin), `useToast()` throwing `No PrimeVue Toast provided!` without it (usetoast/index.mjs:5-9), `$toast` global; `ConfirmationService` (plugin), `useConfirm()` throwing `No PrimeVue Confirmation provided!` without it (useconfirm/index.mjs:5-9), `$confirm` global (confirmationservice/index.mjs:5-16), both providing the same `require(options)`/`close()` service the module singleton gives today.

**Items:**

- Toast (toast/index.d.ts): `breakpoints` L204 (per-breakpoint style injected on mount, removed on unmount); `closeIcon` L208; `infoIcon` L212; `warnIcon` L216; `errorIcon` L220; `successIcon` L224; `closeButtonProps` L228; slots `icon` (`{ class }`) L286, `messageicon` L296, `closeicon` L306; ToastMessageOptions `detail` typed `any` and `severity` a hinted string (index.d.ts:120, :128); ToastService plugin, `$toast`, `useToast` throws without the service.
- Message (message/index.d.ts): `closeIcon` L139; `closeButtonProps` L143; `size` L166; `variant` (outlined, simple) L171; slots `icon` (`{ class }`) L186, `closeicon` L196, `container` (`{ closeCallback }`) L206; the life timer cleared on close as on unmount.
- Chip (chip/index.d.ts): `removeIcon` L121; slots `icon` L154, `removeicon` (`{ removeCallback, keydownCallback }`) L159; numeric `label`; the image renders with no `alt` from the label (PrimeVue's img has no alt; the root's aria-label names it), so the name is not read three times.
- ConfirmPopup: `icon` slot gets `{ class }` (confirmpopup/index.d.ts:180); a click inside emits `overlay-click` on `OverlayEventBus` (confirmpopup/index.mjs:228); ConfirmationService plugin and `$confirm` as above (11.8, reversing progress.md:209 for these). `ConfirmationOptions` icons stay components (11.7), `acceptProps`/`rejectProps` already PrimeVue Button props (Task 3).
- Dialog: `closeicon` slot gets `{ class }` (dialog/index.d.ts:346); `maximizeicon` gets `{ maximized, class }` (:371); `baseZIndex` (0) L222 and `autoZIndex` (true) L227 (11.8): the mask takes `ZIndex.set('modal', mask, baseZIndex || config.zIndex.modal)` on show and is cleared on hide and unmount, as primevue/dialog `onEnter`/`onAfterLeave`.
- Shared z-index stack (11.8; the reason progress.md:209 gave for leaving the Dialog props out was a dropdown opened inside a dialog sliding under it): every popup the port renders takes its z-index from the shared `ZIndex` stack in `src/utils/overlay.ts` when it opens, so a later popup is always above an earlier one. Most already do by now (menus, Tooltip, Toast, ColorPicker, TreeSelect, and Tasks 22 to 37's overlays through `useOverlayZIndex`); this task moves the rest: ConfirmPopover's Reka content, ConfirmDialogHost's dialog, DataTableFilterMenu's Reka content, FloatingConfigurator's panel, and any Reka content still left (`grep -rn "z-50" src/components --include=*.vue | grep -v src/components/ui/` lists candidates; a vendored part's static `z-50` is overridden by an inline z-index from the wrapper, not by editing the vendored file). The shell's Reka popups in `src/layout/AppTopbar.vue` are Plan 5 Task 3's (it rewrites the file); none of them can open inside a dialog.

**Carried:** progress.md:414 (Ruling I2), :423 ("Message clears its life timer on close as on unmount; Chip icon/removeicon slots, numeric label, and the name read up to three times...; Toast.lifecycle bus test tracked with spies restored in afterEach").

- [ ] **Step 1: Write the failing tests** for every item and carried item, and `src/components/overlayStacking.test.ts`: with an open `autoZIndex` Dialog, open each of Select, MultiSelect, AutoComplete, DatePicker, TreeSelect, ColorPicker, Password, Popover, ConfirmPopup, the DataTable filter menu, a popup Menu, a TieredMenu, a SplitButton menu, a Drawer and a Tooltip from inside it, and assert each popup's inline z-index is greater than the dialog mask's; a Dialog alone with `baseZIndex: 500` sets `501`; `autoZIndex: false` sets none; closing the inner popup then the dialog leaves the stack empty (ZIndex has no entries). `useConfirm()` outside an app with ConfirmationService throws; with it, `$confirm.require` opens the dialog host.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**; existing tests that call `useToast()` or `useConfirm()` mount with the services installed (a change of setup, not of expectation; the report lists them).
- [ ] **Step 4: Chromium check:** on `/uikit/overlay` and `/pages/crud`, open a Select inside a Dialog and a ConfirmPopup from a Dialog button on the port; the popup is visible above the mask and clickable.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** per component, and one for the stacking sweep.

### Task 39: Tabs TabView-era props and the Accordion family

**Builds on Plan 4b Task 23's local Tabs port** (commit 3162dc3 and its fix round): `src/components/tabs/` already carries PrimeVue's Tabs, TabList, Tab, TabPanels and TabPanel API under PrimeVue's names, and MenuDoc and PanelsDoc already use it. Task 23's fix round deletes the vendored `src/components/ui/tabs` (11.8). Read the committed files first and keep their tests green. A diff of the port against `tabs/index.d.ts`, `tab`, `tablist`, `tabpanels` and `tabpanel` at HEAD 6c1eec5 left only the TabPanel items below missing (the Tabs `value` model and the `previcon`/`nexticon` slots are present through `defineModel` and TabList's slot forwarding).

**Files:**

- Modify: `src/components/tabs/TabPanel.vue`, `src/components/tabs/Tabs.test.ts`
- Create: `src/components/accordion/Accordion.vue`, `AccordionPanel.vue`, `AccordionHeader.vue`, `AccordionContent.vue`, `context.ts`, `index.ts`; test `src/components/accordion/Accordion.test.ts`, `Accordion.keyboard.test.ts`
- Modify: `src/views/uikit/PanelsDoc.vue` (main's `<Accordion value="0"><AccordionPanel value="0"><AccordionHeader>...<AccordionContent>` markup replaces the vendored `ui/accordion` parts imported at PanelsDoc.vue:12)

**Interfaces:**

- Consumes: Task 1 locale; the local Tabs context (`src/components/tabs/context.ts`) as a model for the Accordion's provide and inject.
- Produces: TabPanel complete; the Accordion family. The vendored `src/components/ui/accordion` becomes unused: report it for the user (do not delete).

**Items:**

- TabPanel (tabpanel/index.d.ts; tabpanel/index.mjs:23-32 marks them "in TabView"): `header` L109, `headerStyle` L114, `headerClass` L119, `headerProps` L124, `headerActionProps` L129, `contentStyle` L134, `contentClass` L139, `contentProps` L144, `disabled` (false) L150; slot `header` L222. PrimeVue reads these only in the deprecated TabView (tabview/index.mjs:97-101, :371-400), which is not ported, so inside Tabs they are declared props and a declared slot with no rendering effect, with a comment saying so and a test that declaring them does not leak them onto the panel element as attributes.
- Accordion (accordion/index.d.ts): `value` (null) L121; `multiple` (false) L126; `activeIndex` (null; deprecated, still emitted) L132; `lazy` (false) L137; `expandIcon` L141; `collapseIcon` L145; `tabindex` (0) L150; `selectOnFocus` (false) L155; emits `update:value` L203, `update:activeIndex` L209, `tab-open` (`{ originalEvent, index }`) L215, `tab-close` L221, `tab-click` L227; slots `default` L184, `collapseicon` L188, `expandicon` L192. AccordionPanel: `value` L74; `disabled` (false) L79; `as` ('DIV') L84; `asChild` (false) L89; default slot L120 (asChild scope `{ class, active, a11yAttrs }`). AccordionHeader: `as` ('BUTTON') L79; `asChild` (false) L84; slots `default` L118, `toggleicon` (`{ active, class }`) L127. AccordionContent: `as` ('DIV') L87; `asChild` (false) L92; default slot L126 (content stays mounted under v-show unless `lazy`, as the Tabs port does). Keys from primevue/accordionheader `onKeydown` (ArrowDown/Up to the next/previous enabled header, Home, End, Enter, NumpadEnter and Space toggle); a header click emits `tab-click` and `tab-open` or `tab-close` as primevue/accordion `updateValue`.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the TabPanel props and the Accordion family as ports of primevue/accordion, accordionpanel, accordionheader and accordioncontent (the vendored `ui/accordion` is Reka's single-or-multiple model with `type` and `collapsible`, which PrimeVue does not have); migrate PanelsDoc.
- [ ] **Step 4: Chromium check:** Accordion keyboard and toggling on `/uikit/panel`, port against main.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** per family.

### Task 40: Stepper family with the Steps tablist; Splitter completeness check

**Builds on Plan 4b Task 23's local Splitter port** (commits f4798c2, 6c1eec5): `src/components/splitter/` already carries PrimeVue's Splitter and SplitterPanel API under PrimeVue's names, PanelsDoc already uses it, and Task 23's fix round deletes the vendored `src/components/ui/resizable` (11.8). A diff against `splitter/index.d.ts` and `splitterpanel/index.d.ts` at HEAD 6c1eec5 found nothing missing (the default slot is read through `useSlots`). This task only re-runs that check for Splitter and builds the Stepper family.

**Files:**

- Create: `src/components/stepper/Stepper.vue`, `StepList.vue`, `Step.vue`, `StepPanels.vue`, `StepPanel.vue`, `StepItem.vue`, `context.ts`, `index.ts`; tests `src/components/stepper/Stepper.test.ts`, `Stepper.keyboard.test.ts`
- Modify: `src/views/uikit/MenuDoc.vue` (main's Steps card, `<Stepper value="1"><StepList><Step value="1">Header I</Step><Step value="2">Header II</Step><Step value="3">Header III</Step></StepList></Stepper>`, replaces `AppSteps` at MenuDoc.vue:481 and the 0-based `activeStep` bridge at :114)

**Interfaces:**

- Consumes: nothing new (PrimeVue's Step renders a plain `<button>`, not its Button component).
- Produces: the Stepper family. `src/components/menu/AppSteps.vue` (and its test) and the vendored `src/components/ui/stepper` become unused: report them for the user (do not delete).

**Items:**

- Stepper (stepper/index.d.ts): `value` (null) L96; `linear` (false) L101; emit `update:value` L149; slots `default` L130, `start` L134, `end` L138.
- StepList: default slot L90.
- Step: `value` L86; `disabled` (false) L91; `as` ('BUTTON') L96; `asChild` (false) L101; default slot L139 (asChild scope `{ class, value, active, a11yAttrs, activateCallback }`).
- StepPanels: default slot L90. StepPanel: `value` L82; `as` L87; `asChild` (false) L92; default slot L116 (`{ active, value, activateCallback }`). StepItem: `value` L70; default slot L94. These three are part of Stepper's public API (StepPanel's `activateCallback` drives linear steppers), so they are included although main used only Stepper, StepList and Step.
- The Steps tablist, as main's MenuDoc Steps card renders it: the Stepper root is `role="tablist"` (stepper/index.mjs:59-62); each Step's root is `role="presentation"` with `aria-current="step"` on the active one, and its header is a `<button role="tab">` with `id`, `aria-controls` (the matching StepPanel) and the number and title inside (step/index.mjs:125-200); every enabled step is in the tab order (no `tabindex` attribute, so each is a Tab stop: no roving focus and no arrow-key handling), and a disabled step has `tabindex="-1"` and `disabled` (step/index.mjs:182). Clicking a step, or Enter or Space on its button, activates it (`update:value`). Linear mode disables every step after the active one (primevue/step `isStepDisabled`). The separator between steps renders inside the Step as PrimeVue's StepperSeparator.
- Splitter and SplitterPanel: re-run the Task 49 diff script on both files; expected: nothing missing. If something is, add it here with a failing test first.
- Splitter carry from the Plan 4b Task 23 re-review (progress.md, "Plan 4d carry (Splitter, Task 40)"): an invalid `stateStorage` value throws as PrimeVue's `getStorage` does, instead of becoming a warning inside the storage guard (validate it outside the try, or rethrow when it is not a storage-access error); a test where a `resizeend` listener throws and the resize still ends and unbinds; the warning for an unreadable stored value truncates the stored string.

- [ ] **Step 1: Write the failing tests** for every item: the tablist test asserts the root role, each step button's `role="tab"`, `aria-controls`, `aria-current` on the active step's root, and that Tab moves from step 1 to step 2 to step 3 while ArrowRight moves nothing.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** as ports of primevue/stepper, steplist, step, steppanels, steppanel and stepitem; migrate MenuDoc's Steps card.
- [ ] **Step 4: Chromium check:** on `/uikit/menu`, Tab through the Steps card on main and the port; the same three stops in the same order with the same accessible names and roles.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit**.

### Task 41: Carousel, Galleria, Image

Re-checked against the code after Plan 4b Task 22 landed (commits a75f591, 9e0fc21, 46e8ffc); the lists below are what is still missing at HEAD 1d20816.

**Files:**

- Modify: `src/components/Carousel.vue`, `Galleria.vue`, `galleria/*`, `ImagePreview.vue` and their tests; create `src/components/galleria/GalleriaFullScreen.vue` if the mask mode needs its own file

**Interfaces:**

- Consumes: Task 3 Button (`prevButtonProps`, `nextButtonProps`), Task 2 `useOverlayZIndex`, Task 1 locale.
- Produces: the three components complete.

**Items:**

- Carousel (carousel/index.d.ts): `circular` (false) L302 (wraps with cloned items, as primevue/carousel `isCircular`, `totalShiftedItems`); `autoplayInterval` (0) L307 (implies circular, pauses on hover); `prevButtonProps` ({ severity: 'secondary', text: true, rounded: true }) L322; `nextButtonProps` (same) L327.
- Galleria (galleria/index.d.ts): `visible` (false) L296 with emit `update:visible` L524 (full screen mode in a mask, `fullScreen` true, as primevue/galleria's GalleriaMask, replacing the port's "Toggle fullscreen" button); `showItemNavigatorsOnHover` (false) L321; `changeItemOnIndicatorHover` (false) L326; `thumbnailsPosition` ('bottom'; top, left, right) L351; `verticalThumbnailViewPortHeight` ('300px') L356; `showIndicatorsOnItem` (false) L366; `indicatorsPosition` ('bottom') L371; `baseZIndex` (0) L376; `maskClass` L380; `containerProps` L392; `prevButtonProps` L396; `nextButtonProps` L400; slots `indicator` (`{ index, activeIndex, tabindex }`) L465, `closeicon` L492, `previousitemicon` L496, `nextitemicon` L500, `previousthumbnailicon` L504, `nextthumbnailicon` L508. `activeIndex` is already a model (verified at Galleria.vue:60).
- Image (image/index.d.ts, port named ImagePreview until Task 48): `imageStyle` L186; `indicatorIcon` L195; `previewIcon` L199; `zoomInDisabled` (false) L204; `zoomOutDisabled` (false) L209; emits `show` L325, `hide` L329, `error` L333; slots `previewicon` L238, `indicatoricon` L243, `refresh` L247, `undo` L251, `zoomout` L255, `zoomin` L259, `close` L263, `image` (`{ class, style, errorCallback }`) L268, `preview` (`{ class, style, previewCallback }`) L287, `original` (`{ class, style, previewCallback }`) L305. The preview toolbar's Close button label, the Zoom labels and the mask semantics (role dialog, aria-modal) from primevue/image.

**Carried:** progress.md:457 ("clamp the roving tab stop when totalIndicators or thumbnail count shrinks; sliding cleared on transitioncancel or a fallback timer; reset the thumbnail viewport scroll on focusout; Galleria autoPlay stopping on navigation and the Image preview Close button/Zoom label/mask semantics").

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Chromium check:** circular Carousel wrap and autoplay pause on hover; Galleria full screen mask with thumbnails left; against a scratch route on main.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** per component.

### Task 42: PickList and OrderList A: selection model and events

Re-checked after Plan 4b Task 21 (commits 23b8edf, 8d9a3e5).

**Files:**

- Modify: `src/components/list/PickList.vue`, `OrderList.vue`, `ListItems.vue`, `useListboxSearch.ts`, and their tests; `src/composables/` or wherever `useBreakpointQuery` lives (grep for it)

**Interfaces:**

- Consumes: nothing new.
- Produces: the selection models Task 43 builds on.

**Items:**

- PickList (picklist/index.d.ts): `selection` (`[[], []]`) L301 with emit `update:selection` L568; `autoOptionFocus` (true) L317; `focusOnHover` (true) L322; `dataKey` optional (PrimeVue's is; compare with `equals` without it); emits `reorder` (`{ originalEvent, value, direction, listIndex }`) L573, `selection-change` (`{ originalEvent, value }`) L578, `move-to-target` (`{ originalEvent, items }`) L583, `move-all-to-target` L588, `move-to-source` L593, `move-all-to-source` L598, `focus` and `blur` (picklist/index.mjs:146, source over d.ts); slot `item` (`{ item, selected, index }`, deprecated alias of `option`) L433, and `option` gets `{ option, selected, index }` (L451).
- OrderList (orderlist/index.d.ts): `selection` (null) L184 with emit `update:selection` L365; `autoOptionFocus` (true) L196; `focusOnHover` (true) L201; `ariaLabel` L255; `ariaLabelledby` L259; emits `reorder` L370, `selection-change` L375, `focus` and `blur` (orderlist/index.mjs:122); slot `item` L294 and `option` with `{ option, selected, index }` (L312).

**Carried:** progress.md:442 ("useBreakpointQuery does not re-bind when breakpoint changes after mount"); progress.md:446 ("PickList re-binds its media query when breakpoint changes (picklist:140-143); option validity as PrimeVue's isNotEmpty (rejects empty arrays/objects) or the comment corrected (ListItems.vue:38-42); a test that the matchMedia listener is removed on unmount; the update:selection, selection-change, move-*, reorder, focus, blur emits").

- [ ] **Step 1: Write the failing tests** for every item and carried item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 43: PickList and OrderList B: controls, icons, button props

**Files:**

- Modify: `src/components/list/PickList.vue`, `OrderList.vue`, `ListItems.vue` and their tests

**Interfaces:**

- Consumes: Task 42; Task 3 Button and `ButtonPassThroughProps`.
- Produces: the two components complete.

**Items:**

- PickList (picklist/index.d.ts): `listStyle` L326; `striped` (false) L346; `showSourceControls` (true) L351; `showTargetControls` (true) L356; `buttonProps` ({ severity: 'secondary' }) L362; `moveUpButtonProps` L366; `moveTopButtonProps` L370; `moveDownButtonProps` L374; `moveBottomButtonProps` L378; `moveToTargetProps` L382; `moveAllToTargetProps` L386; `moveToSourceProps` L390; `moveAllToSourceProps` L394; `tabindex` (0) L398; slots `header` L427, `sourcecontrolsstart` L476, `sourcecontrolsend` L480, `movecontrolsstart` L484, `movecontrolsend` L488, `targetcontrolsstart` L492, `targetcontrolsend` L496, `moveupicon` L500, `movetopicon` L504, `movedownicon` L508, `movebottomicon` L512, `movetotargeticon` (`{ viewChanged }`) L517, `movealltotargeticon` L527, `movetosourceicon` L537, `movealltosourceicon` L547.
- OrderList (orderlist/index.d.ts): `listStyle` L205; `striped` (false) L220; `tabindex` (0) L224; `buttonProps` ({ severity: 'secondary' }) L235; `moveUpButtonProps` L239; `moveTopButtonProps` L243; `moveDownButtonProps` L247; `moveBottomButtonProps` L251; slots `controlsstart` L329, `controlsend` L333, `moveupicon` L337, `movetopicon` L341, `movedownicon` L345, `movebottomicon` L349.

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit**.

### Task 44: Small sweep: Panel, Fieldset, Toolbar, Timeline, ScrollTop, Chart, Breadcrumb, Menu model and popup menus

**Builds on Plan 4b Task 23's Timeline result** (B122).

**Files:**

- Modify: `src/components/Panel.vue`, `Fieldset.vue`, `Toolbar.vue`, `Timeline.vue`, `ScrollTop.vue`, `AppChart.vue`, `src/components/menu/AppBreadcrumb.vue`, `src/components/menu/model.ts`, `src/components/menu/MenuList.vue`, `src/components/menu/TieredMenu.vue`, and their tests

**Interfaces:**

- Consumes: Task 3 Button (`toggleButtonProps`, `buttonProps`), Task 2 `OverlayEventBus`.
- Produces: these components complete; `MenuModelItem` with an index signature.

**Items:**

- Panel (panel/index.d.ts): `toggleButtonProps` ({ severity: 'secondary', text: true, rounded: true }) L172; emit `toggle` (`{ originalEvent, value }`) L284; slots `togglebutton` (`{ collapsed, toggleCallback, keydownCallback }`) L228, `togglericon` (`{ collapsed }`) L249, `toggleicon` L259; `header` slot gets `{ id, class, collapsed }` (L206).
- Fieldset (fieldset/index.d.ts): `toggleButtonProps` L151; emit `toggle` L236; slots `togglericon` (`{ collapsed, class }`) L197, `toggleicon` L211; `legend` slot gets `{ toggleCallback }` (L185).
- Toolbar: `ariaLabelledby` (toolbar/index.d.ts:85).
- Timeline: `dataKey` (timeline/index.d.ts:129, key for each event item).
- ScrollTop (scrolltop/index.d.ts): `buttonProps` ({ rounded: true }) L131; slot `icon` (`{ class }`) L160.
- Chart (chart/index.d.ts, port named AppChart until Task 48): `width` (300) L113; `height` (150) L118; `canvasProps` L122; emits `select` (`{ originalEvent, element, dataset }`) L154, `loaded` (chart) L159; methods `refresh()` L170, `reinit()` L176, `generateLegend()` L182.
- Breadcrumb: `ariaLabel` L146, `ariaLabelledby` L150 (breadcrumb/index.d.ts) as declared props on the nav.
- Menu model: `MenuModelItem` gets `[key: string]: any` as PrimeVue's MenuItem (menuitem/index.d.ts), so extra item fields type-check.
- Menu and TieredMenu in popup mode: a click inside emits `overlay-click` on `OverlayEventBus` (Task 2; menu/index.mjs:466, tieredmenu/index.mjs:577).

- [ ] **Step 1: Write the failing tests** for every item.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Task verification**.
- [ ] **Step 5: Commit** per component.

### Task 45: StyleClass directive; the landing topbar returns to v-styleclass

**Files:**

- Create: `src/directives/styleclass.ts` (`vStyleclass`), `src/directives/styleclass.test.ts`; `src/utils/dom.ts` only if `getTargetElement` and `isElement` are not already ported somewhere in `src/utils` (grep first; port them from `@primeuix-utils/dist/dom`)
- Modify: `src/assets/tailwind.css` (the `animate-scalein` and `animate-fadeout` utilities and their keyframes, copied from `tailwindcss-primeui` 0.6.1 `v4/utils/animation.css` and `v4/utils/keyframes.css` with a provenance comment: StyleClass hides the menu on `animationend`, so without these two animations the landing menu would never close; Plan 4c Task 3, which reproduces the whole `tailwindcss-primeui` vocabulary, keeps them); `src/components/landing/TopbarWidget.vue` (main's markup at `main:src/components/landing/TopbarWidget.vue:36-46`: the menu Button with `v-styleclass="{ selector: '@next', enterFromClass: 'hidden', enterActiveClass: 'animate-scalein', leaveToClass: 'hidden', leaveActiveClass: 'animate-fadeout', hideOnOutsideClick: true }"` and the next sibling `hidden lg:flex` panel, replacing the port's `menuOpen` ref toggle); its test if one exists, else create `src/components/landing/TopbarWidget.test.ts`
- Not modified here, owned by Plan 5 Task 3 (it rewrites `src/layout/AppTopbar.vue` and `src/layout/AppConfigurator.vue`): the two `v-styleclass` uses at `main:src/layout/AppTopbar.vue:89` and `:101`, and the one at `main:src/components/FloatingConfigurator.vue:14`, whose `@next` target is AppConfigurator's root panel (`main:src/layout/AppConfigurator.vue:208`, `config-panel hidden absolute ...`), so it cannot return before AppConfigurator does. This task's report states that carry for Plan 5 Task 3, with the three bindings verbatim, and that AppTopbar's `p-anchored-overlay-enter-active` and `p-anchored-overlay-leave-active` are PrimeVue stylesheet classes the shell must define locally.

**Interfaces:**

- Consumes: the Button wrapper (Task 3), whose root must be the `<button>` element so a directive on `<Button>` reaches it (assert it in the test).
- Produces: `vStyleclass` (`Directive<HTMLElement, StyleClassOptions>`) and `StyleClassOptions`, exported from `src/directives/styleclass.ts`.

**Items (styleclass/index.d.ts:18-69; behaviour from styleclass/index.mjs):**

- Options: `selector` (`'@next'`, `'@prev'`, `'@parent'`, `'@grandparent'` or a CSS selector, resolved by `getTargetElement`) L22; `enterFromClass` L26; `enterActiveClass` L30; `enterToClass` L34; `leaveFromClass` L38; `leaveActiveClass` L42; `leaveToClass` L46; `hiddenClass` L50; `hideOnOutsideClick` (false) L55; `toggleClass` L59; `hideOnResize` (false) L64; `resizeSelector` (`'window'`) L69.
- Behaviour: the host gets `data-pd-styleclass`; a click on the host toggles `toggleClass` on the target when given, else enters when `target.offsetParent === null` and leaves otherwise (:18-28); enter adds `enterActiveClass`, removes `enterFromClass`, and on `animationend` removes the active class and adds `enterToClass`; `animationcancel` only clears the animating flag; a click while animating does nothing (`$_pstyleclass_enter_animating`); an `enterActiveClass` containing `slidedown` animates `max-height` from 0 to `scrollHeight` (:37-43); without `enterActiveClass` the from and to classes swap at once; leave mirrors enter with the leave classes (:88-124); `hideOnOutsideClick` binds a document click listener on enter that leaves when the click is outside both host and target, and unbinds when the target is hidden or `position: static` (:127-140, :203-207); `hideOnResize` leaves on a window resize, or on a ResizeObserver change of `resizeSelector`'s element ignoring the first observation (:146-195); unmount removes the click, document and resize listeners.

- [ ] **Step 1: Write the failing tests** for every option and behaviour (jsdom has no layout, so the tests define `offsetParent` on the target with `Object.defineProperty` to choose enter or leave, and dispatch `animationend` and `animationcancel` by hand); plus TopbarWidget: clicking the menu button removes `hidden` and adds `animate-scalein` on the panel, `animationend` removes `animate-scalein`, an outside click adds `animate-fadeout`, then `animationend` adds `hidden`.
- [ ] **Step 2: Run** them. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `vStyleclass` as a port of styleclass/index.mjs; add the two animations; move TopbarWidget back to main's markup.
- [ ] **Step 4: Chromium check:** on `/landing` at 390px width, open and close the menu with the button and with an outside click, port against main; the panel shows with the scale-in and hides after the fade-out in both.
- [ ] **Step 5: Task verification** (covering: `src/directives/styleclass.test.ts`, the TopbarWidget test, `src/views/pages.test.ts`).
- [ ] **Step 6: Commit** (`feat: v-styleclass ports PrimeVue's StyleClass; the landing topbar menu uses it as main did`).

### Task 46: FocusTrap, AnimateOnScroll and Badge directives

**Files:**

- Create: `src/directives/focustrap.ts` (`vFocustrap`), `src/directives/animateonscroll.ts` (`vAnimateonscroll`), `src/directives/badge.ts` (`vBadge`), with a test file each

**Interfaces:**

- Consumes: Task 5's Badge data hooks (the directive's span carries the same `data-severity` and dot hooks so Plan 4c styles both together).
- Produces: `vFocustrap` (`Directive<HTMLElement, FocusTrapOptions | undefined>`), `vAnimateonscroll` (`Directive<HTMLElement, AnimateOnScrollOptions | undefined>` with the `once` modifier), `vBadge` (`Directive<HTMLElement, string | number | { value?: string | number } | null | undefined>` with the `info`, `success`, `warn`, `danger` modifiers), and their option types. The internal `src/components/date-picker/focusTrap.ts` stays as it is (it carries ruled DatePicker behaviour, progress.md:304); the report says so.

**Items:**

- FocusTrap (focustrap/index.d.ts:20-30; focustrap/index.mjs): options `disabled` (false) L25; `autoFocus` (false in the source's `autoElementFocus`; the d.ts says true, source wins) L30; and the options the source reads beyond the d.ts: `autoFocusSelector`, `firstFocusableSelector`, `lastFocusableSelector`, `tabIndex` (0), `onFocusIn`, `onFocusOut`. Behaviour: on mount, unless disabled, two hidden focusable spans (`data-p-hidden-focusable="true"`, `role="presentation"`, `aria-hidden="true"`, `tabindex`) are inserted first and last, whose focus wraps to the last or first focusable element inside (`onFirstHiddenElementFocus`, `onLastHiddenElementFocus`); an `[autofocus]` element inside gets focus on mount, or with `autoFocus` the first focusable; a MutationObserver moves focus to the next focusable element when the focused child is removed; `focusin` and `focusout` call the callbacks; `updated` with `disabled` unbinds; the host gets `data-pd-focustrap`.
- AnimateOnScroll (animateonscroll/index.d.ts:15-57; animateonscroll/index.mjs): options `enterClass` L19; `leaveClass` L23; `root` L27; `rootMargin` L31; `threshold` (0.5 in the source) L35; modifier `once` L57 (off unless written: the source reads `$modifiers.once`, so the d.ts default true does not apply). Behaviour: opacity 0 on create when `enterClass` is set; an IntersectionObserver, observing after a `setTimeout(0)`, enters on intersection and, once active, leaves when the element goes out below (`boundingClientRect.top > 0`); enter and leave swap the classes and set opacity; `animationend` removes both classes and, without `once`, re-observes through a reset observer (threshold 0) that restores opacity 0 when the element leaves below; `once` disconnects after the first enter; unmount disconnects both observers; the host gets `data-pd-animateonscroll`.
- Badge directive (badgedirective/index.d.ts:38-155; badgedirective/index.mjs): value a string, a number or `{ value }`; modifiers `info` (default when none), `success`, `warn`, `danger`. Behaviour: logs `Deprecated since v4. Use OverlayBadge component instead.` with `console.warn` on mount, as PrimeVue does (a quirk, copied); appends a `<span id="pv_id_..._badge">` with the value as a text node (never `innerHTML` of the value), a dot when the value is null or undefined and a circle when its text has one character; the host gets `data-pd-badge` and `data-p-overlay-badge="true"`; `updated` rewrites the text and the dot and circle state when the value changes.

- [ ] **Step 1: Write the failing tests** for every item (IntersectionObserver replaced in the test by a class that records its callback and options, since `src/test/setup.ts`'s stub never calls back; `vi.useFakeTimers({ toFake: ['setTimeout'] })` for the observe delay).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the three as ports of their PrimeVue sources; add one THIRD_PARTY_NOTICES entry covering Tasks 45 to 47.
- [ ] **Step 4: Chromium check:** a scratch route on both builds with a `v-focustrap` form (Tab and Shift+Tab wrap at the ends) and a `v-animateonscroll` card list (enter on scroll down, leave on scroll back up, `.once` enters only once).
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** per directive.

### Task 47: Ripple directive and the ripple across components

**Files:**

- Create: `src/directives/ripple.ts` (`vRipple`), `src/directives/ripple.test.ts`
- Modify (apply `v-ripple` on the elements PrimeVue's templates put it on; `grep -l "_directive_ripple" primevue/*/index.mjs` lists the components, and each template shows the element): `src/components/Button.vue`; `src/components/accordion/AccordionHeader.vue`; `src/components/tabs/Tab.vue` and `TabList.vue` (navigators); `src/components/AutoComplete.vue`, `Select.vue`, `MultiSelect.vue`, `Listbox.vue` (options); `src/components/DatePicker.vue` and `date-picker/*` (day, month and year cells, navigator buttons); `src/components/data-table/*` (sortable headers, row toggler, row editor buttons, filter menu buttons, as primevue/datatable) and `TreeTable.vue` (toggler); `src/components/Paginator.vue` (page links and navigators); `src/components/Galleria.vue` and `galleria/*` (navigators); `src/components/Message.vue` and `toast/ToastMessage.vue` (close buttons); `src/components/Fieldset.vue` (legend toggle); `src/components/ToggleButton.vue`; `src/components/tree/TreeNode.vue` (toggler); `src/components/menu/*` (Menu, TieredMenu, ContextMenu, Menubar, MegaMenu and PanelMenu item content); tests in each component's test file

**Interfaces:**

- Consumes: `useConfig().ripple` (Task 1); `getOuterWidth` from `src/utils/overlay.ts`, plus `getOffset` and `getOuterHeight` ported beside it if absent.
- Produces: `vRipple` (`Directive<HTMLElement, undefined>`).

**Items (ripple/index.d.ts declares no options besides pt and dt; behaviour from ripple/index.mjs):**

- When `config.ripple` is true at mount, the host gets `data-pd-ripple="true"`, `overflow: hidden` and `position: relative`, and an ink child `<span role="presentation" aria-hidden="true" data-p-ink="true" data-p-ink-active="false">` (`createRipple`).
- `mousedown` on the host: nothing if the ink is missing or `display: none`; otherwise `data-p-ink-active` goes false, the ink is sized the first time to a `max(outerWidth, outerHeight)` square, positioned at the pointer (`pageX - offset.left - width/2`, `pageY - offset.top - height/2`), `data-p-ink-active` goes true, and back to false on the ink's `animationend` or after 401ms, whichever comes first (`onMouseDown`, `onAnimationEnd`).
- `config.ripple` changing at runtime adds or removes the ink, the attribute and the listener on every mounted host (the `config.ripple` watcher); unmount removes the ink and the host styles (`remove`).
- Defects not copied, recorded in the report: `unbindEvents` removes a freshly bound function, so the mousedown listener is never removed; the position adds `document.body.scrollTop` to x and `scrollLeft` to y, axes swapped. The port removes the listener it added and uses each axis's own scroll offset (both read 0 in standards mode, so main's pages show no difference).
- The ink's look (colour, the scale animation) is Plan 4c's; until then the ink is unstyled. Main sets no `ripple`, so with the default `false` no page changes.

- [ ] **Step 1: Write the failing tests** in `ripple.test.ts` (no ink with `ripple` false; an ink after `config.ripple = true` and `nextTick`; mousedown with `pageX`/`pageY` and a stubbed offset sets the ink's `top` and `left` and `data-p-ink-active="true"`; `animationend` and the 401ms timer each reset it, under `vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })`; unmount removes it), and one test per component that its rippled element gets an ink in an app with `Config` installed with `ripple: true`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** `vRipple` and apply it across the listed components.
- [ ] **Step 4: Chromium check:** with `ripple: true` in a scratch build of both, press a Button and a DataTable sortable header; the ink element appears at the pointer and toggles `data-p-ink-active` with the same timing.
- [ ] **Step 5: Task verification**.
- [ ] **Step 6: Commit** (the directive, then the sweep).

### Task 48: PrimeVue component names

Copied PrimeVue markup names its components by PrimeVue's names; the port renamed thirteen. This task renames them so `<Rating>`, `<Password>`, `<Editor>`, `<Image>`, `<Chart>`, `<Menu>`, `<Menubar>`, `<MegaMenu>`, `<ContextMenu>`, `<Breadcrumb>`, `<ConfirmPopup>`, `<ConfirmDialog>` and `<InputMask>` work as written. It changes file names and imports only; behaviour and tests are unchanged apart from import paths. (11.8 confirms these names.) It runs after Tasks 45 to 47 so the directive and ripple work lands under the current names and this task stays a pure rename.

**Files:**

- Rename (git mv, then update every import): `src/components/StarRating.vue` to `Rating.vue`; `PasswordInput.vue` to `Password.vue`; `QuillEditor.vue` to `Editor.vue`; `ImagePreview.vue` to `Image.vue`; `AppChart.vue` to `Chart.vue`; `menu/MenuList.vue` to `menu/Menu.vue`; `menu/AppMenubar.vue` to `menu/Menubar.vue` (and `AppMenubarSub.vue` to `MenubarSub.vue`); `menu/AppMegaMenu.vue` to `menu/MegaMenu.vue` (and its Sub); `menu/AppContextMenu.vue` to `menu/ContextMenu.vue`; `menu/AppBreadcrumb.vue` to `menu/Breadcrumb.vue`; `ConfirmPopover.vue` to `ConfirmPopup.vue`; `ConfirmDialogHost.vue` to `ConfirmDialog.vue`; `MaskedInput.vue` to `InputMask.vue`; their test files likewise; `src/components/menu/index.ts` exports.
- A component whose PrimeVue name is also a global constructor (`Image`) is imported under that name only in templates' script setup; add a lint-safe local name if ESLint flags shadowing, and say so.

- [ ] **Step 1: Rename and update imports** (`grep -rln` each old name across `src`).
- [ ] **Step 2: Task verification** (covering: every renamed test file; the full suite count equals the count before the task).
- [ ] **Step 3: Commit** (`refactor: ported components take PrimeVue's names`).

### Task 49: Close-out

- [ ] **Step 1: Coverage check:** for every component in audit section 1, run `/tmp/b0bbb9a0-plan4d/diff.mjs <primevue dir> <Name> <port file>` (the script used to re-check Tasks 41 to 43; it compares the d.ts surface with the port's compiled props, emits and slot names). If `/tmp` was cleaned, recreate it outside the repository: it reads the `<Name>Props`, `<Name>EmitsOptions`, `<Name>Slots` and `<Name>Methods` interfaces from `primevue/<dir>/index.d.ts` (skipping `pt`, `ptOptions`, `dt`, `unstyled`), compiles the port file with `@vue/compiler-sfc` from `/data/Projects/sakai-vue-ts/node_modules` for its props bindings and emits, scans `<slot name>` tags and `defineExpose`, and prints each d.ts name missing after lower-casing and removing dashes and colons. Slots supplied through dynamic names or `templates=slots` show as missing and are checked by hand, as the audit did. Expected: nothing missing except the ruled exclusions, each named.
- [ ] **Step 2: Registry check:** `grep -rln "components/ui/" src/views src/components/dashboard src/components/landing` lists no vendored component that has a PrimeVue wrapper. Expected: empty, or only parts with no PrimeVue counterpart (each named).
- [ ] **Step 3: Unused list:** report every vendored folder and local component no longer imported, for the user.
- [ ] **Step 4: Full verification:** `bun run type-check`, `bun run lint`, `bun run test`, `bun run build`, `bunx prettier --check "src/**/*.{ts,vue}"`.
- [ ] **Step 5: Chromium sweep:** load every route in `src/router/index.ts` on the port and main; no console error or Vue warning on the port; every interactive control main shows is present.
- [ ] **Step 6:** The review gate for this plan's commits runs with Plan 5's gate over `main...HEAD` (progress.md:22); record in the ledger that Plan 4d is complete and what the gate must cover.

---

## Task dependency graph

```text
T1 config ──> T2 contracts (incl. OverlayEventBus) ──> T3 Button ──> T4 pages to Button
                    │                                    │
                    │                                    ├──> T33 Password, T36 FileUpload, T37 Drawer/Popover,
                    │                                    │    T38 Toast..Dialog + services + z-index stack (after T22..T37),
                    │                                    │    T41 media, T42 ──> T43 lists, T44 small sweep, T32 DatePicker B
                    │                                    ├──> T5 display wrappers (Button badge uses Badge) ──> T46 directives (Badge hooks)
                    │                                    └──> T45 StyleClass (directive on <Button>)
                    ├──> T6 form wrappers
                    ├──> T29 Tree ──> T30 TreeSelect
                    ├──> T31 DatePicker A ──> T32 DatePicker B
                    └──> T34, T35 editable sweeps
T7 Paginator ─┐
T8 extraction ┼──> T9 DataTable facade (also needs T2, T6) ──> T10 TreeTable facade
              │         │
              │         ├──> T11 columns ──┐
              │         ├──> T12 paging/sort ─┤
              │         ├──> T13 filtering (bus listener, T2) ─┤
              │         ├──> T14 selection ──┼──> T20 layout/state/export ──> T21 TreeTable rest (also T10, T17)
              │         ├──> T15 expansion ──┤
              │         ├──> T16 editing ────┤
              │         ├──> T17 resize/reorder
              │         ├──> T18 row reorder/frozen
              │         └──> T19 VirtualScroller ──> T22 Select A ──> T23 Select B
              │                                         ├──> T24 ──> T25 MultiSelect
              │                                         ├──> T26 Listbox
              │                                         └──> T27 ──> T28 AutoComplete
Plan 4b Task 23 (local Tabs and Splitter ports, ui/tabs and ui/resizable deleted) ──> T39 TabPanel + Accordion, T40 Stepper + Splitter check, T44 (Timeline)
T1 (config.ripple) and every component task T3..T44 ──> T47 Ripple sweep
T1..T47 ──> T48 PrimeVue names ──> T49 close-out
Plan 4d T45 ──> Plan 5 Task 3 (AppTopbar and FloatingConfigurator v-styleclass, carried in T45's report)
```

Execution order is the task numbers; every arrow points forward, so the numbered order satisfies the graph.

## Look work for Plan 4c

Markup this plan adds that Plan 4c must style (4c task numbers from `docs/superpowers/plans/2026-11-14-shadcn-migration-plan-4c-sakai-look.md`; this plan does not edit that file):

- **4c Task 3 (Tailwind vocabulary):** keep the `animate-scalein` and `animate-fadeout` utilities Task 45 adds (StyleClass on the landing topbar waits for their `animationend`); Plan 5 Task 3 needs AppTopbar's `p-anchored-overlay-enter-active` and `p-anchored-overlay-leave-active` defined locally.
- **4c Task 4 (Button group):** the Button wrapper's severities by `data-severity` combined with `data-variant` outlined/text/link, `data-raised`, `data-rounded`, `data-plain`, `data-size`, `data-icon-pos` top/bottom, `data-loading`, the in-button Badge; ButtonGroup; every `*ButtonProps` default now rendered through the wrapper (Dialog, Drawer, Panel, Fieldset, DatePicker, FileUpload, PickList, OrderList, Carousel, Galleria, ScrollTop, DataTable filter and edit buttons). The Ripple ink (Task 47): its colour per surface and severity and its scale-out animation on `data-p-ink-active="true"` (PrimeVue's ripple style and the preset's `ripple` tokens), on every element that carries `v-ripple` when `config.ripple` is on.
- **4c Task 5:** Tag and Badge wrappers (severities, `rounded`, Badge sizes and dot), the Badge directive's span (Task 46: overlay position on its host, dot and circle, severities), Skeleton shapes and wave animation, ScrollPanel custom scrollbars, OverlayBadge sizes.
- **4c Task 6:** Toast icon slots and breakpoints; Message `size` and `variant` (outlined, simple).
- **4c Task 7 (forms):** InputText, Checkbox, RadioButton and ToggleSwitch wrappers (native inputs, invalid, filled variant, sizes, indeterminate, readonly); IconField and InputIcon spacing; Fluid widths; Select (panel, groups, checkmark, filter field, clear and loading icons, editable input); MultiSelect chips and tokens, header checkbox; Listbox checkmark, striped rows, groups; AutoComplete chips, dropdown button, loader; Password meter overlay with header and footer, mask icons, clear icon; TreeSelect chip display; DatePicker time picker, multiple months, week numbers, icon display input, button bar; InputMask, Textarea, ToggleButton and SelectButton sizes and invalid states; Knob and Rating invalid.
- **4c Task 8 (DataTable group):** footer row and column groups, filter row (`filterDisplay="row"`), multi-sort order badges, `stripedRows`, `size` small and large, cell and row editors with their buttons, column resizer handles and reorder indicators, row reorder handles and indicators, frozen rows, radio selection column, row group toggler and rowspan cells, context menu row highlight, `paginatorPosition` top and both, loading icon, VirtualScroller loader; TreeTable as its own component (same table look); Paginator icon slots and responsive templates.
- **4c Task 9 (menus and steps):** the local Tabs port (active bar, scroll navigators); the Stepper family (Task 40: the tablist of step buttons with number and title, the separator between steps, the active step, StepPanels).
- **4c Task 10 (overlays):** Drawer (all five positions, header, footer, mask), Popover (arrow, breakpoints); the z-index order Task 38 sets is behaviour and needs no look work.
- **4c Task 11 (panels and media):** the Accordion family now a local port (Task 39: header, toggle icons, content), Card slots, the local Splitter's gutter and handle, Galleria full screen mask, thumbnail positions left/right/top, indicators on item, Image preview toolbar slots, Carousel circular clones, PickList and OrderList striped rows and control slots, Panel and Fieldset toggle buttons, Tree drag indicators and loading mask.
- **4c Task 12:** FileUpload progress bar, upload and cancel buttons, file label slot; Chart `width`/`height` sizing.

## Self-review

**1. Spec coverage (section 11):**

- 11.1 no gaps: every audit section 2 component has an owning task (DataTable and Column: 9, 11 to 20; TreeTable: 10, 21; Paginator: 7; DataView: no items; Tree: 29; TreeSelect: 30; PickList and OrderList: 42, 43; Timeline: 44; Chip: 38; Avatar, AvatarGroup, ProgressBar, FloatLabel, Divider, MegaMenu, TieredMenu, PanelMenu, Menubar, ContextMenu: no API items, ripple in 47, overlay bus for the popup menus in 44; SplitButton: 3 (`buttoncontent` out by 11.8); Message: 38; Chart: 44; InputNumber: 35; Dialog: 3, 38; SelectButton: 34; OverlayBadge: 5; Textarea: 34; Rating: 35; Password: 33; Toolbar: 44; ToggleButton: 34; Toast: 38; Slider: 35; MultiSelect: 24, 25; FileUpload: 36; DatePicker: 31, 32; AutoComplete: 27, 28; Listbox: 26; ColorPicker: 35; Knob: 35; Galleria and Image: 41; Fieldset and Panel: 44; Editor: 35; InputMask: 34; ScrollTop: 44; Menu: 44; Breadcrumb: 44; ConfirmPopup: 38); the 2.x registry components (Button 3; InputText, Checkbox, RadioButton, ToggleSwitch 6; Tag, Badge, Skeleton, Card, InputGroup 5; Tabs 39 on Plan 4b Task 23's port; Accordion 39; Stepper 40; Splitter 40 on Plan 4b Task 23's port; Drawer, Popover 37; Select 22, 23; Carousel 41; ButtonGroup 3); section 3 items (Fluid 2; IconField, InputIcon, ScrollPanel 5; FilterMatchMode, FilterOperator, FilterService 2; config 1; ToastService and ConfirmationService 38; ColumnGroup, Row 9, 11; StyleClass 45; FocusTrap, AnimateOnScroll, Badge directive 46; Ripple and `config.ripple` 1, 47); cross-cutting X1 (Global Constraints: components, 11.7), X2 and X9 (2, applied in 6, 22 to 36), X3 (2, 3, 6), X4 (1), X5 (2, 3), X6 (2, applied per overlay task, and the stacking sweep in 38), X7 (19, applied in 23, 25, 26, 28), X8 (2, applied in 22 to 28), X10 (38: ToastService with `$toast` and ConfirmationService with `$confirm`), X11 (bus in 2, wired in 13, 22, 24, 27, 30, 31, 33, 35, 37, 38, 44). Appendix A cleanups are folded into 2, 8, 20, 27, 31, 35, 36, 38. Appendix B items are not re-planned.
- 11.5 full API: each task's item list is the complete remaining surface for its components, re-checked for Tasks 41 to 43 against the code after Plan 4b Tasks 21 and 22, and for Tasks 39, 40 and 44 against the local Tabs, Splitter and Timeline at HEAD 6c1eec5 (only TabPanel's TabView-era props and `header` slot, and Timeline's `dataKey`, were missing).
- 11.6 no PrimeVue at runtime: Global Constraints; VirtualScroller, drag and drop and the five directives built locally; THIRD_PARTY_NOTICES entries per task.
- 11.7: DataTable and TreeTable facades (9, 10) with pages moved; the eighteen registry components have PrimeVue-API components with pages moved (3 to 6, 22, 37, 39, 40; Tabs and Splitter by Plan 4b Task 23; Carousel was already a local port); PrimeVue prop and event names (Paginator 7, DataTable 9, Password `toggleMask`, MultiSelect `display`, FileUpload `customUpload` and `error`, Image `preview` already done); icon props stay components; embla removal was done in 1d20816.
- 11.8: the five directives (45 to 47) with the landing topbar back on `v-styleclass` (45) and the shell's three uses carried to Plan 5 Task 3, which rewrites `AppTopbar.vue` and `AppConfigurator.vue` (FloatingConfigurator's binding targets AppConfigurator's root, so it goes with them); Dialog `baseZIndex`/`autoZIndex` with every popup on the shared ZIndex stack, ConfirmationService with `$confirm`, and ConfirmPopup on the overlay event bus (38, bus from 2); `buttoncontent` stays out (Global Constraints); PrimeVue's component names (48, confirmed); `ui/tabs` and `ui/resizable` removed by Plan 4b Task 23's fix round, with 39 and 40 building on the local ports.
- Gaps found and fixed while writing: the audit's Column defaults for `reorderableColumn` and `exportable` (d.ts says false, BaseColumn says true); DataTable `update:totalRecords` and PickList/OrderList `focus`/`blur` (source over d.ts); Stepper's StepPanels, StepPanel and StepItem as part of Stepper's API; FocusTrap's `autoFocus` default (false in the source) and its options beyond the d.ts; AnimateOnScroll's `threshold` 0.5 and `once` off by default (source); `useOverlayZIndex` uses `baseZIndex || config.zIndex[key]` as PrimeVue does, not a sum.

**2. Placeholder scan:** no "TBD", "handle edge cases" or "add validation" lines; each code step names its file, signature and PrimeVue source; the two `// ...` markers in the config interfaces point at exact d.ts line ranges to copy verbatim, which is a decision, not a gap. Task 11's `filterHeaderStyle`/`filterHeaderClass` and Column `loading` slot name the task that renders their cell (13, 19) and require the report to say where they landed. Task 45's carry to Plan 5 Task 3 names the three bindings by file and line on main.

**3. Type consistency:** `useConfig`/`usePrimeVue`/`Config` (1) used in 7, 13, 22, 33, 38, 39, 47 (`config.ripple`); `useBaseInput`/`useBaseEditableHolder`/`BaseInputProps` (2) in 6, 22 to 35; `useFluid`/`Fluid` (2) in 3, 6; `ButtonProps`/`ButtonPassThroughProps`/`shadcnButtonVariant` (2) in 3, 16, 32, 36, 37, 41, 43, 44; `FilterMatchMode`/`FilterOperator`/`FilterService` (1, 2) in 9, 13, 21, 29; `OverlayProps`/`resolveAppendTo`/`useOverlayZIndex` (2) in 22, 23, 25, 28, 30, 33, 37, 38; `OverlayEventBus`/`OverlayClickEvent` (2) in 13, 22, 24, 27, 30, 31, 33, 35, 37, 38, 44 (the earlier draft created the bus in Task 31 after Task 13 needed it; it now comes from Task 2, and Task 31 only emits); `formatMessage` (2) in 22 to 28; `PaginatorPageState` and the Paginator props (7) in 9, 10, 12, 21; `ColumnProps`/`ColumnNode`/`collectColumns`/`columnProp`/`toColumnNode`/`toColumnDef`/`ColumnDefContext` (9) in 10, 11, 16; `useSortModel`/`usePageModel` (12), `useRowSelection` (14), `useColumnResize` (17) in 21; `useOptionList`/`OptionListConfig` (22) in 24 to 28; `VirtualScroller` and its types (19) in 23, 25, 26, 28; `vStyleclass`/`StyleClassOptions` (45), `vFocustrap`, `vAnimateonscroll`, `vBadge` (46) and `vRipple` (47) follow `vTooltip`'s export style. Task numbering: 1 to 49 with no gaps; every "Task N" reference to the renamed tasks was updated (component names 48, close-out 49, the diff script in 40 points at 49).

**4. Review Focus:** RF1 and RF2 in Task 9, RF3 in Tasks 14 and 15, RF4 in Task 12, RF5 in Tasks 1 and 22. Checked against other candidates: uncontrolled use with `defaultValue` (Task 2's tests and every wrapper's item list), `<Fluid>` with an explicit `fluid: false` (Task 2 test), appendTo self (Task 2 and per overlay task), a dropdown opened inside a dialog (Task 38's stacking test), a click in a nested overlay inside a filter menu or Popover (Tasks 13 and 37 through the bus), keyless items in menus (ruled, progress.md:158), state restore with columns that no longer exist (Task 20's `restoreState` port covers PrimeVue's own guard).

**5. Proportion:** the plan is long because 11.5 asks for about 1,300 items and the brief requires each task's list to be complete; code blocks are limited to the shared interfaces and four worked examples, and every other item is a one-line requirement with its source line.
