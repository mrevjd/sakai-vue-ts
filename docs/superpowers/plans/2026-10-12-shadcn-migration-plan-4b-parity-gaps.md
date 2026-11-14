# PrimeVue Parity Gaps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close every behavioural and visible difference between the shadcn-vue port and the PrimeVue original, so the migration is a true 1-for-1 replacement.

**Architecture:** One read-only audit first, comparing every page and shared component on `main` (the PrimeVue original) against this branch and against PrimeVue 4.5.5's own source, so unknown gaps surface before any fixing. Then fixes for the five gaps already confirmed: the paginator's defaults, multi-rule column filters, custom filter clear and apply buttons, a sort control the original lacked, and a false comment. The audit's new gaps are added to this plan as tasks, with code, before they are executed. A phase gate closes it.

**Tech Stack:** Vue 3.5, TypeScript 6 strict, TanStack Table 9.2.4 through the local `DataTable` wrapper, shadcn-vue 2.8.2 on Reka UI 2.10.4, Tailwind 4.3, Vitest 4.1 with jsdom, Bun.

**Spec:** `docs/superpowers/specs/2026-09-12-shadcn-vue-migration-design.md`. The binding requirement is the user's: "This is a one for one replacement so there should be no gaps" (2026-10-12). Where the spec and PrimeVue's behaviour disagree, PrimeVue's behaviour on `main` wins.

## Global Constraints

- Parity reference: `git show main:<path>` for the original page, and PrimeVue 4.5.5 source at `/home/evan/.claude/jobs/b0bbb9a0/tmp/primevue-ref/` (`primevue/`, `@primevue/core/`). PrimeVue is no longer in `node_modules`.
- No gap is accepted, waived or called cosmetic by an implementer, a reviewer or the controller. A gap that cannot be closed is reported to the user as a question.
- Bun only: `bun run test <path>`, `bun run type-check`, `bun run lint`, `bun run build`, `bunx prettier --check <files>`. Never npm, npx, yarn, bare `bun test` or bare `bun build`.
- No new dependency without asking the user.
- Tests select by `data-slot`, ARIA attributes or role, never by Tailwind classes. Never weaken or skip a test; an expectation that encoded a gap is corrected and the report says so.
- `<script setup lang="ts">`; comments say why, not what; no em dashes anywhere (code, comments, commits); no AI attribution on commits.
- Button prop order: `variant`, `size`, `class`, then other attributes and bindings. Icon-only buttons carry `aria-label` and a `size`.
- Severity to colour, for `ghost` buttons: `info` adds `text-sky-500`, `danger` adds `text-destructive` (`conversion-rules.md` in the Plan 4 workspace).
- Never stage `.superpowers/` or `components.d.ts`; stage files by name.

## Review Focus

- A "Match Any" filter whose second rule is still blank: PrimeVue treats a blank rule as a match, so every row shows. Users will expect the port to do the same, and a naive "ignore blank rules" changes results. Pinned in Task 3.
- Reopening a menu after applying two rules: both rules and the operator must come back, not just the first rule. Pinned in Task 3.
- Removing rules down to one: the Remove Rule button disappears at one rule, and Add Rule disappears at `maxConstraints` (2). Pinned in Task 3.
- A paginator with no `pageSizeOptions`: no rows-per-page select at all, so a user cannot pick a page size the original never offered. Pinned in Task 2.
- Clear after two rules: the menu resets to one blank rule with the column's default operator and match mode, as PrimeVue's `clearFilter` does. Pinned in Task 3.

---

### Task 1: Parity audit

**Files:**

- Create: `.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/audit-<group>.md` (one per group, untracked)
- Create: `.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/parity-gaps.md` (consolidated, untracked)
- Modify: this plan, appending one task per new gap after Task 6

**Interfaces:**

- Produces: `parity-gaps.md`, a table with one row per gap: `ID | file:line now | original (main file:line, or PrimeVue source file:line) | what differs | user-visible effect | owning task`.

Eight read-only audits run in parallel, one per group. Each auditor runs on `sonnet`, edits nothing, and writes its findings file.

| Group       | Files on this branch (compare each with `git show main:<same path>`)                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A app pages | `src/views/Dashboard.vue`, `src/components/dashboard/*.vue`, `src/views/pages/Crud.vue`, `src/views/pages/Landing.vue`, `src/components/landing/*.vue`, `src/views/pages/auth/*.vue`, `src/views/pages/NotFound.vue`, `src/views/pages/Empty.vue` |
| B layout    | `src/layout/*.vue`, `src/layout/composables/*.ts`, `src/components/FloatingConfigurator.vue`, `src/App.vue`                                                                                                                                       |
| C           | `src/views/uikit/ButtonDoc.vue`, `MessagesDoc.vue`, `MiscDoc.vue`, `FileDoc.vue`, `ChartDoc.vue`                                                                                                                                                  |
| D           | `src/views/uikit/FormLayout.vue`, `InputDoc.vue`                                                                                                                                                                                                  |
| E           | `src/views/uikit/ListDoc.vue`, `MediaDoc.vue`, `TimelineDoc.vue`, `TreeDoc.vue`, `PanelsDoc.vue`                                                                                                                                                  |
| F           | `src/views/uikit/MenuDoc.vue`, `OverlayDoc.vue`                                                                                                                                                                                                   |
| G           | `src/views/uikit/TableDoc.vue`, `src/components/data-table/*`, `src/components/Paginator.vue`, `src/components/DataView.vue`                                                                                                                      |
| H           | `src/views/utilities/Blocks.vue`, `src/components/BlockViewer.vue`, and `src/views/pages/Documentation.vue` (findings for Documentation go to Plan 5, which rewrites it, but are still listed)                                                    |

Each auditor follows every local component a page renders into `src/components/**` (not `src/components/ui`) and checks it against the PrimeVue component it replaces in the reference source.

