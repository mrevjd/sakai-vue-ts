<script setup lang="ts" generic="TData extends Record<string, unknown>">
    import type { Column } from '@tanstack/vue-table';
    import { unrefElement } from '@vueuse/core';
    import { computed, ref, useTemplateRef } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { IconFilter, IconPlus, IconTrash } from '@/components/icons';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import type { DataTableFeatures } from './features';
    import { matchModesOf, type FilterDrafts } from './filterDrafts';
    import { MATCH_MODE_LABELS, isBlank, type ColumnFilterValue, type DataTableColumnFilter, type FilterOperator, type MatchMode } from './filters';

    const props = defineProps<{
        column: Column<DataTableFeatures, TData>;
        filter: DataTableColumnFilter;
        label: string;
        /** The table's drafts, shared by every menu as PrimeVue's d_filters is. */
        drafts: FilterDrafts;
    }>();
    // PrimeVue's filter-apply, which Clear also raises; the table returns to the first page on it.
    const emit = defineEmits<{ apply: [] }>();

    const modes = computed<MatchMode[]>(() => matchModesOf(props.filter));
    const showModes = computed(() => props.filter.showMatchModes !== false && modes.value.length > 1);
    const multiRule = computed(() => props.filter.operator !== undefined);
    const maxConstraints = computed(() => props.filter.maxConstraints ?? 2);

    // The draft is the table's, not the menu's, so closing the menu keeps it, as PrimeVue's menu display does.
    const open = ref(false);
    const trigger = useTemplateRef('trigger');
    useHideOnScrollOrResize(
        () => unrefElement(trigger),
        open,
        () => (open.value = false)
    );
    const id = computed(() => props.column.id);
    const draft = computed(() => props.drafts.get(id.value));

    function setValue(index: number, value: unknown): void {
        props.drafts.setValue(id.value, index, value);
    }

    function setMatchMode(index: number, mode: MatchMode): void {
        props.drafts.setMatchMode(id.value, index, mode);
    }

    function apply(): void {
        props.drafts.apply();
        emit('apply');
        open.value = false;
    }

    function clear(): void {
        props.drafts.clear(id.value);
        emit('apply');
        open.value = false;
    }

    function onInput(index: number, event: Event): void {
        const raw = (event.target as HTMLInputElement).value;
        // Emptied, PrimeVue's InputNumber models null and InputText models '', and the two filter differently.
        setValue(index, props.filter.type === 'numeric' ? (raw === '' ? undefined : Number(raw)) : raw);
    }

    // PrimeVue lights the filter icon from the applied filter's first rule alone.
    const active = computed(() => {
        const current = props.column.getFilterValue() as ColumnFilterValue | undefined;
        if (!current) return false;
        return 'constraints' in current ? !isBlank(current.constraints[0]?.value) : !isBlank(current.value);
    });
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <Button ref="trigger" variant="ghost" size="icon-xs" :class="cn(active && 'text-primary')" :aria-label="`Filter ${props.label}`" :data-active="active || undefined">
                <!-- PrimeVue swaps FilterIcon for FilterFillIcon on an active filter; filling the outline glyph draws it. -->
                <IconFilter :class="cn('size-3.5', active && 'fill-current')" />
            </Button>
        </PopoverTrigger>
        <PopoverContent align="start" class="flex w-64 flex-col gap-3" data-slot="data-table-filter-menu">
            <!-- PrimeVue's operator and match-mode pickers are its Select, so these use the Select used elsewhere. -->
            <Select v-if="multiRule" :model-value="draft.operator" @update:model-value="props.drafts.setOperator(id, $event as FilterOperator)">
                <SelectTrigger class="w-full" aria-label="Match operator"><SelectValue /></SelectTrigger>
                <SelectContent position="popper" align="start">
                    <SelectItem value="and">Match All</SelectItem>
                    <SelectItem value="or">Match Any</SelectItem>
                </SelectContent>
            </Select>
            <div v-for="(rule, index) in draft.rules" :key="index" :class="cn('flex flex-col gap-2', multiRule && 'border-b border-border pb-3')" data-slot="data-table-filter-rule">
                <Select v-if="showModes" :model-value="rule.matchMode" @update:model-value="setMatchMode(index, $event as MatchMode)">
                    <SelectTrigger class="w-full" :aria-label="`Match mode for rule ${index + 1}`"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper" align="start">
                        <SelectItem v-for="mode in modes" :key="mode" :value="mode">{{ MATCH_MODE_LABELS[mode] }}</SelectItem>
                    </SelectContent>
                </Select>
                <slot :index="index" :value="rule.value" :set-value="(value: unknown) => setValue(index, value)" :match-mode="rule.matchMode" :set-match-mode="(mode: MatchMode) => setMatchMode(index, mode)" :apply="apply" :clear="clear">
                    <Input
                        v-if="props.filter.type === 'text' || props.filter.type === 'numeric'"
                        :type="props.filter.type === 'numeric' ? 'number' : 'text'"
                        :model-value="(rule.value as string | number | undefined) ?? ''"
                        :placeholder="props.filter.placeholder ?? `Search by ${props.label.toLowerCase()}`"
                        data-slot="data-table-filter-value"
                        @input="onInput(index, $event)"
                    />
                </slot>
                <Button v-if="draft.rules.length > 1" variant="ghost" size="sm" class="self-start text-destructive" type="button" data-slot="data-table-filter-remove-rule" @click="props.drafts.removeRule(id, index)"><IconTrash />Remove Rule</Button>
            </div>
            <Button v-if="multiRule && draft.rules.length < maxConstraints" variant="ghost" size="sm" class="self-start text-sky-500" type="button" data-slot="data-table-filter-add-rule" @click="props.drafts.addRule(id)"><IconPlus />Add Rule</Button>
            <div class="flex justify-between gap-2">
                <slot name="clear" :clear="clear">
                    <Button variant="outline" size="sm" type="button" data-slot="data-table-filter-clear" @click="clear">Clear</Button>
                </slot>
                <slot name="apply" :apply="apply">
                    <Button size="sm" type="button" data-slot="data-table-filter-apply" @click="apply">Apply</Button>
                </slot>
            </div>
        </PopoverContent>
    </Popover>
</template>
