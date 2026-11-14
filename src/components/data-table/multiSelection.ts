/**
 * PrimeVue's toggleRowWithCheckbox on the selection prop: a row whose box was unchecked is filtered out and the rest
 * keep their places, a newly checked row is appended. Rows the table no longer shows stay, as they stay in the page's
 * array. When several rows arrive in one change they are appended in `rows` order.
 */
export function mergeMultipleSelection<TData>(previous: readonly TData[], selectedIds: ReadonlySet<string>, rows: ReadonlyArray<{ id: string; original: TData }>, keyOf: (row: TData) => string): TData[] {
    const kept = previous.filter((row) => selectedIds.has(keyOf(row)));
    const keptIds = new Set(kept.map(keyOf));
    const added = rows.filter((row) => selectedIds.has(row.id) && !keptIds.has(row.id)).map((row) => row.original);
    return [...kept, ...added];
}

export function sameRows<TData>(a: readonly TData[], b: readonly TData[]): boolean {
    return a.length === b.length && a.every((row, index) => row === b[index]);
}
