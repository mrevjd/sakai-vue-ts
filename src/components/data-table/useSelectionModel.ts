import type { RowData, RowSelectionState, Table } from '@tanstack/vue-table';
import { ref, watch, type Ref } from 'vue';
import type { DataTableFeatures } from './features';
import { mergeMultipleSelection, sameRows } from './multiSelection';
import type { SingleSelection } from './singleSelection';

interface SelectionProps<TData> {
    rowKey: keyof TData & string;
    selectionMode?: 'single';
    subRowsKey?: keyof TData & string;
}

/**
 * Keeps TanStack's rowSelection and PrimeVue's selection model in step, in both directions. The checkbox column needs
 * rowSelection and toggleAllRows before the table exists, so the table is bound afterwards with bindTable; nothing
 * here reads it before the first click or the first flush after setup.
 */
export function useSelectionModel<TData extends RowData>(selection: Ref<TData[]>, props: SelectionProps<TData>) {
    let bound: Table<DataTableFeatures, TData> | undefined;
    function bindTable(instance: Table<DataTableFeatures, TData>): void {
        bound = instance;
    }
    function table(): Table<DataTableFeatures, TData> {
        if (!bound) throw new Error('useSelectionModel: bindTable must be called during setup');
        return bound;
    }

    const rowSelection = ref<RowSelectionState>({});
    // With selectionMode single, rowSelection follows this copy of PrimeVue's selection prop (see singleSelection.ts).
    const singleSelection = ref<SingleSelection>(null);
    function setSingleSelection(ids: SingleSelection): void {
        singleSelection.value = ids;
        rowSelection.value = Object.fromEntries((ids ?? []).map((id) => [id, true]));
    }

    // PrimeVue's toggleRowsWithCheckbox: select all takes processedData, the filtered and sorted rows in that order,
    // which the rowSelection watcher then emits as it is instead of merging.
    let replacement: string[] | null = null;
    function toggleAllRows(checked: boolean): void {
        const ids = checked
            ? table()
                  .getSortedRowModel()
                  .flatRows.filter((row) => !row.getIsGrouped())
                  .map((row) => row.id)
            : [];
        replacement = ids;
        rowSelection.value = Object.fromEntries(ids.map((id) => [id, true]));
    }

    const keyOf = (row: TData) => String(row[props.rowKey]);

    // flatRows, not rows: rows holds only top-level selections, so a selected sub-row would be missing from the model
    // and the inbound watcher below would then clear it from rowSelection.
    // A single-selection table reports its rows in the order PrimeVue would hold them, so a key range keeps page order.
    // A checkbox table keeps PrimeVue's order too (multiSelection.ts); a tree keeps data order, as TreeTable's
    // selectionKeys have none.
    watch(rowSelection, (state) => {
        const order = replacement;
        replacement = null;
        const rowsById = table().getCoreRowModel().rowsById;
        const ids = props.selectionMode === 'single' ? singleSelection.value : props.subRowsKey ? null : order;
        if (props.selectionMode === 'single' || props.subRowsKey || order) {
            selection.value = ids
                ? ids.flatMap((id) => (rowsById[id] ? [rowsById[id].original] : []))
                : table()
                      .getSelectedRowModel()
                      .flatRows.map((row) => row.original);
            return;
        }
        const selectedIds = new Set(Object.keys(state).filter((id) => state[id]));
        const next = mergeMultipleSelection(selection.value ?? [], selectedIds, table().getCoreRowModel().rows, keyOf);
        // A selection the page set comes back through here unchanged, and re-emitting it would be noise.
        if (!sameRows(next, selection.value ?? [])) selection.value = next;
    });
    // Rows are keyed by rowKey on both sides, so a parent can pre-select or extend the model and see the checkboxes follow.
    // Only the key list is watched: a deep watch would walk every field of every selected row on each change. Reading
    // the array through map still tracks an in-place push on a reactive model.
    watch(
        () => (selection.value ?? []).map(keyOf),
        (keys) => {
            const held = singleSelection.value ?? [];
            if (props.selectionMode === 'single' && (keys.length !== held.length || keys.some((key) => !held.includes(key)))) singleSelection.value = keys.length ? keys : null;
            const next: RowSelectionState = {};
            for (const key of keys) next[key] = true;
            const same = Object.keys(next).length === Object.keys(rowSelection.value).length && Object.keys(next).every((key) => rowSelection.value[key]);
            if (!same) rowSelection.value = next;
        },
        { immediate: true }
    );

    return { rowSelection, singleSelection, setSingleSelection, toggleAllRows, bindTable };
}
