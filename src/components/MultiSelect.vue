<script setup lang="ts">
    import type { AcceptableValue } from 'reka-ui';
    import { computed, ref } from 'vue';
    import { Checkbox } from '@/components/ui/checkbox';
    import { Combobox, ComboboxAnchor, ComboboxEmpty, ComboboxGroup, ComboboxInput, ComboboxItem, ComboboxList, ComboboxTrigger } from '@/components/ui/combobox';
    import { IconAngleDown, IconTimes } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import { filterOptions, type OptionMatchMode } from '@/utils/filterOptions';
    import { optionLabel as labelOf, optionValue as valueOf, sameOption } from '@/utils/optionAccess';

    // `selectAll` is PrimeVue's: a controlled "everything is selected" state (null leaves it to the options), and the
    // header checkbox then emits selectall-change rather than changing the value. Whether the checkbox shows at all is
    // PrimeVue's showToggleAll.
    const props = withDefaults(
        defineProps<{
            options: unknown[];
            optionLabel?: string;
            optionValue?: string;
            placeholder?: string;
            filter?: boolean;
            filterPlaceholder?: string;
            filterMatchMode?: OptionMatchMode;
            filterFields?: string[];
            filterLocale?: string;
            resetFilterOnHide?: boolean;
            showToggleAll?: boolean;
            selectAll?: boolean | null;
            selectionLimit?: number | null;
            maxSelectedLabels?: number;
            scrollHeight?: string;
            display?: 'comma' | 'chip';
            disabled?: boolean;
            class?: string;
        }>(),
        {
            optionLabel: undefined,
            optionValue: undefined,
            placeholder: '',
            filter: false,
            filterPlaceholder: undefined,
            filterMatchMode: 'contains',
            filterFields: undefined,
            filterLocale: undefined,
            resetFilterOnHide: false,
            showToggleAll: true,
            selectAll: null,
            selectionLimit: null,
            maxSelectedLabels: undefined,
            scrollHeight: '14rem',
            display: 'chip',
            disabled: false,
            class: undefined
        }
    );

    const model = defineModel<unknown[]>({ default: () => [] });
    const emit = defineEmits<{
        'selectall-change': [payload: { originalEvent: Event | undefined; checked: boolean }];
        filter: [payload: { originalEvent: Event | undefined; value: string }];
    }>();

    // The filter text is held here rather than by Reka, so the visible options (which toggle-all acts on) are known,
    // the match is FilterService's, and the text outlives a close unless resetFilterOnHide asks otherwise.
    const filterValue = ref('');

    function isSelected(option: unknown): boolean {
        return model.value.some((selected) => sameOption(selected, valueOf(option, props.optionValue), props.optionValue ? undefined : props.optionLabel));
    }

    function labelOfValue(value: unknown): string {
        const option = props.options.find((candidate) => sameOption(valueOf(candidate, props.optionValue), value, props.optionValue ? undefined : props.optionLabel));
        return labelOf(option ?? value, props.optionLabel);
    }

    const visibleOptions = computed(() => (filterValue.value ? filterOptions(props.options, props.filterFields ?? [props.optionLabel], filterValue.value, props.filterMatchMode, props.filterLocale) : props.options));
    const allSelected = computed(() => (props.selectAll !== null ? props.selectAll : visibleOptions.value.length > 0 && visibleOptions.value.every(isSelected)));
    const overLimit = computed(() => props.maxSelectedLabels !== undefined && model.value.length > props.maxSelectedLabels);
    const showToggle = computed(() => props.showToggleAll && props.selectionLimit == null);
    const limitReached = computed(() => !!props.selectionLimit && model.value.length === props.selectionLimit);

    function isOptionDisabled(option: unknown): boolean {
        return limitReached.value && !isSelected(option);
    }

    function remove(value: unknown): void {
        model.value = model.value.filter((selected) => !sameOption(selected, value, props.optionValue ? undefined : props.optionLabel));
    }

    // PrimeVue's onToggleAll: checking replaces the value with the visible options, unchecking empties it entirely.
    function toggleAll(): void {
        if (props.selectAll !== null) {
            emit('selectall-change', { originalEvent: undefined, checked: !allSelected.value });
            return;
        }
        model.value = allSelected.value ? [] : visibleOptions.value.map((option) => valueOf(option, props.optionValue));
    }

    function onFilter(value: string | number): void {
        filterValue.value = String(value);
        emit('filter', { originalEvent: undefined, value: filterValue.value });
    }

    function onOpenChange(open: boolean): void {
        if (!open && props.resetFilterOnHide) filterValue.value = '';
    }

    function onUpdate(value: unknown): void {
        model.value = Array.isArray(value) ? value : [];
    }

    // The public props keep PrimeVue's `unknown` shapes; Reka's generics want its AcceptableValue, so narrow at its boundary only.
    function itemValue(option: unknown): AcceptableValue {
        return valueOf(option, props.optionValue) as AcceptableValue;
    }
