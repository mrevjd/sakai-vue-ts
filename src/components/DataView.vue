<script setup lang="ts" generic="T extends Record<string, unknown>">
    import { computed, ref, watch } from 'vue';
    import Paginator, { type PaginatorPageState } from '@/components/Paginator.vue';
    import { cn } from '@/lib/utils';
    import { compareField, localeComparator, resolveFieldData, type FieldAccessor } from '@/utils/fieldSort';

    // PrimeVue's DataView props and defaults (BaseDataView.vue), except `rows`: see validPageSize below.
    const props = withDefaults(
        defineProps<{
            // PrimeVue's value defaults to null and a null or undefined list renders as empty.
            value?: T[] | null;
            layout?: 'list' | 'grid';
            // A field name, a dotted path into nested objects, or a function of the item, as PrimeVue accepts.
            sortField?: FieldAccessor<T> | null;
            // Null leaves the order alone even with a sortField, because PrimeVue multiplies by it.
            sortOrder?: number | null;
            paginator?: boolean;
            paginatorPosition?: 'top' | 'bottom' | 'both';
            alwaysShowPaginator?: boolean;
            paginatorTemplate?: string;
            pageLinkSize?: number;
            rows?: number;
            first?: number;
            // Overrides value.length as the record count, for lazy paging where value holds one page.
            totalRecords?: number;
            // The consumer pages the data itself: value is shown as the current page instead of being sliced.
            lazy?: boolean;
            rowsPerPageOptions?: number[];
            currentPageReportTemplate?: string;
            // Declared so it is not passed through as an attribute; PrimeVue's DataView defines it but no slot reads it.
            dataKey?: string;
            class?: string;
        }>(),
        {
            value: null,
            layout: 'list',
            sortField: null,
            sortOrder: null,
            paginator: false,
            paginatorPosition: 'bottom',
            alwaysShowPaginator: true,
            paginatorTemplate: 'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown',
            pageLinkSize: 5,
            rows: 10,
            first: 0,
            totalRecords: 0,
            lazy: false,
            rowsPerPageOptions: undefined,
            currentPageReportTemplate: '({currentPage} of {totalPages})',
            dataKey: undefined,
            class: undefined
        }
    );

    const emit = defineEmits<{ 'update:first': [first: number]; 'update:rows': [rows: number]; page: [state: PaginatorPageState] }>();

    // PrimeVue's rows default of 0 slices every page empty and makes the page count infinite, so the port keeps a
    // usable page size, as the Paginator select already guards the same way.
    const validPageSize = (rows: number): number => (Number.isFinite(rows) && rows > 0 ? rows : 10);

    const offset = ref(props.first);
    const pageSize = ref(validPageSize(props.rows));
    // PrimeVue copies first and rows from the props and resets the offset only when the sort changes; a new value
    // keeps the page, and the Paginator moves back to the last page if the new list ends before it.
    watch(
        () => props.first,
        (first) => (offset.value = first)
    );
    watch(
        () => props.rows,
        (rows) => (pageSize.value = validPageSize(rows))
    );
    watch([() => props.sortField, () => props.sortOrder], () => {
        offset.value = 0;
        emit('update:first', 0);
    });

    const empty = computed(() => !props.value || props.value.length === 0);
    const total = computed(() => props.totalRecords || props.value?.length || 0);

    const sorted = computed<T[]>(() => {
        const value = props.value ?? [];
        const field = props.sortField;
        if (!field || value.length === 0) return value;
        const comparer = localeComparator();
        return [...value].sort((a, b) => compareField(resolveFieldData(a, field), resolveFieldData(b, field), props.sortOrder, comparer));
    });

    const items = computed<T[]>(() => {
        if (!props.paginator) return sorted.value;
        const start = props.lazy ? 0 : offset.value;
        return sorted.value.slice(start, start + pageSize.value);
    });

    // PrimeVue's paginatorTop and paginatorBottom, written the same way.
    const paginatorTop = computed(() => props.paginator && props.paginatorPosition !== 'bottom');
    const paginatorBottom = computed(() => props.paginator && props.paginatorPosition !== 'top');

    const paginatorProps = computed(() => ({
        page: Math.floor(offset.value / pageSize.value),
        pageSize: pageSize.value,
        first: offset.value,
        pageCount: Math.ceil(total.value / pageSize.value),
        total: total.value,
        template: props.paginatorTemplate,
        pageLinkSize: props.pageLinkSize,
        pageSizeOptions: props.rowsPerPageOptions,
        reportTemplate: props.currentPageReportTemplate,
        alwaysShow: props.alwaysShowPaginator
    }));

    function onPage(state: PaginatorPageState): void {
        offset.value = state.first;
        pageSize.value = state.rows;
        emit('update:first', state.first);
        emit('update:rows', state.rows);
        emit('page', state);
    }
</script>

<template>
    <div :class="cn('flex flex-col', props.class)" data-slot="data-view" :data-layout="props.layout">
        <div v-if="$slots.header" class="mb-4" data-slot="data-view-header"><slot name="header" /></div>
        <Paginator v-if="paginatorTop" v-bind="paginatorProps" @page="onPage">
            <template v-if="$slots.paginatorcontainer" #container="slotProps"><slot name="paginatorcontainer" v-bind="slotProps" /></template>
            <template v-if="$slots.paginatorstart" #start><slot name="paginatorstart" /></template>
            <template v-if="$slots.paginatorend" #end><slot name="paginatorend" /></template>
        </Paginator>
        <div data-slot="data-view-content">
            <template v-if="!empty">
                <slot v-if="props.layout === 'list'" name="list" :items="items" />
                <slot v-else-if="props.layout === 'grid'" name="grid" :items="items" />
            </template>
            <!-- PrimeVue's locale.emptyMessage default; main.ts in the original set no locale override. -->
            <div v-else class="py-8 text-center text-muted-foreground" data-slot="data-view-empty"><slot name="empty" :layout="props.layout">No available options</slot></div>
        </div>
        <Paginator v-if="paginatorBottom" v-bind="paginatorProps" @page="onPage">
            <template v-if="$slots.paginatorcontainer" #container="slotProps"><slot name="paginatorcontainer" v-bind="slotProps" /></template>
            <template v-if="$slots.paginatorstart" #start><slot name="paginatorstart" /></template>
            <template v-if="$slots.paginatorend" #end><slot name="paginatorend" /></template>
        </Paginator>
        <div v-if="$slots.footer" class="mt-4" data-slot="data-view-footer"><slot name="footer" /></div>
    </div>
</template>
