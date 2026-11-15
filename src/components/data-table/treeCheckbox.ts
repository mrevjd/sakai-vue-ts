import { isChecked, isPartialChecked, type TreeSelectionKeys } from '@/components/tree/model';

// The checkbox selection of a table with sub-rows: PrimeVue 4.5.5 TreeTableRow's toggleCheckbox, propagateDown and
// propagateUp, over the same selectionKeys record ({ checked, partialChecked } per key).

interface TreeRow {
    id: string;
    subRows: TreeRow[];
    getParentRow: () => TreeRow | undefined;
}

const CHECKED = { checked: true, partialChecked: false };

/**
 * Toggles a row as its checkbox does: it and every descendant take the new state, then each ancestor is recomputed.
 * TreeTable's propagateUp, unlike Tree's, leaves `{ checked: false, partialChecked: false }` on an ancestor with
 * nothing checked below it rather than removing the key.
 */
export function toggleTreeChecked(row: TreeRow, keys: TreeSelectionKeys | null | undefined): { keys: TreeSelectionKeys; check: boolean } {
    const next: TreeSelectionKeys = { ...keys };
    const check = !isChecked(keys, row.id);
    const down = (current: TreeRow): void => {
        if (check) next[current.id] = { ...CHECKED };
        else delete next[current.id];
        current.subRows.forEach(down);
    };
    down(row);
    for (let parent = row.getParentRow(); parent; parent = parent.getParentRow()) {
        const children = parent.subRows;
        const checkedChildCount = children.filter((child) => isChecked(next, child.id)).length;
        const childPartialSelected = children.some((child) => !isChecked(next, child.id) && isPartialChecked(next, child.id));
        if (check && checkedChildCount === children.length) next[parent.id] = { ...CHECKED };
        else if (childPartialSelected || (checkedChildCount > 0 && checkedChildCount !== children.length)) next[parent.id] = { checked: false, partialChecked: true };
        else next[parent.id] = { checked: false, partialChecked: false };
    }
    return { keys: next, check };
}
