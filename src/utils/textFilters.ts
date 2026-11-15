import { removeAccents } from '@/utils/removeAccents';

// The six text filters of @primevue/core's FilterService, transcribed as written: one set shared by the DataTable
// column filters and the option filters of MultiSelect and Listbox, so both fold accents and lowercase with the
// same filterLocale. FilterService's other filters (in, lt, between, the date modes) compare raw values, not
// text, and stay with the DataTable that uses them.
export const TEXT_MATCH_MODES = ['startsWith', 'contains', 'notContains', 'endsWith', 'equals', 'notEquals'] as const;
export type TextMatchMode = (typeof TEXT_MATCH_MODES)[number];
export type TextFilter = (value: unknown, filter: unknown, filterLocale?: string) => boolean;

function isBlank(filter: unknown): boolean {
    return filter === undefined || filter === null || filter === '';
}

// FilterService calls toString() on both sides rather than String(), and folds before lowercasing.
function fold(value: unknown, filterLocale: string | undefined): string {
    return removeAccents((value as { toString(): string }).toString()).toLocaleLowerCase(filterLocale);
}

// FilterService's Date test is duck-typed: anything with a getTime on both sides compares by it.
function bothTimed(value: unknown, filter: unknown): value is { getTime(): number } {
    return !!(value as { getTime?: unknown }).getTime && !!(filter as { getTime?: unknown }).getTime;
}

export const textFilters: Record<TextMatchMode, TextFilter> = {
    startsWith(value, filter, filterLocale) {
        if (isBlank(filter)) return true;
        if (value === undefined || value === null) return false;
        const filterValue = fold(filter, filterLocale);
        return fold(value, filterLocale).slice(0, filterValue.length) === filterValue;
    },
    contains(value, filter, filterLocale) {
        if (isBlank(filter)) return true;
        if (value === undefined || value === null) return false;
        return fold(value, filterLocale).indexOf(fold(filter, filterLocale)) !== -1;
    },
    notContains(value, filter, filterLocale) {
        if (isBlank(filter)) return true;
        if (value === undefined || value === null) return false;
        return fold(value, filterLocale).indexOf(fold(filter, filterLocale)) === -1;
    },
    endsWith(value, filter, filterLocale) {
        if (isBlank(filter)) return true;
        if (value === undefined || value === null) return false;
        const filterValue = fold(filter, filterLocale);
        const stringValue = fold(value, filterLocale);
        return stringValue.indexOf(filterValue, stringValue.length - filterValue.length) !== -1;
    },
    equals(value, filter, filterLocale) {
        if (isBlank(filter)) return true;
        if (value === undefined || value === null) return false;
        if (bothTimed(value, filter)) return value.getTime() === (filter as { getTime(): number }).getTime();
        return fold(value, filterLocale) === fold(filter, filterLocale);
    },
    // The inverse guards are FilterService's own: an empty filter passes nothing, and a missing value passes.
    notEquals(value, filter, filterLocale) {
        if (isBlank(filter)) return false;
        if (value === undefined || value === null) return true;
        if (bothTimed(value, filter)) return value.getTime() !== (filter as { getTime(): number }).getTime();
        return fold(value, filterLocale) !== fold(filter, filterLocale);
    }
};
