<script setup lang="ts" generic="TData extends Record<string, unknown>">
    import type { Header } from '@tanstack/vue-table';
    import { FlexRender } from '@tanstack/vue-table';
    import { computed, useSlots } from 'vue';
    import { IconArrowDown, IconArrowUp, IconSort } from '@/components/icons';
    import { TableHead } from '@/components/ui/table';
    import { cn } from '@/lib/utils';
    import DataTableFilterMenu from './DataTableFilterMenu.vue';
    import type { DataTableFeatures } from './features';
    import type { FilterDrafts } from './filterDrafts';
    import type { DataTableColumnMeta } from './filters';
    import { pinStyle, pinnedSide } from './pinning';
    import { isClickable } from './rowKeys';

    const props = defineProps<{
        header: Header<DataTableFeatures, TData, unknown>;
        hasFrozen: boolean;
        drafts: FilterDrafts;
    }>();
    // PrimeVue's filter-apply, raised by a menu's Apply or Clear.
    const emit = defineEmits<{ 'filter-apply': [] }>();
    // The table forwards its filter-<id>, filter-clear-<id> and filter-apply-<id> slots here unchanged.
    const slots = useSlots();

    const column = computed(() => props.header.column);
    const meta = computed(() => column.value.columnDef.meta as DataTableColumnMeta | undefined);
    const filter = computed(() => meta.value?.filter);
    const side = computed(() => pinnedSide(column.value, props.hasFrozen));
    const label = computed(() => (typeof column.value.columnDef.header === 'string' ? column.value.columnDef.header : column.value.id));

    // meta.sortable false hides the control but leaves TanStack sorting on, so initialSorting can still order rows.
    const sortable = computed(() => column.value.getCanSort() && meta.value?.sortable !== false);

    const ariaSort = computed<'ascending' | 'descending' | 'none' | undefined>(() => {
        if (!sortable.value) return undefined;
        const sorted = column.value.getIsSorted();
        return sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none';
    });

    // PrimeVue's single sort mode: a sorted column flips, any other starts ascending and replaces it.
    function toggleSort(): void {
        column.value.toggleSorting(column.value.getIsSorted() === 'asc');
    }

    // PrimeVue sorts from a click anywhere in a sortable header cell except the filter button or another control.
    function onClick(event: MouseEvent): void {
        if (sortable.value && !isClickable(event.target)) toggleSort();
    }

    // Only a key on the cell itself sorts: preventing Enter or Space bubbling from the filter button would stop
    // the button opening its menu.
    function onKeydown(event: KeyboardEvent): void {
        if (event.target !== event.currentTarget || !sortable.value) return;
        if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
            toggleSort();
            event.preventDefault();
        }
    }
</script>

<template>
    <TableHead
        :class="cn(side && 'sticky z-10 bg-card', sortable && 'cursor-pointer select-none', meta?.headerClass)"
        :data-pinned="side"
        :style="pinStyle(column, props.hasFrozen)"
        :tabindex="sortable ? 0 : undefined"
        :aria-sort="ariaSort"
        @click="onClick"
        @keydown="onKeydown"
    >
        <div v-if="!props.header.isPlaceholder" class="flex items-center gap-1">
            <FlexRender :header="props.header" />
            <span v-if="sortable" class="inline-flex" data-slot="data-table-sort">
                <IconArrowUp v-if="column.getIsSorted() === 'asc'" class="size-4" />
                <IconArrowDown v-else-if="column.getIsSorted() === 'desc'" class="size-4" />
                <IconSort v-else class="size-4 opacity-50" />
            </span>
            <!-- PrimeVue's menu filter sits at the far end of the header content (margin-inline-start: auto). -->
            <span v-if="filter" class="ms-auto inline-flex" data-slot="data-table-filter">
                <DataTableFilterMenu :column="column" :filter="filter" :label="label" :drafts="props.drafts" @apply="emit('filter-apply')">
                    <template v-if="slots[`filter-${column.id}`]" #default="scope">
                        <slot :name="`filter-${column.id}`" v-bind="scope" />
                    </template>
                    <template v-if="slots[`filter-clear-${column.id}`]" #clear="scope">
                        <slot :name="`filter-clear-${column.id}`" v-bind="scope" />
                    </template>
                    <template v-if="slots[`filter-apply-${column.id}`]" #apply="scope">
                        <slot :name="`filter-apply-${column.id}`" v-bind="scope" />
                    </template>
                </DataTableFilterMenu>
            </span>
        </div>
    </TableHead>
</template>
