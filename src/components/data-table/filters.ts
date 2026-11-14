import type { FilterFn, Row, RowData, TableFeatures } from '@tanstack/vue-table';
import { deepEquals } from '@/utils/optionAccess';
import { removeAccents } from '@/utils/removeAccents';
import type { DataTableFeatures } from './features';

export type MatchMode = 'startsWith' | 'contains' | 'notContains' | 'endsWith' | 'equals' | 'notEquals' | 'in' | 'lt' | 'lte' | 'gt' | 'gte' | 'between' | 'dateIs' | 'dateIsNot' | 'dateBefore' | 'dateAfter';

export interface MatchModeFilterValue {
    matchMode: MatchMode;
    value: unknown;
}

export type FilterOperator = 'and' | 'or';

// PrimeVue's `{ operator, constraints }` filter model: several rules on one column joined by AND or OR.
export interface ConstraintFilterValue {
    operator: FilterOperator;
    constraints: MatchModeFilterValue[];
}

export type ColumnFilterValue = MatchModeFilterValue | ConstraintFilterValue;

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

export interface DataTableColumnMeta {
    filter?: DataTableColumnFilter;
    frozen?: 'left' | 'right';
    /** Extra classes on every body cell of the column. */
    class?: string;
    headerClass?: string;
    /** `false` hides the header's sort control; the column still orders rows through initialSorting, as a
     *  PrimeVue sortField on a column without `sortable` does. */
    sortable?: boolean;
    /** PrimeVue's exportable: `false` leaves the column out of exportCSV. */
    exportable?: boolean;
    /** PrimeVue's exportHeader: the column's name in exportCSV, in place of its header. */
    exportHeader?: string;
    /** PrimeVue's exportFooter: the column's cell in the footer row exportCSV writes after the body. */
    exportFooter?: string;
}

export const DEFAULT_MATCH_MODES: Record<DataTableColumnFilter['type'], MatchMode[]> = {
    text: ['startsWith', 'contains', 'notContains', 'endsWith', 'equals', 'notEquals'],
    numeric: ['equals', 'notEquals', 'lt', 'lte', 'gt', 'gte'],
    date: ['dateIs', 'dateIsNot', 'dateBefore', 'dateAfter'],
    custom: ['equals']
};

export const MATCH_MODE_LABELS: Record<MatchMode, string> = {
    startsWith: 'Starts with',
    contains: 'Contains',
    notContains: 'Not contains',
    endsWith: 'Ends with',
    equals: 'Equals',
    notEquals: 'Not equals',
    in: 'In',
    lt: 'Less than',
    lte: 'Less than or equal to',
    gt: 'Greater than',
    gte: 'Greater than or equal to',
    between: 'Between',
    dateIs: 'Date is',
    dateIsNot: 'Date is not',
    dateBefore: 'Date is before',
    dateAfter: 'Date is after'
};

type Predicate = (cell: unknown, value: unknown) => boolean;

// FilterService folds accents and lowercases both sides of every text match.
function fold(value: unknown): string {
    return removeAccents(String(value)).toLocaleLowerCase();
}

function num(value: unknown): number {
    return typeof value === 'number' ? value : Number(value);
}

