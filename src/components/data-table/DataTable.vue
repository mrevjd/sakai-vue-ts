<script setup lang="ts" generic="TData extends Record<string, unknown>">
    import type { Column, ColumnDef, ColumnFiltersState, ColumnPinningState, ColumnVisibilityState, ExpandedState, GroupingState, Header, PaginationState, Row, RowSelectionState, SortingState, Updater } from '@tanstack/vue-table';
    import { FlexRender, useTable } from '@tanstack/vue-table';
    import { computed, onMounted, onUpdated, ref, useSlots, watch, type HTMLAttributes } from 'vue';
    import { IconArrowDown, IconArrowUp, IconSort, IconSpinner } from '@/components/icons';
    import Paginator from '@/components/Paginator.vue';
    import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
    import { cn } from '@/lib/utils';
    import { createExpanderColumn, createSelectionColumn } from './builtInColumns';
    import DataTableFilterMenu from './DataTableFilterMenu.vue';
    import DataTableRowToggle from './DataTableRowToggle.vue';
    import { isClickable, onSelectionRowKeydown, onTreeRowActivate, onTreeRowKeydown } from './rowKeys';
    import { shiftSpaceSelection, type SingleSelection } from './singleSelection';
    import { features, type DataTableFeatures } from './features';
    import type { DataTableColumnMeta } from './filters';

    const props = withDefaults(
        defineProps<{
            columns: ColumnDef<DataTableFeatures, TData>[];
            data: TData[];
            rowKey: keyof TData & string;
            paginator?: boolean;
            pageSize?: number;
            pageSizeOptions?: number[];
            reportTemplate?: string;
            selectable?: boolean;
            subRowsKey?: keyof TData & string;
            loading?: boolean;
            showGridlines?: boolean;
            rowHover?: boolean;
            /** PrimeVue's selectionMode="single": a click or Enter selects the row, a second one deselects it. */
            selectionMode?: 'single';
            globalFilterFields?: string[];
            scrollHeight?: string;
            expandable?: boolean;
            groupBy?: string;
            initialSorting?: SortingState;
            class?: HTMLAttributes['class'];
        }>(),
        {
            paginator: false,
            pageSize: 10,
            pageSizeOptions: undefined,
            reportTemplate: undefined,
            selectable: false,
            subRowsKey: undefined,
            loading: false,
            showGridlines: false,
            rowHover: false,
            selectionMode: undefined,
            globalFilterFields: undefined,
            scrollHeight: undefined,
            expandable: false,
            groupBy: undefined,
            initialSorting: () => [],
            class: undefined
        }
    );

    const selection = defineModel<TData[]>('selection', { default: () => [] });
    const globalFilter = defineModel<string>('globalFilter', { default: '' });
    const emit = defineEmits<{ 'row-click': [row: TData]; 'row-select': [row: TData]; 'row-unselect': [row: TData] }>();
    const slots = useSlots();

    const sorting = ref<SortingState>(props.initialSorting);
    const columnFilters = ref<ColumnFiltersState>([]);
    const rowSelection = ref<RowSelectionState>({});
    // With selectionMode single, rowSelection follows this copy of PrimeVue's selection prop (see singleSelection.ts).
    const singleSelection = ref<SingleSelection>(null);
    function setSingleSelection(ids: SingleSelection): void {
        singleSelection.value = ids;
        rowSelection.value = Object.fromEntries((ids ?? []).map((id) => [id, true]));
    }
    const expanded = ref<ExpandedState>({});
    const pagination = ref<PaginationState>({ pageIndex: 0, pageSize: props.pageSize });
    const ALL_ROWS: PaginationState = { pageIndex: 0, pageSize: Number.MAX_SAFE_INTEGER };

    function apply<T>(target: { value: T }, updater: Updater<T>): void {
        target.value = typeof updater === 'function' ? (updater as (old: T) => T)(target.value) : updater;
    }

    const selectionColumn = createSelectionColumn<TData>(rowSelection);
    const expanderColumn = createExpanderColumn<TData>();

    const allColumns = computed(() => {
        const withFilters = props.columns.map((column) => {
            const meta = column.meta as DataTableColumnMeta | undefined;
            return meta?.filter && !column.filterFn ? { ...column, filterFn: 'matchMode' as const } : column;
        });
        return [...(props.selectable ? [selectionColumn] : []), ...(props.expandable ? [expanderColumn] : []), ...withFilters];
    });

    // Pinning state is derived from column meta, not user-driven, so it is a computed rather than a ref.
    // The public meta says left/right (PrimeVue's alignFrozen); TanStack v9 names the regions start/end.
    const columnPinning = computed<ColumnPinningState>(() => {
        const start: string[] = [];
        const end: string[] = [];
        for (const column of allColumns.value) {
            const frozen = (column.meta as DataTableColumnMeta | undefined)?.frozen;
            const id = column.id ?? ('accessorKey' in column && typeof column.accessorKey === 'string' ? column.accessorKey : undefined);
            if (frozen === 'left' && id) start.push(id);
            if (frozen === 'right' && id) end.push(id);
        }
        if (props.selectable) start.unshift('__select');
        return { start, end };
    });
    const hasFrozen = computed(() => columnPinning.value.start.length + columnPinning.value.end.length > (props.selectable ? 1 : 0));
    // A new array per read would defeat TanStack's reference-compared memos, so the state is held in a computed.
    const grouping = computed<GroupingState>(() => (props.groupBy ? [props.groupBy] : []));
    // PrimeVue's subheader grouping renders no header or body cell for the grouped column; hiding it keeps it
    // available to grouping and to initialSorting, which orders the groups.
    const columnVisibility = computed<ColumnVisibilityState>(() => (props.groupBy ? { [props.groupBy]: false } : {}));

    const table = useTable({
        features,
        get data() {
            return props.data;
        },
        get columns() {
            return allColumns.value;
        },
        get enableRowSelection() {
            return props.selectable || props.selectionMode !== undefined;
        },
        getRowId: (row: TData) => String(row[props.rowKey]),
        getSubRows: (row: TData) => (props.subRowsKey ? (row[props.subRowsKey] as TData[] | undefined) : undefined),
        getRowCanExpand: (row) => props.expandable || (props.subRowsKey ? (row.subRows?.length ?? 0) > 0 : false),
        globalFilterFn: 'globalContains',
        // TanStack ANDs this with the column's own enableGlobalFilter, so only the allow-list is decided here.
        getColumnCanGlobalFilter: (column) => (props.globalFilterFields ? props.globalFilterFields.includes(column.id) : true),
        state: {
            get sorting() {
                return sorting.value;
            },
            get columnFilters() {
                return columnFilters.value;
            },
            get globalFilter() {
                return globalFilter.value;
            },
            get rowSelection() {
                return rowSelection.value;
            },
            // Grouped leaves only render when their group is open, so grouping forces every row expanded.
            get expanded() {
                return props.groupBy ? true : expanded.value;
            },
            get pagination() {
                return props.paginator ? pagination.value : ALL_ROWS;
            },
            get columnPinning() {
                return columnPinning.value;
            },
            get grouping() {
                return grouping.value;
            },
            get columnVisibility() {
                return columnVisibility.value;
            }
        },
        // TanStack would go back to page 1 on any filter, sort or data change. PrimeVue does so only on a header sort
        // and a menu Apply or Clear, so those reset the page by hand and the clamp below covers a page that empties.
        autoResetPageIndex: false,
        onSortingChange: (updater) => {
            apply(sorting, updater);
            resetPage();
        },
        onColumnFiltersChange: (updater) => apply(columnFilters, updater),
        onGlobalFilterChange: (updater) => apply(globalFilter, updater),
        onRowSelectionChange: (updater) => apply(rowSelection, updater),
        onExpandedChange: (updater) => apply(expanded, updater),
        onPaginationChange: (updater) => apply(pagination, updater)
    });

    // A tree row's expander and depth indent belong in the first data column. The checkbox column is pinned to the
    // start, so when rows are selectable it occupies cell 0.
    const treeCellIndex = computed(() => (props.selectable ? 1 : 0));

    // flatRows, not rows: rows holds only top-level selections, so a selected sub-row would be missing from the model
    // and the inbound watcher below would then clear it from rowSelection.
    // A single-selection table reports its rows in the order PrimeVue would hold them, so a key range keeps page order.
    watch(rowSelection, () => {
        const ids = props.selectionMode === 'single' ? singleSelection.value : null;
        const rowsById = table.getCoreRowModel().rowsById;
        selection.value = ids ? ids.flatMap((id) => (rowsById[id] ? [rowsById[id].original] : [])) : table.getSelectedRowModel().flatRows.map((row) => row.original);
    });
    // Rows are keyed by rowKey on both sides, so a parent can pre-select or extend the model and see the checkboxes follow.
    // Only the key list is watched: a deep watch would walk every field of every selected row on each change. Reading
    // the array through map still tracks an in-place push on a reactive model.
    watch(
        () => (selection.value ?? []).map((row) => String(row[props.rowKey])),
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
    watch(
        () => props.pageSize,
        (size) => table.setPageSize(size)
    );

    const totalRows = computed(() => table.getPrePaginatedRowModel().rows.length);
    // Full-width rows (empty, expansion, group header and footer) span the columns actually shown.
    const visibleColumnCount = computed(() => table.getVisibleLeafColumns().length);

    // PrimeVue pins a scrolling table's group headers under the table header, setting their sticky top to the
    // header's height on mount and on every update. They need an opaque background to stay legible over rows.
    const scroller = ref<HTMLElement | null>(null);
    const stickyGroupHeaders = computed(() => Boolean(props.scrollHeight && props.groupBy));
    const groupHeaderTop = ref<string>();
    function measureGroupHeaderTop(): void {
        const thead = scroller.value?.querySelector('thead');
        groupHeaderTop.value = stickyGroupHeaders.value && thead ? `${thead.offsetHeight}px` : undefined;
    }
    onMounted(measureGroupHeaderTop);
    onUpdated(measureGroupHeaderTop);

    function resetPage(): void {
        pagination.value = { ...pagination.value, pageIndex: 0 };
    }

    // PrimeVue's Paginator moves to the last page when the current one no longer exists, but not when the count
    // drops to zero, so a search that finds nothing keeps its page for when results come back.
    watch(totalRows, (total) => {
        const { pageIndex, pageSize } = pagination.value;
        if (pageIndex > 0 && total > 0 && pageIndex * pageSize >= total) pagination.value = { ...pagination.value, pageIndex: Math.ceil(total / pageSize) - 1 };
    });

    interface Section {
        header?: { row: TData; value: unknown; count: number };
        rows: Row<DataTableFeatures, TData>[];
    }
    // With groupBy set, the row model is [group, leaf, leaf, group, leaf, ...]; without it, one section of plain rows.
    // Grouping ignores pagination: the sections come from the whole model, as PrimeVue's grouping demo has no paginator.
    const sections = computed<Section[]>(() => {
        const rows = table.getRowModel().rows;
        if (!props.groupBy) return [{ rows }];
        return rows.filter((row) => row.getIsGrouped()).map((group) => ({ header: { row: group.subRows[0]!.original, value: group.getValue(props.groupBy!), count: group.subRows.length }, rows: group.subRows }));
    });

    type TableRowModel = Row<DataTableFeatures, TData>;

    // The data rows rendered on the current page, in order: PrimeVue's rowIndex counts within these.
    const pageRows = computed<TableRowModel[]>(() => sections.value.flatMap((section) => section.rows));

    // PrimeVue's p-datatable-hoverable: rows highlight on hover with rowHover or a selectionMode, and not otherwise.
    const hoverable = computed(() => props.rowHover || props.selectionMode !== undefined);

    // The vendored TableRow always hovers, so a row that must not change says its resting background again.
    function rowHoverClass(resting: string): string {
        return hoverable.value ? 'hover:bg-accent' : resting;
    }

    // PrimeVue binds tabindex -1 on every row. A selectionMode table makes its first row the tab stop while nothing
    // is selected; a tree makes its first row the stop (in checkbox mode no node counts as selected). Keys and
    // clicks then move the stop on the DOM, as PrimeVue does.
    function rowTabindex(row: TableRowModel): number {
        const first = row.id === pageRows.value[0]?.id;
        if (props.subRowsKey) return first ? 0 : -1;
        if (props.selectionMode) return first && selection.value.length === 0 ? 0 : -1;
        return -1;
    }

    // TreeTableRow's row semantics; Home and End find a row's level through aria-level.
    function treeRowAttrs(row: TableRowModel): Record<string, string | number | boolean | undefined> {
        if (!props.subRowsKey) return {};
        const siblings = row.getParentRow()?.subRows ?? pageRows.value.filter((candidate) => candidate.depth === 0);
        return {
            'aria-level': row.depth + 1,
            'aria-expanded': row.subRows.length > 0 ? row.getIsExpanded() : undefined,
            'aria-setsize': siblings.length,
            'aria-posinset': siblings.indexOf(row) + 1,
            'aria-checked': props.selectable && row.getIsSelected() ? true : undefined
        };
    }

    // PrimeVue's onRowClick, for a click or a key: row-click, then the selection toggle (metaKeySelection is off, so a
    // second activation of the selected row deselects it), then the tab stop moves to the activated row.
    function activateRow(event: Event, row: TableRowModel): void {
        const element = (event.currentTarget as Element | null)?.closest<HTMLElement>('tr[data-selectable-row]');
        const focused = element?.parentElement?.querySelector<HTMLElement>('tr[data-selectable-row][tabindex="0"]');
        emit('row-click', row.original);
        if (props.selectionMode === 'single') {
            // A row inside a key range counts as selected too, as PrimeVue's isSelected searches an array selection.
            const selected = row.getIsSelected();
            setSingleSelection(selected ? null : [row.id]);
            if (selected) emit('row-unselect', row.original);
            else emit('row-select', row.original);
        }
        if (focused && element) {
            focused.tabIndex = -1;
            element.tabIndex = 0;
        }
    }

    function onRowClick(event: MouseEvent, row: TableRowModel): void {
        if (isClickable(event.target)) return;
        if (props.subRowsKey) onTreeRowActivate(event.currentTarget as HTMLElement, props.selectable);
        activateRow(event, row);
    }

    function onRowKeydown(event: KeyboardEvent, row: TableRowModel): void {
        if (props.subRowsKey) {
            onTreeRowKeydown(event, { depth: row.depth, expanded: row.getIsExpanded(), checkable: props.selectable, toggleChecked: () => row.toggleSelected(!row.getIsSelected()) });
        } else if (props.selectionMode) {
            // PrimeVue's handlers read the selection prop, which its own emits do not change until the next render.
            const before = singleSelection.value;
            const rows = pageRows.value;
            const rowIndex = rows.indexOf(row);
            const ids = rows.map((candidate) => candidate.id);
            onSelectionRowKeydown(event, {
                rowIndex,
                pageLength: rows.length,
                activate: (index) => activateRow(event, rows[index]!),
                shiftSpace: () => {
                    const next = shiftSpaceSelection(before, ids, rowIndex);
                    if (next !== undefined) setSingleSelection(next);
                },
                selectSlice: (start, end) => setSingleSelection(ids.slice(start, end))
            });
        }
    }

    // meta.sortable false hides the control but leaves TanStack sorting on, so initialSorting can still order rows.
    function isSortable(column: Column<DataTableFeatures, TData>): boolean {
        return column.getCanSort() && (column.columnDef.meta as DataTableColumnMeta | undefined)?.sortable !== false;
    }

    function ariaSort(column: Column<DataTableFeatures, TData>): 'ascending' | 'descending' | 'none' | undefined {
        if (!isSortable(column)) return undefined;
        const sorted = column.getIsSorted();
        return sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none';
    }

    // PrimeVue's single sort mode: a sorted column flips, any other starts ascending and replaces it.
    function toggleSort(column: Column<DataTableFeatures, TData>): void {
        column.toggleSorting(column.getIsSorted() === 'asc');
    }

    // PrimeVue sorts from a click anywhere in a sortable header cell except the filter button or another control.
    function onHeaderClick(event: MouseEvent, column: Column<DataTableFeatures, TData>): void {
        if (isSortable(column) && !isClickable(event.target)) toggleSort(column);
    }

    // Only a key on the cell itself sorts: preventing Enter or Space bubbling from the filter button would stop
    // the button opening its menu.
    function onHeaderKeydown(event: KeyboardEvent, column: Column<DataTableFeatures, TData>): void {
        if (event.target !== event.currentTarget || !isSortable(column)) return;
        if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
            toggleSort(column);
            event.preventDefault();
        }
    }

    function filterOf(column: Column<DataTableFeatures, TData>): DataTableColumnMeta['filter'] | undefined {
        return (column.columnDef.meta as DataTableColumnMeta | undefined)?.filter;
    }

    function headerLabel(header: Header<DataTableFeatures, TData, unknown>): string {
        return typeof header.column.columnDef.header === 'string' ? header.column.columnDef.header : header.column.id;
    }

    // The checkbox column is always pinned first so it stays visible beside left-frozen columns, but on its
    // own it must not turn sticky: that would paint bg-card over the row's hover and selected backgrounds.
    function pinnedSide(column: Column<DataTableFeatures, TData>): 'left' | 'right' | undefined {
        if (!hasFrozen.value) return undefined;
        const pinned = column.getIsPinned();
        return pinned === 'start' ? 'left' : pinned === 'end' ? 'right' : undefined;
    }

    function pinStyle(column: Column<DataTableFeatures, TData>): Record<string, string> | undefined {
        if (!hasFrozen.value) return undefined;
        const side = pinnedSide(column);
        if (side === 'left') return { left: `${column.getStart('start')}px`, minWidth: `${column.getSize()}px` };
        if (side === 'right') return { right: `${column.getAfter('end')}px`, minWidth: `${column.getSize()}px` };
        return { minWidth: `${column.getSize()}px` };
    }

    function clearFilters(): void {
        table.resetColumnFilters();
        globalFilter.value = '';
    }

    function expandAll(): void {
        table.toggleAllRowsExpanded(true);
    }

    function collapseAll(): void {
        table.toggleAllRowsExpanded(false);
    }

    defineExpose({
        table,
        // Group rows borrow their first leaf's original, so they are dropped to keep an export free of duplicates.
        visibleRows: (): TData[] =>
            table
                .getPrePaginatedRowModel()
                .rows.filter((row) => !row.getIsGrouped())
                .map((row) => row.original),
        selectedRows: (): TData[] => table.getSelectedRowModel().flatRows.map((row) => row.original),
        clearFilters,
        expandAll,
        collapseAll
    });
