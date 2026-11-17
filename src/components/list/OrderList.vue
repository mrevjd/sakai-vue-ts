<script setup lang="ts" generic="T extends Record<string, unknown>">
    import { computed, ref } from 'vue';
    import { Button } from '@/components/ui/button';
    import { IconAngleDoubleDown, IconAngleDoubleUp, IconAngleDown, IconAngleUp } from '@/components/icons';
    import { useBreakpointQuery } from '@/components/menu/useMenuState';
    import { cn } from '@/lib/utils';
    import ListItems from './ListItems.vue';
    import { moveBottom, moveDown, moveTop, moveUp } from './moves';

    const props = withDefaults(
        defineProps<{
            dataKey: keyof T & string;
            metaKeySelection?: boolean;
            responsive?: boolean;
            breakpoint?: string;
            scrollHeight?: string;
            class?: string;
        }>(),
        { metaKeySelection: false, responsive: true, breakpoint: '960px', scrollHeight: '14rem', class: undefined }
    );
    // PrimeVue's OrderList modelValue defaults to null, and a null list renders as an empty one.
    const model = defineModel<T[] | null>({ default: null });

    const keyOf = (item: T): string => String(item[props.dataKey]);
    const selection = ref<string[]>([]);
    // PrimeVue's responsive style: `(max-width: breakpoint)` turns the root into a column and the controls into a row.
    const belowBreakpoint = useBreakpointQuery(() => props.breakpoint);
    const stacked = computed(() => props.responsive && belowBreakpoint.value);
    const moveDisabled = computed(() => selection.value.length === 0);

    function apply(mover: (items: T[], selectedKeys: string[], key: (item: T) => string) => T[]): void {
        if (!model.value) return;
        const next = mover(model.value, selection.value, keyOf);
        if (next !== model.value) model.value = next;
    }
</script>

<template>
    <div :class="cn('flex gap-4', stacked ? 'flex-col' : 'flex-row', props.class)" data-slot="order-list">
        <div :class="cn('flex justify-center gap-2', stacked ? 'flex-row' : 'flex-col')" data-slot="order-list-controls">
            <Button variant="secondary" size="icon" aria-label="Move Up" :disabled="moveDisabled" @click="apply(moveUp)"><IconAngleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Top" :disabled="moveDisabled" @click="apply(moveTop)"><IconAngleDoubleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Down" :disabled="moveDisabled" @click="apply(moveDown)"><IconAngleDown /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Bottom" :disabled="moveDisabled" @click="apply(moveBottom)"><IconAngleDoubleDown /></Button>
        </div>
        <ListItems v-model:selected="selection" class="flex-auto" :items="model" :key-of="keyOf" :meta-key-selection="props.metaKeySelection" :scroll-height="props.scrollHeight" label="Order list">
            <template v-if="$slots.header" #header><slot name="header" /></template>
            <template #option="scope"><slot name="option" v-bind="scope" /></template>
        </ListItems>
    </div>
</template>