</script>

<template>
    <!-- ignore-filter and both search-term resets off: the filter text and the visible options are owned here. -->
    <Combobox
        :model-value="model"
        multiple
        :disabled="props.disabled"
        ignore-filter
        :reset-search-term-on-select="false"
        :reset-search-term-on-blur="false"
        :by="(a: unknown, b: unknown) => sameOption(a, b, props.optionValue ? undefined : props.optionLabel)"
        @update:model-value="onUpdate"
        @update:open="onOpenChange"
    >
        <ComboboxAnchor as-child>
            <!-- ComboboxAnchor only positions the list; ComboboxTrigger is what toggles it open. -->
            <ComboboxTrigger as-child>
                <button
                    type="button"
                    :class="
                        cn('flex min-h-8 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 py-1 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50', props.class)
                    "
                    :disabled="props.disabled"
                    data-slot="multi-select-trigger"
                >
                    <span v-if="model.length === 0" class="text-muted-foreground">{{ props.placeholder }}</span>
                    <span v-else-if="overLimit">{{ model.length }} items selected</span>
                    <slot v-else name="value" :value="model">
                        <span v-if="props.display === 'comma'" class="truncate">{{ model.map(labelOfValue).join(', ') }}</span>
                        <span v-else class="flex flex-wrap gap-1">
                            <span v-for="(value, index) in model" :key="`${index}-${labelOfValue(value)}`" class="flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-secondary-foreground" data-slot="multi-select-chip">
                                {{ labelOfValue(value) }}
                                <!-- A span, not a button: it sits inside the trigger button. .stop.prevent keeps the click and keys from reaching the trigger, so the list stays closed. -->
                                <span
                                    v-if="!props.disabled"
                                    role="button"
                                    tabindex="0"
                                    class="rounded-sm hover:bg-secondary-foreground/10"
                                    :aria-label="`Remove ${labelOfValue(value)}`"
                                    data-slot="multi-select-chip-remove"
                                    @click.stop.prevent="remove(value)"
                                    @keydown.enter.stop.prevent="remove(value)"
                                    @keydown.space.stop.prevent="remove(value)"
                                >
                                    <IconTimes class="size-3" />
                                </span>
                            </span>
                        </span>
                    </slot>
                    <IconAngleDown class="size-4 shrink-0 opacity-50" />
                </button>
            </ComboboxTrigger>
        </ComboboxAnchor>
        <!-- PrimeVue caps only the items, at scrollHeight, below a header that stays in view; the vendored panel's
             own 18rem cap with overflow hidden counted the header and clipped the rest, so it is lifted
             (tailwind-merge drops max-h-72 for max-h-[none], not for max-h-none). -->
        <ComboboxList align="start" class="max-h-[none] w-(--reka-combobox-trigger-width) p-1" data-slot="multi-select-content">
            <div v-if="showToggle || props.filter" class="flex items-center gap-2 border-b border-border p-2" data-slot="multi-select-header">
                <Checkbox v-if="showToggle" :model-value="allSelected" :disabled="props.disabled" aria-label="Select all" data-slot="multi-select-select-all" @update:model-value="toggleAll" />
                <ComboboxInput v-if="props.filter" :model-value="filterValue" :placeholder="props.filterPlaceholder" class="flex-1" @update:model-value="onFilter" />
            </div>
            <div class="overflow-auto" :style="{ maxHeight: props.scrollHeight }" data-slot="multi-select-list">
                <ComboboxEmpty>No results found</ComboboxEmpty>
                <ComboboxGroup>
                    <ComboboxItem v-for="(option, index) in visibleOptions" :key="`${index}-${labelOf(option, props.optionLabel)}`" :value="itemValue(option)" :disabled="isOptionDisabled(option)" class="gap-2">
                        <Checkbox :model-value="isSelected(option)" tabindex="-1" aria-hidden="true" class="pointer-events-none" />
                        <slot name="option" :option="option">{{ labelOf(option, props.optionLabel) }}</slot>
                    </ComboboxItem>
                </ComboboxGroup>
            </div>
        </ComboboxList>
    </Combobox>
</template>
