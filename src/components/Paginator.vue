<script setup lang="ts">
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { IconAngleDoubleLeft, IconAngleDoubleRight, IconAngleLeft, IconAngleRight } from '@/components/icons';

    export interface PaginatorPageState {
        page: number;
        first: number;
        rows: number;
        pageCount: number;
    }

    const props = withDefaults(
        defineProps<{
            pageCount: number;
            total: number;
            // PrimeVue renders RowsPerPageDropdown only when options are given and CurrentPageReport only when the
            // template names it, so both are off unless a page asks for them (Crud does).
            pageSizeOptions?: number[];
            reportTemplate?: string;
            // PrimeVue's `template`: space-separated part names, rendered in that order. Without one the paginator
            // keeps its links-only layout, with the report and select added when asked for above.
            template?: string;
            pageLinkSize?: number;
            // PrimeVue's `alwaysShow`: false hides the whole paginator while there is at most one page.
            alwaysShow?: boolean;
            // The first row's offset when a caller pages by offset (DataView's v-model:first) and it need not sit on
            // a page boundary; the report and a rows-per-page change count from it, as PrimeVue's d_first does.
            first?: number;
        }>(),
        { pageSizeOptions: undefined, reportTemplate: undefined, template: undefined, pageLinkSize: 5, alwaysShow: true, first: undefined }
    );

    const emit = defineEmits<{ page: [state: PaginatorPageState] }>();

    const page = defineModel<number>('page', { default: 0 });
    const pageSize = defineModel<number>('pageSize', { default: 10 });

    defineSlots<{
        start?: (props: { state: { page: number; first: number; rows: number } }) => unknown;
        end?: (props: { state: { page: number; first: number; rows: number } }) => unknown;
        container?: (props: {
            first: number;
            last: number;
            rows: number;
            page: number;
            pageCount: number;
            pageLinks: number[];
            totalRecords: number;
            firstPageCallback: (event?: Event) => void;
            lastPageCallback: (event?: Event) => void;
            prevPageCallback: (event?: Event) => void;
            nextPageCallback: (event?: Event) => void;
            rowChangeCallback: (rows: number) => void;
            changePageCallback: (page: number) => void;
        }) => unknown;
    }>();

    const firstRow = computed(() => props.first ?? page.value * pageSize.value);
    const empty = computed(() => props.pageCount === 0);

    const parts = computed<string[]>(() => {
        if (props.template) return props.template.split(' ').map((part) => part.trim());
        return ['FirstPageLink', 'PrevPageLink', 'PageLinks', 'NextPageLink', 'LastPageLink', ...(props.reportTemplate ? ['CurrentPageReport'] : []), 'RowsPerPageDropdown'];
    });

    const report = computed(() => {
        const template = props.reportTemplate ?? '({currentPage} of {totalPages})';
        const first = props.pageCount > 0 ? firstRow.value + 1 : 0;
        const last = Math.min(firstRow.value + pageSize.value, props.total);
        const currentPage = props.pageCount > 0 ? page.value + 1 : 0;
        // Same placeholders, order and first-match-only String.replace as PrimeVue's CurrentPageReport.
        return template
            .replace('{currentPage}', String(currentPage))
            .replace('{totalPages}', String(props.pageCount))
            .replace('{first}', String(first))
            .replace('{last}', String(last))
            .replace('{rows}', String(pageSize.value))
            .replace('{totalRecords}', String(props.total));
    });

    // PrimeVue's calculatePageLinkBoundaries: centre the current page, then pull the window back from the last page.
    const pageLinks = computed(() => {
        const visible = Math.min(props.pageLinkSize, props.pageCount);
        let start = Math.max(0, Math.ceil(page.value - visible / 2));
        const end = Math.min(props.pageCount - 1, start + visible - 1);
        start = Math.max(0, start - (props.pageLinkSize - (end - start + 1)));
        return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
    });

    const visible = computed(() => props.alwaysShow || pageLinks.value.length > 1);
    const canPrevious = computed(() => page.value > 0);
    const canNext = computed(() => page.value < props.pageCount - 1);
    const state = computed(() => ({ page: page.value, first: firstRow.value, rows: pageSize.value }));

    // PrimeVue's changePage: ignore a page that does not exist, otherwise report the new offset with the page event.
    function changePage(target: number, count = props.pageCount): void {
        if (target < 0 || target >= count) return;
        page.value = target;
        emit('page', { page: target, first: pageSize.value * target, rows: pageSize.value, pageCount: count });
    }

    // PrimeVue keeps the current first row in view rather than going back to page 1.
    function changeRows(value: unknown): void {
        const size = Number(value);
        if (!Number.isFinite(size) || size <= 0) return;
        const count = Math.ceil(props.total / size);
        const target = Math.floor(firstRow.value / size);
        if (target < 0 || target >= count) return;
        pageSize.value = size;
        changePage(target, count);
    }

    const toFirst = (event?: Event) => {
        if (canPrevious.value) changePage(0);
        event?.preventDefault();
    };
    const toPrevious = (event?: Event) => {
        changePage(page.value - 1);
        event?.preventDefault();
    };
    const toNext = (event?: Event) => {
        changePage(page.value + 1);
        event?.preventDefault();
    };
    const toLast = (event?: Event) => {
        if (canNext.value) changePage(props.pageCount - 1);
        event?.preventDefault();
    };

    // PrimeVue's Paginator moves to the last page when the current one no longer exists, but not when the count
    // drops to zero, so a list that empties keeps its offset for when records come back.
    watch(
        () => props.total,
        (total) => {
            if (page.value > 0 && total > 0 && firstRow.value >= total) changePage(props.pageCount - 1);
        }
    );

    // JumpToPageInput is PrimeVue's InputNumber, which commits a typed value on Enter or blur and steps on the arrows.
    const jumpText = ref(String(page.value + 1));
    watch(
        () => (props.pageCount > 0 ? page.value + 1 : 0),
        (current) => (jumpText.value = String(current)),
        { immediate: true }
    );
    function commitJump(value: number): void {
        const current = props.pageCount > 0 ? page.value + 1 : 0;
        if (!Number.isFinite(value) || value === current) return;
        jumpText.value = String(value);
        changePage(value - 1);
    }
    function onJumpKeydown(event: KeyboardEvent): void {
        const typed = Number.parseInt(jumpText.value, 10);
        if (event.key === 'Enter' || event.key === 'NumpadEnter') commitJump(typed);
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            commitJump((Number.isFinite(typed) ? typed : 0) + (event.key === 'ArrowUp' ? 1 : -1));
        }
    }
