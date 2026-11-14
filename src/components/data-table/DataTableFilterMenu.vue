<script setup lang="ts" generic="TData extends Record<string, unknown>">
    import type { Column } from '@tanstack/vue-table';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import { IconFilter, IconPlus, IconTrash } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import type { DataTableFeatures } from './features';
    import { DEFAULT_MATCH_MODES, MATCH_MODE_LABELS, hasRuleValue, isBlank, type ColumnFilterValue, type DataTableColumnFilter, type FilterOperator, type MatchMode, type MatchModeFilterValue } from './filters';

    const props = defineProps<{
        column: Column<DataTableFeatures, TData>;
        filter: DataTableColumnFilter;
        label: string;
    }>();
    // PrimeVue's filter-apply, which Clear also raises; the table returns to the first page on it.
    const emit = defineEmits<{ apply: [] }>();

    // An empty list would leave no draft mode at all, and Apply would then look up an undefined predicate.
    const modes = computed<MatchMode[]>(() => (props.filter.matchModes?.length ? props.filter.matchModes : DEFAULT_MATCH_MODES[props.filter.type]));
    const defaultMode = computed<MatchMode>(() => (props.filter.defaultMatchMode && modes.value.includes(props.filter.defaultMatchMode) ? props.filter.defaultMatchMode : modes.value[0]!));
    const showModes = computed(() => props.filter.showMatchModes !== false && modes.value.length > 1);
    const multiRule = computed(() => props.filter.operator !== undefined);
    const maxConstraints = computed(() => props.filter.maxConstraints ?? 2);

    // The draft lives here until Apply, matching PrimeVue's menu display where typing does not filter.
    const open = ref(false);
    const draftOperator = ref<FilterOperator>(props.filter.operator ?? 'and');
    const draftRules = ref<MatchModeFilterValue[]>([blankRule()]);

    function blankRule(): MatchModeFilterValue {
        return { matchMode: defaultMode.value, value: undefined };
    }

    function applied(): ColumnFilterValue | undefined {
        return props.column.getFilterValue() as ColumnFilterValue | undefined;
    }

    watch(open, (isOpen) => {
        if (!isOpen) return;
        const current = applied();
        if (current && 'constraints' in current) {
            draftOperator.value = current.operator;
            draftRules.value = current.constraints.map((rule) => ({ ...rule }));
        } else {
            draftOperator.value = props.filter.operator ?? 'and';
            draftRules.value = [current ? { ...current } : blankRule()];
        }
    });

    function setValue(index: number, value: unknown): void {
        draftRules.value[index]!.value = value;
    }

    function setMatchMode(index: number, mode: MatchMode): void {
        draftRules.value[index]!.matchMode = mode;
    }

    function addRule(): void {
        if (draftRules.value.length < maxConstraints.value) draftRules.value.push(blankRule());
    }

    function removeRule(index: number): void {
        if (draftRules.value.length > 1) draftRules.value.splice(index, 1);
    }

    function apply(): void {
        const rules = draftRules.value.map((rule) => ({ ...rule }));
        // Rules with no value are dropped before matching, so when all are untouched the column carries no filter.
        // An emptied text input leaves '', which stays: PrimeVue keeps it and Not equals then passes no row.
        if (!rules.some(hasRuleValue)) props.column.setFilterValue(undefined);
        else props.column.setFilterValue(multiRule.value ? { operator: draftOperator.value, constraints: rules } : rules[0]);
        emit('apply');
        open.value = false;
    }

    // PrimeVue's clearFilter: one blank rule on the default operator and match mode.
    function clear(): void {
        draftOperator.value = props.filter.operator ?? 'and';
        draftRules.value = [blankRule()];
        props.column.setFilterValue(undefined);
        emit('apply');
        open.value = false;
    }

    function onInput(index: number, event: Event): void {
        const raw = (event.target as HTMLInputElement).value;
        // Emptied, PrimeVue's InputNumber models null and InputText models '', and the two filter differently.
        setValue(index, props.filter.type === 'numeric' ? (raw === '' ? undefined : Number(raw)) : raw);
    }

    // PrimeVue lights the filter icon from the first rule alone.
    const active = computed(() => {
        const current = applied();
        if (!current) return false;
        return 'constraints' in current ? !isBlank(current.constraints[0]?.value) : !isBlank(current.value);
    });
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <Button variant="ghost" size="icon-xs" :class="cn(active && 'text-primary')" :aria-label="`Filter ${props.label}`" :data-active="active || undefined">
                <IconFilter class="size-3.5" />
            </Button>
        </PopoverTrigger>
        <PopoverContent align="start" class="flex w-64 flex-col gap-3" data-slot="data-table-filter-menu">
            <!-- PrimeVue's operator and match-mode pickers are its Select, so these use the Select used elsewhere. -->
            <Select v-if="multiRule" :model-value="draftOperator" @update:model-value="draftOperator = $event as FilterOperator">
                <SelectTrigger class="w-full" aria-label="Match operator"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="and">Match All</SelectItem>
                    <SelectItem value="or">Match Any</SelectItem>
                </SelectContent>
            </Select>
            <div v-for="(rule, index) in draftRules" :key="index" :class="cn('flex flex-col gap-2', multiRule && 'border-b border-border pb-3')" data-slot="data-table-filter-rule">
                <Select v-if="showModes" :model-value="rule.matchMode" @update:model-value="setMatchMode(index, $event as MatchMode)">
                    <SelectTrigger class="w-full" :aria-label="`Match mode for rule ${index + 1}`"><SelectValue /></SelectTrigger>
                    <SelectContent>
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
                <Button v-if="draftRules.length > 1" variant="ghost" size="sm" class="self-start text-destructive" type="button" data-slot="data-table-filter-remove-rule" @click="removeRule(index)"><IconTrash />Remove Rule</Button>
            </div>
            <Button v-if="multiRule && draftRules.length < maxConstraints" variant="ghost" size="sm" class="self-start text-sky-500" type="button" data-slot="data-table-filter-add-rule" @click="addRule"><IconPlus />Add Rule</Button>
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
