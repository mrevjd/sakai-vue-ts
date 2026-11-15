import type { ExpandedState, Row, RowData, RowSelectionState, Table, Updater } from '@tanstack/vue-table';
import { computed, ref, watch, type Ref } from 'vue';
import { isChecked, isPartialChecked, type TreeSelectionKeys } from '@/components/tree/model';
import type { DataTableFeatures } from './features';
import type { DataTableColumnMeta } from './filters';
import { onTreeRowActivate, onTreeRowKeydown } from './rowKeys';
import { toggleTreeChecked } from './treeCheckbox';

type TreeRowModel<TData extends RowData> = Row<DataTableFeatures, TData>;

interface TreeTableProps<TData> {
    selectable: boolean;
    subRowsKey?: keyof TData & string;
    expandedKeys?: Record<string, boolean> | null;
}

/** PrimeVue TreeTable's emits, each called with the node (the row's original) or the new record. */
export interface TreeTableEvents<TData> {
    expandedKeys: (keys: Record<string, boolean>) => void;
    expand: (node: TData) => void;
    collapse: (node: TData) => void;
    select: (node: TData) => void;
    unselect: (node: TData) => void;
}

interface TreeTableOptions<TData extends RowData> {
    props: TreeTableProps<TData>;
    rowSelection: Ref<RowSelectionState>;
    /** TreeTable's selectionKeys model, the checkbox state's source. */
    selectionKeys: Ref<TreeSelectionKeys | null>;
    events: TreeTableEvents<TData>;
    // Read at call time: the table and the rendered rows exist only after the columns this composable decides.
    table: () => Table<DataTableFeatures, TData>;
    pageRows: () => TreeRowModel<TData>[];
}

/**
 * The TreeTable side of DataTable: a table with sub-rows is PrimeVue's TreeTable, its rows carrying TreeTableRow's
 * semantics and keys, its expansion PrimeVue's expandedKeys, and with `selectable` it is TreeTable's checkbox mode
 * over the selectionKeys record.
 */
export function useTreeTable<TData extends RowData>({ props, rowSelection, selectionKeys, events, table, pageRows }: TreeTableOptions<TData>) {
    const isTree = computed(() => props.subRowsKey !== undefined);
    // Checkbox mode puts the checkbox in the tree cell, with no column or header checkbox of its own, and no row
    // counts as selected (highlighted).
    const treeCheckbox = computed(() => props.selectable && isTree.value);
    const selectionColumnShown = computed(() => props.selectable && !treeCheckbox.value);

    // PrimeVue's d_expandedKeys: a local copy the prop resets.
    const expandedKeys = ref<Record<string, boolean>>({ ...props.expandedKeys });
    watch(
        () => props.expandedKeys,
        (keys) => {
            expandedKeys.value = keys ?? {};
        }
    );

    // The checked rows, for TanStack's selected row model and so for v-model:selection, which still lists them. On a
    // tree selectionKeys owns the checkboxes (a ruling): this immediate overwrite runs after useSelectionModel copied a
    // v-model:selection seed into rowSelection, so a seed given through selection alone is cleared, and the outbound
    // watcher then reports the empty selection.
    watch(
        selectionKeys,
        (keys) => {
            if (!treeCheckbox.value) return;
            rowSelection.value = Object.fromEntries(
                Object.keys(keys ?? {})
                    .filter((key) => isChecked(keys, key))
                    .map((key) => [key, true])
            );
        },
        { immediate: true }
    );

    // PrimeVue's expander column holds the toggle, indent and checkbox. Without one PrimeVue shows no toggle at all;
    // here the first data column takes the part instead, by definition order, so pinning cannot move it. A function,
    // not a computed: TanStack's memoised column lists are not Vue dependencies, so a computed could go stale.
    function treeColumnId(): string | undefined {
        if (!isTree.value) return undefined;
        // Shown columns only, as PrimeVue's expander is a rendered column, in definition order.
        const columns = table()
            .getAllLeafColumns()
            .filter((column) => column.getIsVisible());
        const expander = columns.find((column) => (column.columnDef.meta as DataTableColumnMeta | undefined)?.expander);
        return (expander ?? columns.find((column) => !column.id.startsWith('__')))?.id;
    }

    // TreeTable's onNodeToggle: node-expand or node-collapse, then update:expandedKeys.
    function toggleTreeRowExpanded(row: TreeRowModel<TData>): void {
        const keys = { ...expandedKeys.value };
        if (keys[row.id]) {
            delete keys[row.id];
            events.collapse(row.original);
        } else {
            keys[row.id] = true;
            events.expand(row.original);
        }
        expandedKeys.value = keys;
        events.expandedKeys(keys);
    }

    // TanStack's own expansion changes (expandAll, collapseAll) land in the same record, `true` meaning every parent.
    function onExpandedChange(updater: Updater<ExpandedState>): void {
        const next = typeof updater === 'function' ? updater(expandedKeys.value) : updater;
        const keys =
            next === true
                ? Object.fromEntries(
                      table()
                          .getCoreRowModel()
                          .flatRows.filter((row) => row.subRows.length > 0)
                          .map((row) => [row.id, true])
                  )
                : { ...next };
        expandedKeys.value = keys;
        events.expandedKeys(keys);
    }

    // The tree checkbox works on the full rows, as PrimeVue's propagation walks node.children, not the rendered rows.
    function coreRow(row: TreeRowModel<TData>): TreeRowModel<TData> {
        return table().getCoreRowModel().rowsById[row.id] ?? row;
    }

    // TreeTable's onCheckboxChange: update:selectionKeys, then node-select or node-unselect.
    function toggleTreeRowChecked(row: TreeRowModel<TData>): void {
        const { keys, check } = toggleTreeChecked(coreRow(row), selectionKeys.value);
        selectionKeys.value = keys;
        if (check) events.select(row.original);
        else events.unselect(row.original);
    }

    function isTreeRowChecked(row: TreeRowModel<TData>): boolean {
        return isChecked(selectionKeys.value, row.id);
    }

    function isTreeRowPartial(row: TreeRowModel<TData>): boolean {
        return isPartialChecked(selectionKeys.value, row.id);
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
            'aria-checked': treeCheckbox.value && isTreeRowChecked(row) ? true : undefined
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

    return {
        isTree,
        expandedKeys,
        treeColumnId,
        treeCheckbox,
        selectionColumnShown,
        toggleTreeRowExpanded,
        onExpandedChange,
        toggleTreeRowChecked,
        isTreeRowChecked,
        isTreeRowPartial,
        treeRowAttrs,
        treeRowTabindex,
        onTreeRowClick,
        onTreeKeydown
    };
}
