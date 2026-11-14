<script setup lang="ts" generic="T extends Record<string, unknown>">
    import { computed, ref, watch } from 'vue';
    import Paginator from '@/components/Paginator.vue';
    import { cn } from '@/lib/utils';
    import { compareField, localeComparator, resolveFieldData, type FieldAccessor } from '@/utils/fieldSort';

    const props = withDefaults(
        defineProps<{
            // PrimeVue's value defaults to null and a null or undefined list renders as empty.
            value?: T[] | null;
            layout?: 'list' | 'grid';
            // A field name, a dotted path into nested objects, or a function of the item, as PrimeVue accepts.
            sortField?: FieldAccessor<T>;
            sortOrder?: 1 | -1;
            paginator?: boolean;
            rows?: number;
            rowsPerPageOptions?: number[];
            class?: string;
        }>(),
        { value: null, layout: 'list', sortField: undefined, sortOrder: 1, paginator: false, rows: 10, rowsPerPageOptions: undefined, class: undefined }
    );

    // A paginator cannot page by zero, and the Paginator select already guards the same way.
    const validPageSize = (rows: number): number => (Number.isFinite(rows) && rows > 0 ? rows : 10);

    const page = ref(0);
    const pageSize = ref(validPageSize(props.rows));
    watch(
        () => props.rows,
        (rows) => {
            pageSize.value = validPageSize(rows);
            page.value = 0;
        }
    );
    // A new value or sort resets to the first page, as PrimeVue does.
    watch([() => props.value, () => props.sortField, () => props.sortOrder], () => (page.value = 0));

    const sorted = computed<T[]>(() => {
        const value = props.value ?? [];
        const field = props.sortField;
        if (!field || value.length === 0) return value;
        const comparer = localeComparator();
        return [...value].sort((a, b) => compareField(resolveFieldData(a, field), resolveFieldData(b, field), props.sortOrder, comparer));
    });

    const pageCount = computed(() => Math.max(1, Math.ceil(sorted.value.length / pageSize.value)));
    const visible = computed<T[]>(() => (props.paginator ? sorted.value.slice(page.value * pageSize.value, (page.value + 1) * pageSize.value) : sorted.value));
</script>

<template>
    <div :class="cn('flex flex-col', props.class)" data-slot="data-view" :data-layout="props.layout">
        <div v-if="$slots.header" class="mb-4"><slot name="header" /></div>
        <!-- PrimeVue's locale.emptyMessage default; main.ts in the original set no locale override. -->
        <div v-if="visible.length === 0" class="py-8 text-center text-muted-foreground" data-slot="data-view-empty"><slot name="empty" :layout="props.layout">No available options</slot></div>
        <slot v-else-if="props.layout === 'grid'" name="grid" :items="visible" />
        <slot v-else name="list" :items="visible" />
        <Paginator v-if="props.paginator" v-model:page="page" v-model:page-size="pageSize" :page-count="pageCount" :total="sorted.length" :page-size-options="props.rowsPerPageOptions" />
        <div v-if="$slots.footer" class="mt-4"><slot name="footer" /></div>
    </div>
</template>
