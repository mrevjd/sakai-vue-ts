import { resolveFieldData } from '@/utils/fieldSort';
import { removeAccents } from '@/utils/removeAccents';

// PrimeVue's FilterService.filter with the text match modes its option components (MultiSelect, Listbox, Select)
// accept as filterMatchMode: a string option is matched itself, an object option on each named field in turn.
export type OptionMatchMode = 'contains' | 'startsWith' | 'endsWith';

type Match = (value: string, filter: string) => boolean;

const matchers: Record<OptionMatchMode, Match> = {
    contains: (value, filter) => value.indexOf(filter) !== -1,
    startsWith: (value, filter) => value.slice(0, filter.length) === filter,
    endsWith: (value, filter) => value.indexOf(filter, value.length - filter.length) !== -1
};

// FilterService passes every value for an empty filter, fails a null value, and folds accents before lowercasing.
function matches(value: unknown, filter: string, mode: OptionMatchMode, locale: string | undefined): boolean {
    if (filter === '') return true;
    if (value === undefined || value === null) return false;
    return matchers[mode](removeAccents(String(value)).toLocaleLowerCase(locale), removeAccents(filter).toLocaleLowerCase(locale));
}

export function filterOptions<T>(options: readonly T[], fields: readonly (string | undefined)[], filter: string, mode: OptionMatchMode = 'contains', locale?: string): T[] {
    return options.filter((option) => (typeof option === 'string' ? matches(option, filter, mode, locale) : fields.some((field) => matches(resolveFieldData(option, field), filter, mode, locale))));
}