</script>

<template>
    <div v-if="visible" class="flex flex-wrap items-center justify-center gap-1 pt-4" data-slot="paginator">
        <slot
            v-if="$slots.container"
            name="container"
            :first="firstRow + 1"
            :last="Math.min(firstRow + pageSize, props.total)"
            :rows="pageSize"
            :page="page"
            :page-count="props.pageCount"
            :page-links="pageLinks.map((link) => link + 1)"
            :total-records="props.total"
            :first-page-callback="toFirst"
            :last-page-callback="toLast"
            :prev-page-callback="toPrevious"
            :next-page-callback="toNext"
            :row-change-callback="changeRows"
            :change-page-callback="changePage"
        />
        <template v-else>
            <div v-if="$slots.start" data-slot="paginator-start"><slot name="start" :state="state" /></div>
            <template v-for="part in parts" :key="part">
                <Button v-if="part === 'FirstPageLink'" variant="ghost" size="icon-sm" aria-label="First page" :disabled="!canPrevious || empty" @click="toFirst"><IconAngleDoubleLeft /></Button>
                <Button v-else-if="part === 'PrevPageLink'" variant="ghost" size="icon-sm" aria-label="Previous page" :disabled="!canPrevious || empty" @click="toPrevious"><IconAngleLeft /></Button>
                <template v-else-if="part === 'PageLinks'">
                    <Button v-for="link in pageLinks" :key="link" :variant="link === page ? 'default' : 'ghost'" size="icon-sm" :aria-label="`Page ${link + 1}`" :aria-current="link === page ? 'page' : undefined" @click="changePage(link)">{{
                        link + 1
                    }}</Button>
                </template>
                <Button v-else-if="part === 'NextPageLink'" variant="ghost" size="icon-sm" aria-label="Next page" :disabled="!canNext || empty" @click="toNext"><IconAngleRight /></Button>
                <Button v-else-if="part === 'LastPageLink'" variant="ghost" size="icon-sm" aria-label="Last page" :disabled="!canNext || empty" @click="toLast"><IconAngleDoubleRight /></Button>
                <span v-else-if="part === 'CurrentPageReport'" class="px-2 text-sm text-muted-foreground" aria-live="polite" data-testid="data-table-report">{{ report }}</span>
                <Select v-else-if="part === 'RowsPerPageDropdown' && props.pageSizeOptions?.length" :model-value="String(pageSize)" :disabled="empty" @update:model-value="changeRows">
                    <SelectTrigger class="w-20" aria-label="Rows per page"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem v-for="size in props.pageSizeOptions" :key="size" :value="String(size)">{{ size }}</SelectItem>
                    </SelectContent>
                </Select>
                <Select v-else-if="part === 'JumpToPageDropdown'" :model-value="String(page)" :disabled="empty" @update:model-value="changePage(Number($event))">
                    <SelectTrigger class="w-20" aria-label="Jump to page dropdown"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem v-for="index in props.pageCount" :key="index" :value="String(index - 1)">{{ index }}</SelectItem>
                    </SelectContent>
                </Select>
                <Input v-else-if="part === 'JumpToPageInput'" v-model="jumpText" class="w-16" inputmode="numeric" aria-label="Jump to page input" :disabled="empty" @keydown="onJumpKeydown" @blur="commitJump(Number.parseInt(jumpText, 10))" />
            </template>
            <div v-if="$slots.end" data-slot="paginator-end"><slot name="end" :state="state" /></div>
        </template>
    </div>
</template>
