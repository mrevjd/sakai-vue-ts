/**
 * PrimeVue's `selection` prop on a selectionMode="single" table, as row ids: null when nothing was ever selected or
 * the table cleared it, else the ids in the order PrimeVue holds them. A lone row is a one-id list; PrimeVue's code
 * treats that the same as the row object. Its range keys can also leave an array, including an empty one, which is
 * not null to PrimeVue.
 */
export type SingleSelection = string[] | null;

/**
 * The Shift branch of PrimeVue's onSpaceKey. It runs after onRowClick has emitted, but reads `this.selection`, the
 * prop from before the key, so it works from `before`. Returns the selection it emits, or undefined when it emits
 * nothing.
 */
export function shiftSpaceSelection(before: SingleSelection, pageIds: string[], rowIndex: number): SingleSelection | undefined {
    if (before === null) return undefined;
    let index: number;
    if (before.length > 0) {
        const first = pageIds.indexOf(before[0]!);
        const last = pageIds.indexOf(before[before.length - 1]!);
        index = rowIndex <= first ? last : first;
    } else {
        // findIndexInList([], data) finds nothing.
        index = -1;
    }
    // A selection off the page gives -1 here, and slice(-1, ...) then counts from the end, as upstream does.
    return index !== rowIndex ? pageIds.slice(Math.min(index, rowIndex), Math.max(index, rowIndex) + 1) : [pageIds[rowIndex]!];
}
