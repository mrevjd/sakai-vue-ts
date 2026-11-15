import { resolveFieldData } from '@/utils/fieldSort';
import { textFilters, type TextMatchMode } from '@/utils/textFilters';

// PrimeVue's FilterService.filter as its option components (MultiSelect, Listbox, Select) call it: a string option
// is matched itself, an object option on each named field in turn. Their filterMatchMode is typed as a hinted
// string, so any text mode FilterService defines runs; an unknown mode fails, as FilterService's lookup does.
export type OptionMatchMode = TextMatchMode;

export function filterOptions<T>(options: readonly T[], fields: readonly (string | undefined)[], filter: string, mode: OptionMatchMode = 'contains', locale?: string): T[] {
    const match = textFilters[mode];
    return options.filter((option) => (typeof option === 'string' ? match(option, filter, locale) : fields.some((field) => match(resolveFieldData(option, field), filter, locale))));
}