- [ ] **Step 1: Dispatch the eight auditors with this prompt, filling in GROUP and FILES**

```
You are auditing a PrimeVue to shadcn-vue port for 1-for-1 parity. Repository:
/data/Projects/sakai-vue-ts/.claude/worktrees/shadcn-vue-migration (run everything from there).
Read-only: never edit, stage, commit, stash, checkout or create worktrees; do not dispatch subagents.

Group GROUP. Files: FILES.
For each file, the original is `git show main:<same path>`. PrimeVue 4.5.5 source is at
/home/evan/.claude/jobs/b0bbb9a0/tmp/primevue-ref/ (primevue/<component>/index.mjs, @primevue/core).
Follow every local component the page renders (src/components/**, excluding src/components/ui) and
compare its behaviour with the PrimeVue component it replaces, reading PrimeVue's source for defaults.

A gap is any difference a user could see or do: missing or extra controls, text, sections, options,
states, interactions, keyboard behaviour, defaults (match modes, page sizes, sort, selection), layout
order or position, sizes, colours in light or dark mode, and behaviour on empty, cleared or edge input.
Do not report a deliberate improvement in accessibility (an added aria-label) or a fixed upstream typo
as a gap; list those separately under "Not gaps". Do not judge whether a gap matters: report it.

Already known, do not re-report: TableDoc multi-rule AND/OR filters; paginator rows-per-page select and
report line shown by default; TableDoc Country filter's icon-only clear and apply buttons; TableDoc
grouping table's sort button on Representative; TableDoc Status filter's hidden match-mode select;
StarRating's comment about re-clicking.

Write your findings to
/data/Projects/sakai-vue-ts/.claude/worktrees/shadcn-vue-migration/.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/audit-GROUP.md
as a markdown table:
| file:line now | original (main file:line, or PrimeVue file:line) | what differs | user-visible effect | evidence (read or ran) |
then a "Not gaps" list, then a "Could not check" list (anything needing a browser, with what to look at).
Reply with only the count of gaps and the file path.
```

- [ ] **Step 2: Consolidate**

Read the eight files. Merge duplicates, give each gap an ID (`G1`, `G2`, ...), confirm every row by reading the cited lines yourself, and write `parity-gaps.md`. A row you cannot confirm stays in, marked `unconfirmed`, and goes to the next audit round or the user, never silently out.

- [ ] **Step 3: Extend this plan**

For each gap, or each group of gaps in one file, append a task after Task 6 in this plan's own task format: files, a failing test where the gap is behaviour, the code, verification and commit. Commit the plan change:

```bash
git add docs/superpowers/plans/2026-10-12-shadcn-migration-plan-4b-parity-gaps.md
git commit -m "docs: add the audited parity gaps to Plan 4b"
```

- [ ] **Step 4: Show the user the gap list**

Paste `parity-gaps.md` in full into the conversation, and keep executing.

---

### Task 2: Paginator defaults match PrimeVue

PrimeVue's DataTable and DataView default `paginatorTemplate` is `FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown` (`primevue/datatable/index.mjs:75-78`). The rows-per-page dropdown renders only when `rowsPerPageOptions` is set (default `null`, `:83-86`), and the page report renders only when the template names `CurrentPageReport`. On `main`, only `Crud.vue:156-161` configures both. TableDoc, the OverlayDoc popover table and the dashboard's Recent Sales show page links only. The PrimeVue paginator is centred, in template order.

**Files:**

- Modify: `src/components/Paginator.vue`
- Modify: `src/components/data-table/DataTable.vue` (prop defaults)
- Modify: `src/components/DataView.vue` (prop default)
- Test: `src/components/data-table/DataTable.test.ts`, `src/components/DataView.test.ts`

**Interfaces:**

- Produces: `Paginator` props `pageSizeOptions?: number[]` and `reportTemplate?: string`, both default `undefined`. Undefined or empty means not rendered.

- [ ] **Step 1: Write the failing tests**

In `src/components/data-table/DataTable.test.ts`, change `make` so the existing tests, which read the report to probe the visible range, still configure one. Then add two tests after `'paginates and reports the visible range'`:

```ts
function make(extra: Record<string, unknown> = {}, slots: Record<string, string> = {}, options: { attachTo?: Element } = {}) {
    return mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', paginator: true, pageSize: 2, reportTemplate: 'Showing {first} to {last} of {totalRecords} entries', ...extra }, slots, ...options });
}
```

```ts
it('shows page links only by default, as PrimeVue does', () => {
    const wrapper = mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', paginator: true, pageSize: 2 } });
    expect(wrapper.find('[data-testid=data-table-report]').exists()).toBe(false);
    expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
    expect(wrapper.find('[aria-label="Page 1"]').exists()).toBe(true);
});

it('adds the report and the rows-per-page select when configured, after the page links', () => {
    const wrapper = make({ pageSizeOptions: [2, 5] });
    const bar = wrapper.get('[data-slot=paginator]');
    const order = Array.from(bar.element.children).map((child) => child.getAttribute('aria-label') ?? child.getAttribute('data-testid') ?? child.querySelector('[aria-label]')?.getAttribute('aria-label'));
    expect(order.indexOf('Last page')).toBeLessThan(order.indexOf('data-table-report'));
    expect(order.indexOf('data-table-report')).toBeLessThan(order.indexOf('Rows per page'));
});
```

In `src/components/DataView.test.ts`, the three tests that read `[data-testid=data-table-report]` (lines 40, 50, 55) probed the page range through a report that PrimeVue's DataView does not show. Replace each report assertion with the list it describes:

```ts
expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Bamboo Watch', 'Black Watch']);
```

for line 40, and for lines 50 and 55:

```ts
expect(wrapper.findAll('[data-testid=list] li')).toHaveLength(3);
```

then add:

