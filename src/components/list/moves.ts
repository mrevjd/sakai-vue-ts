export type KeyOf<T> = (item: T) => string;

// Every mover takes the selection in click order, the order PrimeVue's Listbox builds it in, and ports the loop of
// primevue/orderlist and primevue/picklist: one item at a time, stopping at the first selected item that is already at
// the edge. A selected key missing from the list is skipped (PrimeVue would splice index -1, the last item; the
// components never hold such a key). The input array comes back whenever the order ends up unchanged, so the lists
// emit no update for an unchanged model.

function sameOrder<T>(before: T[], after: T[]): boolean {
    return before.length === after.length && before.every((item, index) => item === after[index]);
}

function finish<T>(items: T[], next: T[]): T[] {
    return sameOrder(items, next) ? items : next;
}

function indexOfKey<T>(items: T[], key: string, keyOf: KeyOf<T>): number {
    return items.findIndex((item) => keyOf(item) === key);
}

function swap<T>(list: T[], a: number, b: number): void {
    [list[a], list[b]] = [list[b]!, list[a]!];
}

// OrderList moveUp: each item in click order, its index looked up again after the previous swaps.
export function moveUp<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const key of selected) {
        const index = indexOfKey(next, key, keyOf);
        if (index < 0) continue;
        if (index === 0) break;
        swap(next, index, index - 1);
    }
    return finish(items, next);
}

// OrderList moveDown: reverse click order.
export function moveDown<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const key of [...selected].reverse()) {
        const index = indexOfKey(next, key, keyOf);
        if (index < 0) continue;
        if (index === next.length - 1) break;
        swap(next, index, index + 1);
    }
    return finish(items, next);
}

// moveTop in both components: each item in click order goes to the front, so a block of several ends up reversed.
export function moveTop<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const key of selected) {
        const index = indexOfKey(next, key, keyOf);
        if (index < 0) continue;
        if (index === 0) break;
        next.unshift(next.splice(index, 1)[0]!);
    }
    return finish(items, next);
}

// moveBottom in both components: reverse click order, each item pushed to the end.
export function moveBottom<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const key of [...selected].reverse()) {
        const index = indexOfKey(next, key, keyOf);
        if (index < 0) continue;
        if (index === next.length - 1) break;
        next.push(next.splice(index, 1)[0]!);
    }
    return finish(items, next);
}

function sortedIndexes<T>(items: T[], selected: string[], keyOf: KeyOf<T>, direction: 1 | -1): number[] {
    return selected
        .map((key) => indexOfKey(items, key, keyOf))
        .filter((index) => index >= 0)
        .sort((a, b) => (a - b) * direction);
}

// PickList moveUp: the indexes are taken once and sorted ascending, so the click order does not matter.
export function moveUpSorted<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const index of sortedIndexes(items, selected, keyOf, 1)) {
        if (index === 0) break;
        swap(next, index, index - 1);
    }
    return finish(items, next);
}

// PickList moveDown: sorted descending.
export function moveDownSorted<T>(items: T[], selected: string[], keyOf: KeyOf<T>): T[] {
    const next = [...items];
    for (const index of sortedIndexes(items, selected, keyOf, -1)) {
        if (index === next.length - 1) break;
        swap(next, index, index + 1);
    }
    return finish(items, next);
}

// PickList moveToTarget and moveToSource: the selection is appended in click order, skipping any item the other list
// already holds.
export function transfer<T>(from: T[], to: T[], selected: string[], keyOf: KeyOf<T>): { from: T[]; to: T[] } {
    const nextFrom = [...from];
    const nextTo = [...to];
    for (const key of selected) {
        if (indexOfKey(nextTo, key, keyOf) >= 0) continue;
        const index = indexOfKey(nextFrom, key, keyOf);
        if (index < 0) continue;
        nextTo.push(nextFrom.splice(index, 1)[0]!);
    }
    if (nextFrom.length === from.length) return { from, to };
    return { from: nextFrom, to: nextTo };
}

export function transferAll<T>(from: T[], to: T[]): { from: T[]; to: T[] } {
    if (from.length === 0) return { from, to };
    return { from: [], to: [...to, ...from] };
}
