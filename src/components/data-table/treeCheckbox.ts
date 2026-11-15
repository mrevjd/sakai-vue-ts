import type { RowSelectionState } from '@tanstack/vue-table';

// The checkbox selection of a table with sub-rows, PrimeVue 4.5.5 TreeTableRow's toggleCheckbox, propagateDown and
// propagateUp. The state holds checked rows only: a row is partly checked exactly when it is not checked and a
// descendant is, which is what PrimeVue's stored partialChecked comes to under its own propagation.

interface TreeRow {
    id: string;
    subRows: TreeRow[];
    getParentRow: () => TreeRow | undefined;
}

/** Toggles a row as its checkbox does: it and every descendant take the new state, then each ancestor is recomputed. */
export function toggleTreeChecked<TRow extends TreeRow>(row: TRow, state: RowSelectionState): RowSelectionState {
    const next = { ...state };
    const check = !next[row.id];
    const down = (current: TreeRow): void => {
        if (check) next[current.id] = true;
        else delete next[current.id];
        current.subRows.forEach(down);
    };
    down(row);
    // propagateUp: checked once every child is, after a check; otherwise not checked (partial or clear).
    for (let parent = row.getParentRow(); parent; parent = parent.getParentRow()) {
        if (check && parent.subRows.every((child) => next[child.id])) next[parent.id] = true;
        else delete next[parent.id];
    }
    return next;
}

export function isTreePartialChecked(row: TreeRow, state: RowSelectionState): boolean {
    return !state[row.id] && row.subRows.some((child) => state[child.id] || isTreePartialChecked(child, state));
}