```ts
it('shows no page report and no rows-per-page select unless asked, as PrimeVue does', () => {
    const wrapper = mount(DataView<Item>, { props: { value: items, paginator: true, rows: 2 }, slots });
    expect(wrapper.find('[data-testid=data-table-report]').exists()).toBe(false);
    expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
});
```

- [ ] **Step 2: Run them and watch the new ones fail**

Run: `bun run test src/components/data-table src/components/DataView.test.ts`
Expected: the two new DataTable tests and the new DataView test fail (the report and select exist), the rest pass.

- [ ] **Step 3: Implement**

`src/components/Paginator.vue`, props and report:

```ts
const props = withDefaults(
    defineProps<{
        pageCount: number;
        total: number;
        // PrimeVue renders RowsPerPageDropdown only when options are given and CurrentPageReport only when the
        // template names it, so both are off unless a page asks for them (Crud does).
        pageSizeOptions?: number[];
        reportTemplate?: string;
    }>(),
    { pageSizeOptions: undefined, reportTemplate: undefined }
);
```

```ts
const report = computed(() => {
    if (!props.reportTemplate) return '';
    const first = props.total === 0 ? 0 : page.value * pageSize.value + 1;
    const last = Math.min(props.total, (page.value + 1) * pageSize.value);
    return props.reportTemplate.replace('{first}', String(first)).replace('{last}', String(last)).replace('{totalRecords}', String(props.total));
});
```

Template, centred and in PrimeVue's template order (links, then report, then rows per page, as Crud's `paginatorTemplate` orders them):

```vue
<template>
    <div class="flex flex-wrap items-center justify-center gap-1 pt-4" data-slot="paginator">
        <Button variant="ghost" size="icon-sm" aria-label="First page" :disabled="!canPrevious" @click="page = 0"><IconAngleDoubleLeft /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Previous page" :disabled="!canPrevious" @click="page = page - 1"><IconAngleLeft /></Button>
        <Button v-for="link in pageLinks" :key="link" :variant="link === page ? 'default' : 'ghost'" size="icon-sm" :aria-label="`Page ${link + 1}`" @click="page = link">{{ link + 1 }}</Button>
        <Button variant="ghost" size="icon-sm" aria-label="Next page" :disabled="!canNext" @click="page = page + 1"><IconAngleRight /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="Last page" :disabled="!canNext" @click="page = Math.max(0, props.pageCount - 1)"><IconAngleDoubleRight /></Button>
        <span v-if="props.reportTemplate" class="px-2 text-sm text-muted-foreground" data-testid="data-table-report">{{ report }}</span>
        <Select v-if="props.pageSizeOptions?.length" :model-value="String(pageSize)" @update:model-value="onPageSize">
            <SelectTrigger class="w-20" aria-label="Rows per page"><SelectValue /></SelectTrigger>
            <SelectContent>
                <SelectItem v-for="size in props.pageSizeOptions" :key="size" :value="String(size)">{{ size }}</SelectItem>
            </SelectContent>
        </Select>
    </div>
</template>
```

`src/components/data-table/DataTable.vue`, in the `withDefaults` object: `pageSizeOptions: undefined,` and `reportTemplate: undefined,` replacing the two current defaults.

`src/components/DataView.vue:17`: `rowsPerPageOptions: undefined` replacing `rowsPerPageOptions: () => [5, 10, 25]`.

`Crud.vue:198-199` already passes both props; leave it.

- [ ] **Step 4: Run the tests**

Run: `bun run test src/components`
Expected: PASS.

- [ ] **Step 5: Verify and commit**

Run: `bun run type-check`, `bun run lint`, `bunx prettier --check src/components/Paginator.vue src/components/data-table/DataTable.vue src/components/data-table/DataTable.test.ts src/components/DataView.vue src/components/DataView.test.ts`

```bash
git add src/components/Paginator.vue src/components/data-table/DataTable.vue src/components/data-table/DataTable.test.ts src/components/DataView.vue src/components/DataView.test.ts
git commit -m "fix: show only page links by default in the paginator, as PrimeVue does"
```

---

### Task 3: Multi-rule column filters

PrimeVue menu filters whose filter model carries an `operator` show an operator select ("Match All" / "Match Any"), one row per constraint, a "Remove Rule" button on each row when there is more than one, and an "Add Rule" button while there are fewer than `maxConstraints` (default 2) (`primevue/datatable/index.mjs:2598-2601, 2840-2870, 3014-3045, 3203-3290`; labels from `@primevue/core/config/index.mjs:36-39`). Add Rule is a small info text button with a plus icon, Remove Rule a small danger text button with a trash icon (`:328-337`). A new rule takes the column's initial match mode. A blank rule matches every row (`@primevue/core/api/index.mjs:73-76`); under AND the rules must all match, under OR any one (`primevue/datatable/index.mjs:4773`). Clear resets to one blank rule with the default operator and match mode (`:2719-2736`). The filter icon is active when the first rule has a value (`:2745-2750`).

**Files:**

- Modify: `src/components/data-table/filters.ts`
- Modify: `src/components/data-table/DataTableFilterMenu.vue`
- Modify: `src/components/data-table/index.ts` (export the new types)
- Test: `src/components/data-table/filters.test.ts`, `src/components/data-table/DataTable.test.ts`

**Interfaces:**