</script>

<template>
    <div :class="cn('relative flex flex-col', props.class)" data-slot="data-table" :data-gridlines="props.showGridlines || undefined" :data-row-hover="props.rowHover || undefined">
        <!-- PrimeVue's loading mask covers the whole root, header and paginator included, over rows that stay
             rendered. It sits above the sticky header (z-20). The background is an interim tint until Plan 4c
             sets the preset's mask colour. -->
        <div v-if="props.loading" class="absolute inset-0 z-30 flex items-center justify-center bg-background/50" data-slot="data-table-mask">
            <slot name="loading"><IconSpinner class="size-8 animate-spin" data-slot="data-table-loading-icon" /></slot>
        </div>
        <div v-if="$slots.header" class="mb-4"><slot name="header" /></div>
        <!-- The vendored Table wraps its <table> in an overflow-x-auto container; that overflow is reset here so
             this div is the one scroll container both the sticky header and the frozen cells stick to. -->
        <div
            ref="scroller"
            data-slot="data-table-scroller"
            :class="
                cn('overflow-auto rounded-lg border [&_[data-slot=table-container]]:overflow-visible', props.showGridlines && '[&_td]:border [&_th]:border', props.scrollHeight && '[&_thead]:sticky [&_thead]:top-0 [&_thead]:z-20 [&_thead]:bg-card')
            "
            :style="props.scrollHeight ? { maxHeight: props.scrollHeight } : undefined"
        >
            <Table>
                <TableHeader>
                    <TableRow v-for="headerGroup in table.getHeaderGroups()" :key="headerGroup.id" class="hover:bg-transparent">
                        <TableHead
                            v-for="header in headerGroup.headers"
                            :key="header.id"
                            :class="cn(pinnedSide(header.column) && 'sticky z-10 bg-card', isSortable(header.column) && 'cursor-pointer select-none', (header.column.columnDef.meta as DataTableColumnMeta | undefined)?.headerClass)"
                            :data-pinned="pinnedSide(header.column)"
                            :style="pinStyle(header.column)"
                            :tabindex="isSortable(header.column) ? 0 : undefined"
                            :aria-sort="ariaSort(header.column)"
                            @click="onHeaderClick($event, header.column)"
                            @keydown="onHeaderKeydown($event, header.column)"
                        >
                            <div v-if="!header.isPlaceholder" class="flex items-center gap-1">
                                <FlexRender :header="header" />
                                <span v-if="isSortable(header.column)" class="inline-flex" data-slot="data-table-sort">
                                    <IconArrowUp v-if="header.column.getIsSorted() === 'asc'" class="size-4" />
                                    <IconArrowDown v-else-if="header.column.getIsSorted() === 'desc'" class="size-4" />
                                    <IconSort v-else class="size-4 opacity-50" />
                                </span>
                                <DataTableFilterMenu v-if="filterOf(header.column)" :column="header.column" :filter="filterOf(header.column)!" :label="headerLabel(header)" @apply="resetPage">
                                    <template v-if="slots[`filter-${header.column.id}`]" #default="scope">
                                        <slot :name="`filter-${header.column.id}`" v-bind="scope" />
                                    </template>
                                    <template v-if="slots[`filter-clear-${header.column.id}`]" #clear="scope">
                                        <slot :name="`filter-clear-${header.column.id}`" v-bind="scope" />
                                    </template>
                                    <template v-if="slots[`filter-apply-${header.column.id}`]" #apply="scope">
                                        <slot :name="`filter-apply-${header.column.id}`" v-bind="scope" />
                                    </template>
                                </DataTableFilterMenu>
                            </div>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <!-- PrimeVue's empty row renders the #empty template and nothing else, so with no slot it is blank. -->
                    <TableRow v-if="table.getRowModel().rows.length === 0" :class="rowHoverClass('hover:bg-transparent')" data-slot="data-table-empty">
                        <TableCell :colspan="visibleColumnCount"><slot name="empty" /></TableCell>
                    </TableRow>
                    <template v-else>
                        <template v-for="(section, index) in sections" :key="index">
                            <TableRow
                                v-if="section.header"
                                :class="cn('bg-muted/50 font-semibold', stickyGroupHeaders ? cn('sticky z-10 bg-card', rowHoverClass('hover:bg-card')) : rowHoverClass('hover:bg-muted/50'))"
                                :style="groupHeaderTop ? { top: groupHeaderTop } : undefined"
                                data-slot="data-table-group-header"
                            >
                                <TableCell :colspan="visibleColumnCount">
                                    <slot name="groupHeader" v-bind="section.header">{{ section.header.value }}</slot>
                                </TableCell>
                            </TableRow>
                            <template v-for="row in section.rows" :key="row.id">
                                <!-- Selected rows keep their background on hover: the data-state variant outranks hover. -->
                                <TableRow
                                    :class="cn('group/row', rowHoverClass('hover:bg-transparent'), props.selectionMode && 'cursor-pointer')"
                                    :data-state="row.getIsSelected() ? 'selected' : undefined"
                                    :data-depth="row.depth"
                                    :data-selectable-row="props.selectionMode ? true : undefined"
                                    :aria-selected="props.selectionMode ? row.getIsSelected() : undefined"
                                    :tabindex="rowTabindex(row)"
                                    v-bind="treeRowAttrs(row)"
                                    @click="onRowClick($event, row)"
                                    @keydown="onRowKeydown($event, row)"
                                >
                                    <TableCell
                                        v-for="(cell, cellIndex) in row.getVisibleCells()"
                                        :key="cell.id"
                                        :class="cn(pinnedSide(cell.column) && 'sticky z-10 bg-card', pinnedSide(cell.column) && hoverable && 'group-hover/row:bg-accent', (cell.column.columnDef.meta as DataTableColumnMeta | undefined)?.class)"
                                        :data-pinned="pinnedSide(cell.column)"
                                        :style="{ ...pinStyle(cell.column), ...(cellIndex === treeCellIndex && props.subRowsKey && row.depth > 0 ? { paddingLeft: `${row.depth * 1.5 + 0.5}rem` } : undefined) }"
                                    >
                                        <span v-if="props.subRowsKey && cellIndex === treeCellIndex && row.getCanExpand()" class="inline-flex items-center gap-1">
                                            <DataTableRowToggle :expanded="row.getIsExpanded()" @toggle="row.toggleExpanded()" />
                                            <FlexRender :cell="cell" />
                                        </span>
                                        <FlexRender v-else :cell="cell" />
                                    </TableCell>
                                </TableRow>
                                <TableRow v-if="props.expandable && row.getIsExpanded()" :key="`${row.id}-expansion`" :class="rowHoverClass('hover:bg-transparent')" data-slot="data-table-expansion">
                                    <TableCell :colspan="visibleColumnCount" class="bg-muted/30 p-0"><slot name="expansion" :row="row.original" /></TableCell>
                                </TableRow>
                            </template>
                            <TableRow v-if="section.header && slots.groupFooter" :class="cn('bg-muted/30 font-semibold', rowHoverClass('hover:bg-muted/30'))" data-slot="data-table-group-footer">
                                <TableCell :colspan="visibleColumnCount"><slot name="groupFooter" v-bind="section.header" /></TableCell>
                            </TableRow>
                        </template>
                    </template>
                </TableBody>
            </Table>
        </div>
        <Paginator
            v-if="props.paginator"
            :page="pagination.pageIndex"
            :page-size="pagination.pageSize"
            :page-count="table.getPageCount()"
            :total="totalRows"
            :page-size-options="props.pageSizeOptions"
            :report-template="props.reportTemplate"
            @update:page="table.setPageIndex($event)"
            @update:page-size="table.setPageSize($event)"
        />
    </div>
</template>
