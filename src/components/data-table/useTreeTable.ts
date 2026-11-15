import type { Row, RowData, RowSelectionState, Table } from '@tanstack/vue-table';
import { computed, type Ref } from 'vue';
import type { DataTableFeatures } from './features';
import type { DataTableColumnMeta } from './filters';
import { onTreeRowActivate, onTreeRowKeydown } from './rowKeys';
import { isTreePartialChecked, toggleTreeChecked } from './treeCheckbox';

type TreeRowModel<TData extends RowData> = Row<DataTableFeatures, TData>;

interface TreeTableProps<TData> {
    selectable: boolean;
    subRowsKey?: keyof TData & string;
}

interface TreeTableOptions<TData extends RowData> {
    props: TreeTableProps<TData>;
    rowSelection: Ref<RowSelectionState>;
    // Read at call time: the table and the rendered rows exist only after the columns this composable decides.
    table: () => Table<DataTableFeatures, TData>;
    pageRows: () => TreeRowModel<TData>[];
}

/**
 * The TreeTable side of DataTable: a table with sub-rows is PrimeVue's TreeTable, its rows carrying TreeTableRow's
 * semantics and keys, and with `selectable` it is TreeTable's checkbox mode.
 */
export function useTreeTable<TData extends RowData>({ props, rowSelection, table, pageRows }: TreeTableOptions<TData>) {
    const isTree = computed(() => props.subRowsKey !== undefined);
    // Checkbox mode puts the checkbox in the tree cell, with no column or header checkbox of its own, and no row
    // counts as selected (highlighted).
    const treeCheckbox = computed(() => props.selectable && isTree.value);
    const selectionColumnShown = computed(() => props.selectable && !treeCheckbox.value);

    // PrimeVue's expander column holds the toggle, indent and checkbox. Without one PrimeVue shows no toggle at all;
    // here the first data column takes the part instead, by definition order, so pinning cannot move it. A function,
    // not a computed: TanStack's memoised column lists are not Vue dependencies, so a computed could go stale.
    function treeColumnId(): string | undefined {
        if (!isTree.value) return undefined;
        const columns = table().getAllLeafColumns();
        const expander = columns.find((column) => (column.columnDef.meta as DataTableColumnMeta | undefined)?.expander);
        return (expander ?? columns.find((column) => !column.id.startsWith('__')))?.id;
    }

    // The tree checkbox works on the full rows, as PrimeVue's propagation walks node.children, not the rendered rows.
    function coreRow(row: TreeRowModel<TData>): TreeRowModel<TData> {
        return table().getCoreRowModel().rowsById[row.id] ?? row;
    }

    function toggleTreeRowChecked(row: TreeRowModel<TData>): void {
        rowSelection.value = toggleTreeChecked(coreRow(row), rowSelection.value);
    }

    function isTreeRowPartial(row: TreeRowModel<TData>): boolean {
        return treeCheckbox.value && isTreePartialChecked(coreRow(row), rowSelection.value);
    }

    // TreeTableRow's row semantics; Home and End find a row's level through aria-level.
    function treeRowAttrs(row: TreeRowModel<TData>): Record<string, string | number | boolean | undefined> {
        if (!isTree.value) return {};
        const siblings = row.getParentRow()?.subRows ?? pageRows().filter((candidate) => candidate.depth === 0);
        return {
            'aria-level': row.depth + 1,
            'aria-expanded': row.subRows.length > 0 ? row.getIsExpanded() : undefined,
            'aria-setsize': siblings.length,
            'aria-posinset': siblings.indexOf(row) + 1,
            'aria-checked': props.selectable && row.getIsSelected() ? true : undefined
        };
    }

    // A tree makes its first row the tab stop (in checkbox mode no node counts as selected).
    function treeRowTabindex(row: TreeRowModel<TData>): number {
        return row.id === pageRows()[0]?.id ? 0 : -1;
    }

    function onTreeRowClick(event: MouseEvent): void {
        onTreeRowActivate(event.currentTarget as HTMLElement, props.selectable);
    }

    function onTreeKeydown(event: KeyboardEvent, row: TreeRowModel<TData>): void {
        onTreeRowKeydown(event, { depth: row.depth, expanded: row.getIsExpanded(), checkable: props.selectable, toggleChecked: () => toggleTreeRowChecked(row) });
    }

    return { isTree, treeColumnId, treeCheckbox, selectionColumnShown, toggleTreeRowChecked, isTreeRowPartial, treeRowAttrs, treeRowTabindex, onTreeRowClick, onTreeKeydown };
}
