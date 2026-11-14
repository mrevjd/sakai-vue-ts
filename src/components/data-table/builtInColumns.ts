import type { ColumnDef, RowData, RowSelectionState } from '@tanstack/vue-table';
import { h, type Ref } from 'vue';
import { Checkbox } from '@/components/ui/checkbox';
import DataTableRowToggle from './DataTableRowToggle.vue';
import type { DataTableFeatures } from './features';

/** The checkbox column of a `selectable` table, PrimeVue's `<Column selectionMode="multiple">`. */
export function createSelectionColumn<TData extends RowData>(rowSelection: Ref<RowSelectionState>, toggleAll: (checked: boolean) => void): ColumnDef<DataTableFeatures, TData> {
    return {
        id: '__select',
        enableSorting: false,
        // Sticky offsets are summed from column sizes, so the checkbox column declares its real width
        // rather than inheriting TanStack's 150px default.
        size: 48,
        // PrimeVue's HeaderCheckbox: binary, checked only when every filtered row on every page is selected,
        // disabled with no rows. Checking replaces the selection with those rows; unchecking clears it all. The table
        // does the replacing, since the order of the new selection is its to decide.
        header: ({ table }) => {
            const rows = table.getPreGroupedRowModel().flatRows;
            return h(Checkbox, {
                modelValue: rows.length > 0 && rows.every((row) => rowSelection.value[row.id]),
                disabled: rows.length === 0,
                'onUpdate:modelValue': (value: boolean | 'indeterminate') => toggleAll(value === true),
                'aria-label': 'Select all rows'
            });
        },
        cell: ({ row }) =>
            h(Checkbox, {
                modelValue: row.getIsSelected(),
                'onUpdate:modelValue': (value: boolean | 'indeterminate') => row.toggleSelected(value === true),
                'aria-label': 'Select row'
            })
    };
}

/** The toggle column of an `expandable` table, PrimeVue's `<Column expander style="width: 5rem" />`. */
export function createExpanderColumn<TData extends RowData>(): ColumnDef<DataTableFeatures, TData> {
    return {
        id: '__expander',
        enableSorting: false,
        enableGlobalFilter: false,
        header: '',
        size: 80,
        meta: { class: 'w-20', headerClass: 'w-20' },
        cell: ({ row }) => h(DataTableRowToggle, { expanded: row.getIsExpanded(), onToggle: () => row.toggleExpanded() })
    };
}
