import type { ColumnFiltersState } from '@tanstack/vue-table';
import { ref, watch, type WatchSource } from 'vue';
import { DEFAULT_MATCH_MODES, type ColumnFilterValue, type DataTableColumnFilter, type FilterOperator, type MatchMode, type MatchModeFilterValue } from './filters';

/** What one column's menu is editing: PrimeVue's `{ operator, constraints }` before Apply. */
export interface FilterDraft {
    operator: FilterOperator;
    rules: MatchModeFilterValue[];
}

export interface InitialColumnFilter {
    id: string;
    value: ColumnFilterValue;
}

// An empty list would leave no draft mode at all, and Apply would then look up an undefined predicate.
export function matchModesOf(filter: DataTableColumnFilter): MatchMode[] {
    return filter.matchModes?.length ? filter.matchModes : DEFAULT_MATCH_MODES[filter.type];
}

function defaultMatchModeOf(filter: DataTableColumnFilter): MatchMode {
    const modes = matchModesOf(filter);
    return filter.defaultMatchMode && modes.includes(filter.defaultMatchMode) ? filter.defaultMatchMode : modes[0]!;
}

function blankRule(filter: DataTableColumnFilter): MatchModeFilterValue {
    return { matchMode: defaultMatchModeOf(filter), value: undefined };
}

// PrimeVue's clearFilter: one blank rule on the default operator and match mode.
function blankDraft(filter: DataTableColumnFilter): FilterDraft {
    return { operator: filter.operator ?? 'and', rules: [blankRule(filter)] };
}

// PrimeVue's cloneFilters: each rule is copied, its value is shared.
export function cloneFilterValue(value: ColumnFilterValue): ColumnFilterValue {
    return 'constraints' in value ? { operator: value.operator, constraints: value.constraints.map((rule) => ({ ...rule })) } : { ...value };
}

function draftFrom(filter: DataTableColumnFilter, applied: ColumnFilterValue | undefined): FilterDraft {
    if (!applied) return blankDraft(filter);
    const copy = cloneFilterValue(applied);
    return 'constraints' in copy ? { operator: copy.operator, rules: copy.constraints } : { operator: filter.operator ?? 'and', rules: [copy] };
}

// Blank rules stay in the applied model, as in PrimeVue's: they match every row (see matchModeFilter) and keep the
// chosen operator and rule count for the next time the drafts are copied from it.
function valueOf(filter: DataTableColumnFilter, draft: FilterDraft): ColumnFilterValue {
    const rules = draft.rules.map((rule) => ({ ...rule }));
    return filter.operator !== undefined ? { operator: draft.operator, constraints: rules } : rules[0]!;
}

export interface FilterDrafts {
    get(id: string): FilterDraft;
    setOperator(id: string, operator: FilterOperator): void;
    setValue(id: string, index: number, value: unknown): void;
    setMatchMode(id: string, index: number, mode: MatchMode): void;
    addRule(id: string): void;
    removeRule(id: string, index: number): void;
    /** PrimeVue's filter-apply: every column's draft becomes its applied filter, not only the one whose Apply was pressed. */
    apply(): void;
    /** PrimeVue's clearFilter: blanks one column's draft, then applies every draft. */
    clear(id: string): void;
}

interface FilterDraftOptions {
    /** The column ids that have a filter menu, with their config. */
    filters: () => Record<string, DataTableColumnFilter>;
    applied: () => ColumnFiltersState;
    commit: (next: ColumnFiltersState) => void;
    /** PrimeVue re-copies its drafts whenever its filters prop changes: the applied filters and the global search. */
    resetOn: WatchSource[];
}

// The drafts of every filter menu in one table, standing in for PrimeVue's d_filters.
export function useFilterDrafts(options: FilterDraftOptions): FilterDrafts {
    // Only edited columns are held here; any other column reads straight from its applied filter.
    const edited = ref<Record<string, FilterDraft>>({});
    watch(options.resetOn, () => {
        edited.value = {};
    });

    function appliedValue(id: string): ColumnFilterValue | undefined {
        return options.applied().find((entry) => entry.id === id)?.value as ColumnFilterValue | undefined;
    }

    function filterOf(id: string): DataTableColumnFilter {
        const filter = options.filters()[id];
        if (!filter) throw new Error(`DataTable column "${id}" has no filter`);
        return filter;
    }

    function get(id: string): FilterDraft {
        return edited.value[id] ?? draftFrom(filterOf(id), appliedValue(id));
    }

    function edit(id: string): FilterDraft {
        edited.value[id] ??= draftFrom(filterOf(id), appliedValue(id));
        return edited.value[id];
    }

    function apply(): void {
        const filters = options.filters();
        const ids = Object.keys(filters);
        const others = options.applied().filter((entry) => !ids.includes(entry.id));
        options.commit([...others, ...ids.map((id) => ({ id, value: valueOf(filters[id]!, get(id)) }))]);
    }

    return {
        get,
        setOperator: (id, operator) => {
            edit(id).operator = operator;
        },
        setValue: (id, index, value) => {
            edit(id).rules[index]!.value = value;
        },
        setMatchMode: (id, index, mode) => {
            edit(id).rules[index]!.matchMode = mode;
        },
        addRule: (id) => {
            const filter = filterOf(id);
            const draft = edit(id);
            if (draft.rules.length < (filter.maxConstraints ?? 2)) draft.rules.push(blankRule(filter));
        },
        removeRule: (id, index) => {
            const draft = edit(id);
            if (draft.rules.length > 1) draft.rules.splice(index, 1);
        },
        apply,
        clear: (id) => {
            edited.value[id] = blankDraft(filterOf(id));
            apply();
        }
    };
}