- Produces, from `@/components/data-table`:
    - `type FilterOperator = 'and' | 'or'`
    - `interface ConstraintFilterValue { operator: FilterOperator; constraints: MatchModeFilterValue[] }`
    - `type ColumnFilterValue = MatchModeFilterValue | ConstraintFilterValue`
    - `DataTableColumnFilter` gains `operator?: FilterOperator` (presence turns on multi-rule, as PrimeVue's `operator` does), `maxConstraints?: number` (default 2) and `defaultMatchMode?: MatchMode` (the initial and new-rule mode; default the first of `matchModes`)
    - `isEmpty(value: unknown): boolean` (PrimeVue's match-time blank: undefined, null, `''` or `[]`) and `isBlank(value: unknown): boolean` (also a whitespace-only string; it decides only the active icon)
- The filter slot scope gains `index: number` (the rule it renders); `value`, `setValue`, `matchMode` and `setMatchMode` are scoped to that rule.

- [ ] **Step 1: Write the failing filter tests**

Append to `src/components/data-table/filters.test.ts`, reusing its existing `row(cell)` helper (line 8):

```ts
describe('multi-rule filters', () => {
    it('requires every rule under and, and any rule under or', () => {
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'and',
                constraints: [
                    { matchMode: 'startsWith', value: 'amy' },
                    { matchMode: 'endsWith', value: 'x' }
                ]
            })
        ).toBe(false);
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'or',
                constraints: [
                    { matchMode: 'startsWith', value: 'zed' },
                    { matchMode: 'contains', value: 'els' }
                ]
            })
        ).toBe(true);
    });

    it('treats a blank rule as a match, as PrimeVue does, so a blank rule under or matches every row', () => {
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'or',
                constraints: [
                    { matchMode: 'startsWith', value: 'zed' },
                    { matchMode: 'contains', value: '' }
                ]
            })
        ).toBe(true);
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'and',
                constraints: [
                    { matchMode: 'startsWith', value: 'amy' },
                    { matchMode: 'contains', value: null }
                ]
            })
        ).toBe(true);
    });

    // PrimeVue's filter functions skip only undefined, null and '' (no trim); only its active-icon check trims.
    it('keeps a whitespace-only value as a real filter value, as PrimeVue does', () => {
        expect(matchModeFilter(row('Amy Elsner'), 'col', { matchMode: 'startsWith', value: '   ' })).toBe(false);
    });
});
```

- [ ] **Step 2: Write the failing menu tests**

Append inside `describe('DataTable', ...)` in `src/components/data-table/DataTable.test.ts`:

```ts
describe('multi-rule filter menus', () => {
    const ruleColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'and' } } })]);

    function mountRules() {
        return mount(DataTable<Product>, { props: { columns: ruleColumns, data: products, rowKey: 'id' }, attachTo: document.body });
    }

    function q<T extends Element>(selector: string): T[] {
        return Array.from(document.body.querySelectorAll<T>(selector));
    }

    async function type(input: HTMLInputElement, value: string): Promise<void> {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await nextTick();
    }

    it('adds a rule up to two, removes it again, and only offers Remove with more than one rule', async () => {
        const wrapper = mountRules();
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
        expect(q('[data-slot=data-table-filter-remove-rule]')).toHaveLength(0);
        q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
        await nextTick();
        expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(2);
        expect(q('[data-slot=data-table-filter-remove-rule]')).toHaveLength(2);
        expect(q('[data-slot=data-table-filter-add-rule]')).toHaveLength(0);
        q<HTMLButtonElement>('[data-slot=data-table-filter-remove-rule]')[1]!.click();
        await nextTick();
        expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
        wrapper.unmount();
    });

    it('applies two rules under Match Any and restores both when reopened', async () => {
        const wrapper = mountRules();
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        const operator = q<HTMLSelectElement>('[data-slot=data-table-filter-operator]')[0]!;
        expect(Array.from(operator.options).map((o) => o.text)).toEqual(['Match All', 'Match Any']);
        operator.value = 'or';
        operator.dispatchEvent(new Event('change'));
        q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
        await nextTick();
        const inputs = q<HTMLInputElement>('[data-slot=data-table-filter-value]');
        await type(inputs[0]!, 'ap');
        await type(inputs[1]!, 'ch');
        q<HTMLButtonElement>('[data-slot=data-table-filter-apply]')[0]!.click();
        await nextTick();
        expect(
            wrapper
                .findAll('tbody tr')
                .map((r) => r.text())
                .sort()
        ).toEqual(['apple', 'cherry']);
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        expect(q<HTMLSelectElement>('[data-slot=data-table-filter-operator]')[0]!.value).toBe('or');
        expect(q<HTMLInputElement>('[data-slot=data-table-filter-value]').map((i) => i.value)).toEqual(['ap', 'ch']);
        wrapper.unmount();
    });

    it('keeps every row under Match Any while the second rule is blank', async () => {
        const wrapper = mountRules();
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        const operator = q<HTMLSelectElement>('[data-slot=data-table-filter-operator]')[0]!;
        operator.value = 'or';
        operator.dispatchEvent(new Event('change'));
        q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
        await nextTick();
        await type(q<HTMLInputElement>('[data-slot=data-table-filter-value]')[0]!, 'ap');
        q<HTMLButtonElement>('[data-slot=data-table-filter-apply]')[0]!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(5);
        wrapper.unmount();
    });

    it('resets to one blank rule with the default operator on Clear', async () => {
        const wrapper = mountRules();
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        const operator = q<HTMLSelectElement>('[data-slot=data-table-filter-operator]')[0]!;
        operator.value = 'or';
        operator.dispatchEvent(new Event('change'));
        q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
        await nextTick();
        q<HTMLButtonElement>('[data-slot=data-table-filter-clear]')[0]!.click();
        await nextTick();
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
        expect(q<HTMLSelectElement>('[data-slot=data-table-filter-operator]')[0]!.value).toBe('and');
        wrapper.unmount();
    });

    it('starts a rule on the configured default match mode', async () => {
        const statusColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'or', defaultMatchMode: 'equals' } } })]);
        const wrapper = mount(DataTable<Product>, { props: { columns: statusColumns, data: products, rowKey: 'id' }, attachTo: document.body });
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
        await nextTick();
        expect(q<HTMLSelectElement>('[data-slot=data-table-filter-mode]').map((s) => s.value)).toEqual(['equals', 'equals']);
        wrapper.unmount();
    });
});
```

- [ ] **Step 3: Run them and watch them fail**

Run: `bun run test src/components/data-table`
Expected: the new tests fail (no operator select, no rule rows, `matchModeFilter` ignores `constraints`). The existing filter tests still pass.

- [ ] **Step 4: Implement `filters.ts`**

Add after `MatchModeFilterValue`:

```ts
export type FilterOperator = 'and' | 'or';

// PrimeVue's `{ operator, constraints }` filter model: several rules on one column joined by AND or OR.
export interface ConstraintFilterValue {
    operator: FilterOperator;
    constraints: MatchModeFilterValue[];
}

export type ColumnFilterValue = MatchModeFilterValue | ConstraintFilterValue;
```

Extend `DataTableColumnFilter`:

```ts
export interface DataTableColumnFilter {
    type: 'text' | 'numeric' | 'date' | 'custom';
    /** Match modes offered in the menu. Omit, or pass an empty list, for the type's default list. */
    matchModes?: MatchMode[];
    /** The mode a rule starts on; defaults to the first of `matchModes`. */
    defaultMatchMode?: MatchMode;
    /** Hide the match-mode select and keep the default mode. */
    showMatchModes?: boolean;
    /** Turns on multi-rule filtering with this initial operator, as PrimeVue's filter `operator` does. */
    operator?: FilterOperator;
    /** The most rules Add Rule allows; PrimeVue's default is 2. */
    maxConstraints?: number;
    placeholder?: string;
}
```

Export `isEmpty` (body unchanged), add `isBlank` beside it, and replace `matchModeFilter`:

```ts
// PrimeVue's filter functions return true for undefined, null, '' or an empty array, without trimming.
export function isEmpty(value: unknown): boolean {
    return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

// PrimeVue's isFilterBlank, which only decides whether the filter icon shows as active: it also trims.
export function isBlank(value: unknown): boolean {
    return isEmpty(value) || (typeof value === 'string' && value.trim() === '');
}

// A blank rule matches every row, because PrimeVue's filter functions accept an empty value.
function ruleMatches(cell: unknown, rule: MatchModeFilterValue): boolean {
    return isEmpty(rule.value) || predicates[rule.matchMode](cell, rule.value);
}
```

```ts
export function matchModeFilter<TFeatures extends TableFeatures, TData extends RowData>(row: Row<TFeatures, TData>, columnId: string, filterValue: ColumnFilterValue | undefined): boolean {
    if (!filterValue) return true;
    const cell = row.getValue(columnId);
    if ('constraints' in filterValue) {
        if (filterValue.constraints.length === 0) return true;
        return filterValue.operator === 'or' ? filterValue.constraints.some((rule) => ruleMatches(cell, rule)) : filterValue.constraints.every((rule) => ruleMatches(cell, rule));
    }
    return ruleMatches(cell, filterValue);
}
```

In `src/components/data-table/index.ts`, add `ColumnFilterValue`, `ConstraintFilterValue`, `FilterOperator` to the type exports from `./filters`, and `isEmpty` and `isBlank` to the value exports.

- [ ] **Step 5: Implement `DataTableFilterMenu.vue`**

Replace the script and template with:

```vue
<script setup lang="ts" generic="TData extends Record<string, unknown>">
    import type { Column } from '@tanstack/vue-table';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { IconFilter, IconPlus, IconTrash } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import type { DataTableFeatures } from './features';
    import { DEFAULT_MATCH_MODES, MATCH_MODE_LABELS, isBlank, isEmpty, type ColumnFilterValue, type DataTableColumnFilter, type FilterOperator, type MatchMode, type MatchModeFilterValue } from './filters';

    const props = defineProps<{
        column: Column<DataTableFeatures, TData>;
        filter: DataTableColumnFilter;
        label: string;
    }>();

    // An empty list would leave no draft mode at all, and Apply would then look up an undefined predicate.
    const modes = computed<MatchMode[]>(() => (props.filter.matchModes?.length ? props.filter.matchModes : DEFAULT_MATCH_MODES[props.filter.type]));
    const defaultMode = computed<MatchMode>(() => (props.filter.defaultMatchMode && modes.value.includes(props.filter.defaultMatchMode) ? props.filter.defaultMatchMode : modes.value[0]!));
    const showModes = computed(() => props.filter.showMatchModes !== false && modes.value.length > 1);
    const multiRule = computed(() => props.filter.operator !== undefined);
    const maxConstraints = computed(() => props.filter.maxConstraints ?? 2);

    // The draft lives here until Apply, matching PrimeVue's menu display where typing does not filter.
    const open = ref(false);
    const draftOperator = ref<FilterOperator>(props.filter.operator ?? 'and');
    const draftRules = ref<MatchModeFilterValue[]>([blankRule()]);

    function blankRule(): MatchModeFilterValue {
        return { matchMode: defaultMode.value, value: undefined };
    }

    function applied(): ColumnFilterValue | undefined {
        return props.column.getFilterValue() as ColumnFilterValue | undefined;
    }

    watch(open, (isOpen) => {
        if (!isOpen) return;
        const current = applied();
        if (current && 'constraints' in current) {
            draftOperator.value = current.operator;
            draftRules.value = current.constraints.map((rule) => ({ ...rule }));
        } else {
            draftOperator.value = props.filter.operator ?? 'and';
            draftRules.value = [current ? { ...current } : blankRule()];
        }
    });

    function setValue(index: number, value: unknown): void {
        draftRules.value[index]!.value = value;
    }

    function setMatchMode(index: number, mode: MatchMode): void {
        draftRules.value[index]!.matchMode = mode;
    }

    function addRule(): void {
        if (draftRules.value.length < maxConstraints.value) draftRules.value.push(blankRule());
    }

    function removeRule(index: number): void {
        if (draftRules.value.length > 1) draftRules.value.splice(index, 1);
    }

    function apply(): void {
        const rules = draftRules.value.map((rule) => ({ ...rule }));
        // Every rule blank filters nothing under either operator, so the column carries no filter at all.
        if (rules.every((rule) => isEmpty(rule.value))) props.column.setFilterValue(undefined);
        else props.column.setFilterValue(multiRule.value ? { operator: draftOperator.value, constraints: rules } : rules[0]);
        open.value = false;
    }

    // PrimeVue's clearFilter: one blank rule on the default operator and match mode.
    function clear(): void {
        draftOperator.value = props.filter.operator ?? 'and';
        draftRules.value = [blankRule()];
        props.column.setFilterValue(undefined);
        open.value = false;
    }

    function onInput(index: number, event: Event): void {
        const raw = (event.target as HTMLInputElement).value;
        setValue(index, props.filter.type === 'numeric' ? (raw === '' ? '' : Number(raw)) : raw);
    }

    // PrimeVue lights the filter icon from the first rule alone.
    const active = computed(() => {
        const current = applied();
        if (!current) return false;
        return 'constraints' in current ? !isBlank(current.constraints[0]?.value) : !isBlank(current.value);
    });
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <Button variant="ghost" size="icon-xs" :class="cn(active && 'text-primary')" :aria-label="`Filter ${props.label}`" :data-active="active || undefined">
                <IconFilter class="size-3.5" />
            </Button>
        </PopoverTrigger>
        <PopoverContent align="start" class="flex w-64 flex-col gap-3" data-slot="data-table-filter-menu">
            <select v-if="multiRule" v-model="draftOperator" aria-label="Match operator" class="h-8 rounded-lg border border-input bg-background px-2 text-sm" data-slot="data-table-filter-operator">
                <option value="and">Match All</option>
                <option value="or">Match Any</option>
            </select>
            <div v-for="(rule, index) in draftRules" :key="index" :class="cn('flex flex-col gap-2', multiRule && 'border-b border-border pb-3')" data-slot="data-table-filter-rule">
                <select
                    v-if="showModes"
                    :value="rule.matchMode"
                    :aria-label="`Match mode for rule ${index + 1}`"
                    class="h-8 rounded-lg border border-input bg-background px-2 text-sm"
                    data-slot="data-table-filter-mode"
                    @change="setMatchMode(index, ($event.target as HTMLSelectElement).value as MatchMode)"
                >
                    <option v-for="mode in modes" :key="mode" :value="mode">{{ MATCH_MODE_LABELS[mode] }}</option>
                </select>
                <slot :index="index" :value="rule.value" :set-value="(value: unknown) => setValue(index, value)" :match-mode="rule.matchMode" :set-match-mode="(mode: MatchMode) => setMatchMode(index, mode)" :apply="apply" :clear="clear">
                    <Input
                        v-if="props.filter.type === 'text' || props.filter.type === 'numeric'"
                        :type="props.filter.type === 'numeric' ? 'number' : 'text'"
                        :model-value="(rule.value as string | number | undefined) ?? ''"
                        :placeholder="props.filter.placeholder ?? `Search by ${props.label.toLowerCase()}`"
                        data-slot="data-table-filter-value"
                        @input="onInput(index, $event)"
                    />
                </slot>
                <Button v-if="draftRules.length > 1" variant="ghost" size="sm" class="self-start text-destructive" type="button" data-slot="data-table-filter-remove-rule" @click="removeRule(index)"><IconTrash />Remove Rule</Button>
            </div>
            <Button v-if="multiRule && draftRules.length < maxConstraints" variant="ghost" size="sm" class="self-start text-sky-500" type="button" data-slot="data-table-filter-add-rule" @click="addRule"><IconPlus />Add Rule</Button>
            <div class="flex justify-between gap-2">
                <slot name="clear" :clear="clear">
                    <Button variant="outline" size="sm" type="button" data-slot="data-table-filter-clear" @click="clear">Clear</Button>
                </slot>
                <slot name="apply" :apply="apply">
                    <Button size="sm" type="button" data-slot="data-table-filter-apply" @click="apply">Apply</Button>
                </slot>
            </div>
        </PopoverContent>
    </Popover>
</template>
```

The existing `'changes the match mode from the menu select'` test sets `select.value` and dispatches `change`; the per-rule `@change` handler still serves it.

- [ ] **Step 6: Run the tests**

Run: `bun run test src/components/data-table`
Expected: PASS, including the existing filter tests.

- [ ] **Step 7: Verify and commit**

Run: `bun run type-check`, `bun run lint`, `bunx prettier --check src/components/data-table/filters.ts src/components/data-table/DataTableFilterMenu.vue src/components/data-table/index.ts src/components/data-table/filters.test.ts src/components/data-table/DataTable.test.ts`

```bash
git add src/components/data-table/filters.ts src/components/data-table/DataTableFilterMenu.vue src/components/data-table/index.ts src/components/data-table/filters.test.ts src/components/data-table/DataTable.test.ts
git commit -m "feat: add PrimeVue's multi-rule column filters to the DataTable menu"
```

---

### Task 4: Custom filter buttons, TableDoc's rule columns and its sort controls

On `main`, TableDoc's filter table gives five columns an operator (`TableDoc.vue:99-104`): `name`, `country.name`, `date` and `balance` on AND, `status` on OR, each starting on its listed match mode. Status is a text-typed column (no `dataType`), so its menu shows the text match modes with Equals selected (`:104`, `:235`). The Country column replaces Clear and Apply with icon-only buttons (`:194-199`): secondary with a times icon, success with a check icon. The grouping table sorts on `representative.name` through `sortField` without marking that column `sortable` (`:355-361`), so it has no sort control.

**Files:**

- Modify: `src/components/data-table/DataTable.vue` (slot passthrough, `sortable` meta)
- Modify: `src/components/data-table/filters.ts` (`DataTableColumnMeta.sortable`)
- Modify: `src/views/uikit/TableDoc.vue`
- Test: `src/components/data-table/DataTable.test.ts`

**Interfaces:**

- Consumes: Task 3's menu slots `clear` (scope `{ clear }`) and `apply` (scope `{ apply }`), and its `operator` and `defaultMatchMode` filter fields.
- Produces: `DataTable` slots `filter-clear-<columnId>` and `filter-apply-<columnId>`; `DataTableColumnMeta.sortable?: boolean`, where `false` hides the header's sort control while `initialSorting` still orders by the column.

- [ ] **Step 1: Write the failing tests**

Append inside `describe('DataTable', ...)`:

```ts
it('replaces a column menu Clear and Apply through filter-clear and filter-apply slots', async () => {
    const wrapper = mount(DataTable<Product>, {
        props: { columns, data: products, rowKey: 'id' },
        slots: {
            'filter-clear-name': `<template #filter-clear-name="{ clear }"><button data-testid="my-clear" @click="clear()">x</button></template>`,
            'filter-apply-name': `<template #filter-apply-name="{ apply }"><button data-testid="my-apply" @click="apply()">ok</button></template>`
        },
        attachTo: document.body
    });
    await wrapper.get('[aria-label="Filter Name"]').trigger('click');
    expect(document.body.querySelector('[data-slot=data-table-filter-apply]')).toBeNull();
    const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
    input.value = 'ch';
    input.dispatchEvent(new Event('input'));
    await nextTick();
    document.body.querySelector<HTMLButtonElement>('[data-testid=my-apply]')!.click();
    await nextTick();
    expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['cherry']);
    wrapper.unmount();
});

