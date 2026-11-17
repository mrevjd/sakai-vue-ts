import type { ComputedRef, Ref } from 'vue';

interface SearchContext<T> {
    options: ComputedRef<T[]>;
    isValid: (index: number) => boolean;
    focusedIndex: Ref<number>;
    findFirstFocusedOptionIndex: () => number;
    changeFocusedOptionIndex: (index: number) => void;
}

// PrimeVue Listbox's type-ahead (searchOptions): printable keys typed within 500ms of each other build one prefix,
// searched from the focused option to the end and then from the start. The label is getOptionLabel without an
// optionLabel: a primitive option is its own label and an object has none, so with the object options PickList and
// OrderList pass (and no optionLabel) nothing ever matches, exactly as in PrimeVue.
export function useListboxSearch<T>(context: SearchContext<T>): { searchOptions: (char: string) => void; resetSearch: () => void } {
    let searchValue = '';
    let timeout: ReturnType<typeof setTimeout> | null = null;

    function label(option: T): unknown {
        return typeof option === 'string' || typeof option === 'number' || typeof option === 'boolean' ? option : null;
    }

    function matches(index: number): boolean {
        const text = label(context.options.value[index]!);
        return context.isValid(index) && typeof text === 'string' && text.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());
    }

    function findMatch(from: number, to: number): number {
        for (let index = from; index < to; index++) if (matches(index)) return index;
        return -1;
    }

    function searchOptions(char: string): void {
        searchValue += char;
        const focused = context.focusedIndex.value;
        const count = context.options.value.length;
        let index: number;
        if (focused !== -1) {
            index = findMatch(focused, count);
            if (index === -1) index = findMatch(0, focused);
        } else {
            index = findMatch(0, count);
        }
        if (index === -1 && focused === -1) index = context.findFirstFocusedOptionIndex();
        if (index !== -1) context.changeFocusedOptionIndex(index);

        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(() => {
            searchValue = '';
            timeout = null;
        }, 500);
    }

    function resetSearch(): void {
        searchValue = '';
        if (timeout) clearTimeout(timeout);
        timeout = null;
    }

    return { searchOptions, resetSearch };
}
