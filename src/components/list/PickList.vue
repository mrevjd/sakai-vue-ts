<script setup lang="ts" generic="T extends Record<string, unknown>">
    import { computed, ref } from 'vue';
    import { Button } from '@/components/ui/button';
    import { IconAngleDoubleDown, IconAngleDoubleLeft, IconAngleDoubleRight, IconAngleDoubleUp, IconAngleDown, IconAngleLeft, IconAngleRight, IconAngleUp } from '@/components/icons';
    import { useBreakpointQuery } from '@/components/menu/useMenuState';
    import { cn } from '@/lib/utils';
    import ListItems from './ListItems.vue';
    import { moveBottom, moveDownSorted, moveTop, moveUpSorted, transfer, transferAll } from './moves';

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
    // A null model (ListDoc's value before its products load) renders two empty lists, as PrimeVue's sourceList and
    // targetList computeds turn it into null options.
    const model = defineModel<[T[], T[]] | null>({ default: () => [[], []] });

    const keyOf = (item: T): string => String(item[props.dataKey]);
    const selection = ref<[string[], string[]]>([[], []]);
    const sourceList = computed(() => model.value?.[0] ?? null);
    const targetList = computed(() => model.value?.[1] ?? null);
    // PickList's viewChanged: the same `(max-width: breakpoint)` query stacks the layout and swaps the transfer icons.
    const belowBreakpoint = useBreakpointQuery(() => props.breakpoint);
    const stacked = computed(() => props.responsive && belowBreakpoint.value);

    const moveDisabled = (side: 0 | 1) => selection.value[side].length === 0;
    const moveAllDisabled = (list: T[] | null) => !list || list.length === 0;
    const controlsClass = computed(() => cn('flex justify-center gap-2', stacked.value ? 'flex-row' : 'flex-col'));

    function select(side: 0 | 1, keys: string[]): void {
        selection.value = side === 0 ? [keys, selection.value[1]] : [selection.value[0], keys];
    }

    type Mover = (items: T[], selectedKeys: string[], key: (item: T) => string) => T[];

    function reorder(side: 0 | 1, mover: Mover): void {
        if (!model.value) return;
        const next = mover(model.value[side], selection.value[side], keyOf);
        if (next === model.value[side]) return;
        model.value = side === 0 ? [next, model.value[1]] : [model.value[0], next];
    }

    // A single move clears only the moved-from list's selection; a move-all clears both (`d_selection = [[], []]`).
    function moveToTarget(): void {
        if (!model.value) return;
        const result = transfer(model.value[0], model.value[1], selection.value[0], keyOf);
        if (result.from !== model.value[0]) model.value = [result.from, result.to];
        select(0, []);
    }

    function moveAllToTarget(): void {
        if (!model.value) return;
        const result = transferAll(model.value[0], model.value[1]);
        if (result.from !== model.value[0]) model.value = [result.from, result.to];
        selection.value = [[], []];
    }

    function moveToSource(): void {
        if (!model.value) return;
        const result = transfer(model.value[1], model.value[0], selection.value[1], keyOf);
        if (result.from !== model.value[1]) model.value = [result.to, result.from];
        select(1, []);
    }

    function moveAllToSource(): void {
        if (!model.value) return;
        const result = transferAll(model.value[1], model.value[0]);
        if (result.from !== model.value[1]) model.value = [result.to, result.from];
        selection.value = [[], []];
    }
</script>

<template>
    <div :class="cn('flex gap-4', stacked ? 'flex-col' : 'flex-row', props.class)" data-slot="pick-list">
        <div :class="controlsClass" data-slot="pick-list-source-controls">
            <Button variant="secondary" size="icon" aria-label="Move Up" :disabled="moveDisabled(0)" @click="reorder(0, moveUpSorted)"><IconAngleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Top" :disabled="moveDisabled(0)" @click="reorder(0, moveTop)"><IconAngleDoubleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Down" :disabled="moveDisabled(0)" @click="reorder(0, moveDownSorted)"><IconAngleDown /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Bottom" :disabled="moveDisabled(0)" @click="reorder(0, moveBottom)"><IconAngleDoubleDown /></Button>
        </div>
        <div class="flex-[1_1_50%]">
            <ListItems
                class="h-full"
                :items="sourceList"
                :key-of="keyOf"
                :selected="selection[0]"
                :meta-key-selection="props.metaKeySelection"
                :scroll-height="props.scrollHeight"
                :tabindex="sourceList && sourceList.length > 0 ? 0 : -1"
                label="Source"
                @update:selected="select(0, $event)"
                @item-dblclick="moveToTarget()"
            >
                <template v-if="$slots.sourceheader" #header><slot name="sourceheader" /></template>
                <template #option="scope"><slot name="option" v-bind="scope" /></template>
            </ListItems>
        </div>
        <div :class="controlsClass" data-slot="pick-list-transfer-controls">
            <Button variant="secondary" size="icon" aria-label="Move to Target" :disabled="moveDisabled(0)" @click="moveToTarget()"><IconAngleDown v-if="stacked" /><IconAngleRight v-else /></Button>
            <Button variant="secondary" size="icon" aria-label="Move All to Target" :disabled="moveAllDisabled(sourceList)" @click="moveAllToTarget()"><IconAngleDoubleDown v-if="stacked" /><IconAngleDoubleRight v-else /></Button>
            <Button variant="secondary" size="icon" aria-label="Move to Source" :disabled="moveDisabled(1)" @click="moveToSource()"><IconAngleUp v-if="stacked" /><IconAngleLeft v-else /></Button>
            <Button variant="secondary" size="icon" aria-label="Move All to Source" :disabled="moveAllDisabled(targetList)" @click="moveAllToSource()"><IconAngleDoubleUp v-if="stacked" /><IconAngleDoubleLeft v-else /></Button>
        </div>
        <div class="flex-[1_1_50%]">
            <ListItems
                class="h-full"
                :items="targetList"
                :key-of="keyOf"
                :selected="selection[1]"
                :meta-key-selection="props.metaKeySelection"
                :scroll-height="props.scrollHeight"
                :tabindex="targetList && targetList.length > 0 ? 0 : -1"
                label="Target"
                @update:selected="select(1, $event)"
                @item-dblclick="moveToSource()"
            >
                <template v-if="$slots.targetheader" #header><slot name="targetheader" /></template>
                <template #option="scope"><slot name="option" v-bind="scope" /></template>
            </ListItems>
        </div>
        <div :class="controlsClass" data-slot="pick-list-target-controls">
            <Button variant="secondary" size="icon" aria-label="Move Up" :disabled="moveDisabled(1)" @click="reorder(1, moveUpSorted)"><IconAngleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Top" :disabled="moveDisabled(1)" @click="reorder(1, moveTop)"><IconAngleDoubleUp /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Down" :disabled="moveDisabled(1)" @click="reorder(1, moveDownSorted)"><IconAngleDown /></Button>
            <Button variant="secondary" size="icon" aria-label="Move Bottom" :disabled="moveDisabled(1)" @click="reorder(1, moveBottom)"><IconAngleDoubleDown /></Button>
        </div>
    </div>
</template>