function day(value: unknown): number | null {
    const date = value instanceof Date ? value : typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return null;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function isDate(value: unknown): value is Date {
    return value instanceof Date;
}

// FilterService's text functions pass every row for an empty filter and fail a null cell.
function text(match: (cell: string, value: string) => boolean): Predicate {
    return (cell, value) => {
        if (value === undefined || value === null || value === '') return true;
        if (cell === undefined || cell === null) return false;
        return match(fold(cell), fold(value));
    };
}

function equals(cell: unknown, value: unknown): boolean {
    if (value === undefined || value === null || value === '') return true;
    if (cell === undefined || cell === null) return false;
    return isDate(cell) && isDate(value) ? cell.getTime() === value.getTime() : fold(cell) === fold(value);
}

// The inverse guards are FilterService's own: an empty filter passes no row, which is why typing then deleting
// text under Not equals empties the table on the original pages.
function notEquals(cell: unknown, value: unknown): boolean {
    if (value === undefined || value === null || value === '') return false;
    if (cell === undefined || cell === null) return true;
    return isDate(cell) && isDate(value) ? cell.getTime() !== value.getTime() : fold(cell) !== fold(value);
}

// FilterService's lt, lte, gt and gte: a null cell fails, as it does in the text modes.
function compare(test: (a: number, b: number) => boolean): Predicate {
    return (cell, value) => {
        if (value === undefined || value === null) return true;
        if (cell === undefined || cell === null) return false;
        return test(num(cell), num(value));
    };
}

// The remaining modes keep their earlier blank-value pass, which FilterService also gives them.
function unlessEmpty(predicate: Predicate): Predicate {
    return (cell, value) => isEmpty(value) || predicate(cell, value);
}

const predicates: Record<MatchMode, Predicate> = {
    startsWith: text((cell, value) => cell.startsWith(value)),
    contains: text((cell, value) => cell.includes(value)),
    notContains: text((cell, value) => !cell.includes(value)),
    endsWith: text((cell, value) => cell.endsWith(value)),
    equals,
    notEquals,
    in: unlessEmpty((cell, value) => Array.isArray(value) && value.some((option) => deepEquals(option, cell))),
    lt: compare((a, b) => a < b),
    lte: compare((a, b) => a <= b),
    gt: compare((a, b) => a > b),
    gte: compare((a, b) => a >= b),
    // FilterService.between: a missing bound passes every row, a null cell fails, Dates compare by time and
    // anything else with JS <= (the casts only name the operands; the comparison is JS's own).
    between: (cell, value) => {
        const range = value as { 0?: unknown; 1?: unknown } | null | undefined;
        if (range == null || range[0] == null || range[1] == null) return true;
        if (cell === undefined || cell === null) return false;
        if (isDate(cell)) return num(range[0]) <= cell.getTime() && cell.getTime() <= num(range[1]);
        return (range[0] as number) <= (cell as number) && (cell as number) <= (range[1] as number);
    },
    dateIs: unlessEmpty((cell, value) => day(cell) !== null && day(cell) === day(value)),
    dateIsNot: unlessEmpty((cell, value) => day(cell) !== null && day(cell) !== day(value)),
    dateBefore: unlessEmpty((cell, value) => {
        const a = day(cell);
        const b = day(value);
        return a !== null && b !== null && a < b;
    }),
    dateAfter: unlessEmpty((cell, value) => {
        const a = day(cell);
        const b = day(value);
        return a !== null && b !== null && a > b;
    })
};

// PrimeVue's filter functions return true for undefined, null, '' or an empty array, without trimming.
export function isEmpty(value: unknown): boolean {
    return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

// PrimeVue's isFilterBlank, which only decides whether the filter icon shows as active: it also trims.
export function isBlank(value: unknown): boolean {
    return isEmpty(value) || (typeof value === 'string' && value.trim() === '');
}

// PrimeVue's getActiveFilters drops a rule whose value is null before matching; the port's drafts hold undefined
// for that untouched state. Any other value, '' included, goes to the match mode's own function.
export function hasRuleValue(rule: MatchModeFilterValue): boolean {
    return rule.value !== undefined && rule.value !== null;
}

function ruleMatches(cell: unknown, rule: MatchModeFilterValue): boolean {
    return predicates[rule.matchMode](cell, rule.value);
}

export const matchModeFns: Record<MatchMode, FilterFn<DataTableFeatures, RowData>> = Object.fromEntries(
    (Object.keys(predicates) as MatchMode[]).map((mode) => [mode, (row: Row<DataTableFeatures, RowData>, columnId: string, value: unknown) => predicates[mode](row.getValue(columnId), value)])
) as Record<MatchMode, FilterFn<DataTableFeatures, RowData>>;

// One TanStack filter function per column; the match mode travels inside the filter value so the
// menu can change it at runtime without swapping the column definition.
// Generic over the feature set rather than typed `FilterFn<DataTableFeatures, RowData>`: features.ts
// registers this function, so naming DataTableFeatures here would put it inside its own type's
// initializer (TS2502). The generic still unifies with the `filterFns` slot's `FilterFn<any, any>`.
export function matchModeFilter<TFeatures extends TableFeatures, TData extends RowData>(row: Row<TFeatures, TData>, columnId: string, filterValue: ColumnFilterValue | undefined): boolean {
    if (!filterValue) return true;
    const cell = row.getValue(columnId);
    if ('constraints' in filterValue) {
        const rules = filterValue.constraints.filter(hasRuleValue);
        if (rules.length === 0) return true;
        return filterValue.operator === 'or' ? rules.some((rule) => ruleMatches(cell, rule)) : rules.every((rule) => ruleMatches(cell, rule));
    }
    return !hasRuleValue(filterValue) || ruleMatches(cell, filterValue);
}

// PrimeVue's global search runs FilterService.contains over each allowed column.
export function globalContains<TFeatures extends TableFeatures, TData extends RowData>(row: Row<TFeatures, TData>, columnId: string, filterValue: unknown): boolean {
    return predicates.contains(row.getValue(columnId), filterValue);
}