it('sorts by an initialSorting column whose meta hides the sort control', () => {
    const hidden = helper.columns([helper.accessor('name', { header: 'Name', meta: { sortable: false } }), helper.accessor('price', { header: 'Price', enableSorting: false })]);
    const wrapper = mount(DataTable<Product>, { props: { columns: hidden, data: products, rowKey: 'id', initialSorting: [{ id: 'name', desc: false }] } });
    expect(wrapper.find('[data-slot=data-table-sort]').exists()).toBe(false);
    expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['apple', 'banana', 'cherry', 'date', 'elder']);
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `bun run test src/components/data-table`
Expected: both new tests fail (the default Apply renders; the Name sort button renders).

- [ ] **Step 3: Implement**

`src/components/data-table/filters.ts`, in `DataTableColumnMeta`:

```ts
    /** `false` hides the header's sort control; the column still orders rows through initialSorting, as a
     *  PrimeVue sortField on a column without `sortable` does. */
    sortable?: boolean;
```

`src/components/data-table/DataTable.vue`, the sort button condition:

```vue
<Button
    v-if="header.column.getCanSort() && (header.column.columnDef.meta as DataTableColumnMeta | undefined)?.sortable !== false"
    variant="ghost"
    size="sm"
    class="-ml-2"
    data-slot="data-table-sort"
    @click="header.column.toggleSorting(header.column.getIsSorted() === 'asc')"
>
```

and inside `<DataTableFilterMenu ...>`, after the existing `#default` passthrough:

```vue
<template v-if="slots[`filter-clear-${header.column.id}`]" #clear="scope">
    <slot :name="`filter-clear-${header.column.id}`" v-bind="scope" />
</template>
<template v-if="slots[`filter-apply-${header.column.id}`]" #apply="scope">
    <slot :name="`filter-apply-${header.column.id}`" v-bind="scope" />
</template>
```

`src/views/uikit/TableDoc.vue`:

- imports: add `IconCheck` and `IconTimes` to the `@/components/icons` import.
- `name` filter: `{ type: 'text', operator: 'and', placeholder: 'Search by name' }`
- `country` filter: `{ type: 'text', operator: 'and', placeholder: 'Search by country' }`
- `date` filter: `{ type: 'date', operator: 'and' }`
- `balance` filter: `{ type: 'numeric', operator: 'and' }`
- `status` filter: `{ type: 'text', operator: 'or', defaultMatchMode: 'equals' }`
- grouping table `representative` column: `{ id: 'representative', header: 'Representative', meta: { sortable: false } }`, and replace its comment with: `// Not user-sortable, as on the original; meta.sortable false keeps it sortable for initialSorting, which orders the groups.`
- after the `#filter-verified` template in the filter table:

```vue
<template #filter-clear-country="{ clear }">
    <Button variant="secondary" size="icon" type="button" aria-label="Clear" @click="clear()"><IconTimes /></Button>
</template>
<template #filter-apply-country="{ apply }">
    <Button variant="success" size="icon" type="button" aria-label="Apply" @click="apply()"><IconCheck /></Button>
</template>
```

The existing `#filter-date`, `#filter-balance` and `#filter-status` slots already read `value` and call `setValue`, which Task 3 scopes per rule, so they render once per rule unchanged.

- [ ] **Step 4: Run the tests**

Run: `bun run test src/components/data-table`
Expected: PASS.

- [ ] **Step 5: Verify and commit**

Run: `bun run type-check`, `bun run lint`, `bun run build` (then `git checkout -- components.d.ts` only if a stray one appears; the plugin is gone so none should), `bunx prettier --check src/components/data-table/DataTable.vue src/components/data-table/filters.ts src/components/data-table/DataTable.test.ts src/views/uikit/TableDoc.vue`

```bash
git add src/components/data-table/DataTable.vue src/components/data-table/filters.ts src/components/data-table/DataTable.test.ts src/views/uikit/TableDoc.vue
git commit -m "feat: restore TableDoc's rule filters, the Country icon buttons and the unsortable group column"
```

---

### Task 5: Correct the StarRating comment

`src/components/StarRating.vue:32` says PrimeVue keeps the value when the current star is clicked again. PrimeVue's `onOptionSelect` clears it (`primevue/rating/index.mjs:84-91`), as the port does, so the comment is false and the behaviour already matches.

**Files:**

- Modify: `src/components/StarRating.vue:32`

- [ ] **Step 1: Replace the comment**

```ts
// Clicking the current value again clears the rating, as PrimeVue's onOptionSelect does.
```

- [ ] **Step 2: Verify and commit**

Run: `bun run test src/components/StarRating.test.ts`, `bunx prettier --check src/components/StarRating.vue`

```bash
git add src/components/StarRating.vue
git commit -m "docs: correct the StarRating comment; PrimeVue also clears on a repeat click"
```

---

### Task 6: Phase gate

Runs last: after Tasks 2 to 5 and after every task Task 1 appended (numbered 7 onward).

- [ ] **Step 1: Re-audit the fixed gaps**

For every row in `parity-gaps.md` and the five known gaps, confirm the fix by reading the code against the cited original, and record `closed` with the commit, or reopen it as a task.

- [ ] **Step 2: Full verification**

Run and paste: `bun run type-check`, `bun run lint` (0 errors), `bun run test`, `bun run build`.

- [ ] **Step 3: Review gate**

Run `claude-review-suite:code-review` and `claude-review-suite:security-review` over this plan's commit range and report both before the push.

- [ ] **Step 4: Browser checklist**

No browser is available in this session. List every item the audits marked "Could not check" for the user's browser pass.

---

## Tasks appended from the audit

The parity audit (Task 1) found 141 confirmed behaviour gaps owned by this plan. The tasks below group them by
component. Each task's requirements are its gap rows in
`.superpowers/sdd/2026-10-12-shadcn-migration-plan-4b-parity-gaps/parity-gaps-final.md` (ID, current location,
original or PrimeVue source line, what differs, the required end state, and the verifier's corrections, which take
precedence over the auditor's wording). The rows carry exact source references, so the plan does not repeat them;
the implementer reads the rows, the cited original (`git show main:<path>`) and the cited PrimeVue source before
writing anything.

Common to every appended task:

- Tests first for every gap with logic (state, keyboard, selection, filtering, paging, parsing): a failing test that
  states the original behaviour, then the fix. Pure markup or content gaps (an icon, a label, a column width) need
  no test; the report says which gaps those were.
- Tests select by `data-slot`, ARIA attributes or role. Keyboard behaviour is tested by dispatching the key on the
  focused element and asserting focus or state, not by calling handlers directly.
- Colour, size, padding, radius, shadow and animation are Plan 4c's, not these tasks', even where a row mentions
  them; a task fixes the behaviour part of a mixed row and names the look part in its report.
- A vendored file under `src/components/ui` changes only when the behaviour cannot be reached through props or a
  local wrapper, with a comment saying why.
- Rows waiting on the user's decision (B9, B57, B90, B123, B133, B134) are not done until decided; a task that holds
  one of them leaves it untouched and says so.
- Verify each task with `bun run type-check`, `bun run lint`, the covering tests and then the full `bun run test`,
  `bun run build`, and `bunx prettier --check` on the touched files. One commit per task, or one per component when
  a task spans several.

| Task | Gaps | Area |
| --- | --- | --- |
| 7 | B1-B8, B10-B14 | DataTable: empty state, select-all across pages, header-cell sort, row hover, loading, page reset, accent folding, grouping spans and sticky header, expander column, keyboard rows, popover selection |
| 8 | B15-B19, B21-B23 | DataTable filter menus (after Tasks 3 and 4): funnel placement, Select for match modes, Activity initial filter, Verified layout, Status clear, draft kept, filled funnel, close on scroll and resize (also Popover and ConfirmPopover) |
| 9 | B24-B27 | DataView: empty text and slot, sorting, page keeping, the missing options |
| 10 | B28-B32 | TieredMenu, Menu and PanelMenu: click-to-open, single path, close on leaf and outside click, roving keyboard, PanelMenu single-open |
| 11 | B33-B42 | Menubar and MegaMenu (responsive, keyboard, click-first), Breadcrumb links, ContextMenu target, non-modal dropdowns, Options chevron, popup alignment, SplitButton keyboard and props |
| 12 | B43-B55 | Dialogs (mask click, drag, initial focus), ConfirmPopover semantics and focus, price format in the popover table, tooltips (position, delay, hover only), Crud confirm dialogs and dialog buttons |
| 13 | B56, B58, B59 | Crud and Recent Sales column widths, number fields in the product dialog, new-product defaults |
| 14 | B60-B68 | Textareas, Select placement, AutoComplete (debounce, minimum length, keys, chips, list), MultiSelect select-all, filter placeholders |
| 15 | B69-B73 | DatePicker: typed input, month and year views, weekday labels, inert other-month days, re-click keeps the value |
| 16 | B74-B80, B84 | Number fields, slider sync, StarRating keys, in-page ColorPicker panel, Knob keys, SelectButton tab stops, the formatted price field |
| 17 | B81-B83, B124-B129 | TreeSelect expansion and keys, tree icons, Tree and TreeTable checkbox mode, TreeTable cell layout and partial state, Tree keyboard |
| 18 | B85, B86 | Quill toolbar and the preview |
| 19 | B87-B89, B91-B94 | Messages (icons, dynamic messages), toasts (stacking), progress label, avatars, chip remove, brand marks |
| 20 | B95-B102 | FileUpload |
| 21 | B103-B113 | PickList and OrderList |
| 22 | B114-B121 | Carousel, Image, Galleria |
| 23 | B122, B130-B132 | Horizontal Timeline labels, Tabs keyboard, Splitter ratio and keyboard |

Tasks 7 to 23 run after Task 5 and before Task 6, in table order. Each is dispatched with its brief (this section
plus its rows) and reviewed against the same rows.
