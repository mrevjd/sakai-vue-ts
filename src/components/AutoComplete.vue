<script setup lang="ts">
    import { ComboboxInput, type AcceptableValue } from 'reka-ui';
    import { computed, onBeforeUnmount, ref, watch } from 'vue';
    import { Combobox, ComboboxAnchor, ComboboxGroup, ComboboxItem, ComboboxList } from '@/components/ui/combobox';
    import { IconAngleDown, IconTimes } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import { optionLabel as labelOf, sameOption } from '@/utils/optionAccess';

    // Suggestions are the parent's: typing emits `complete({ query })` and the parent sets `suggestions`,
    // the same contract as PrimeVue's AutoComplete, so ported pages keep their search functions. The open state,
    // the search timer and picking follow PrimeVue's AutoComplete (onInput, search, onDropdownClick, onOptionSelect);
    // Reka supplies the list, its highlight and its keyboard, and is refused whenever it would open the list itself.
    const props = withDefaults(
        defineProps<{
            suggestions: unknown[];
            optionLabel?: string;
            multiple?: boolean;
            dropdown?: boolean;
            dropdownMode?: 'blank' | 'current';
            display?: 'comma' | 'chip';
            placeholder?: string;
            disabled?: boolean;
            delay?: number;
            minLength?: number;
            completeOnFocus?: boolean;
            class?: string;
        }>(),
        { optionLabel: undefined, multiple: false, dropdown: false, dropdownMode: 'blank', display: 'comma', placeholder: '', disabled: false, delay: 300, minLength: 1, completeOnFocus: false, class: undefined }
    );

    // No `default: null`: Vue only accepts a factory default for an `unknown` model, and unknown already covers undefined.
    const model = defineModel<unknown>();
    const emit = defineEmits<{
        complete: [payload: { query: string }];
        clear: [];
        'dropdown-click': [payload: { originalEvent: Event; query: string | undefined }];
        'item-select': [payload: { originalEvent: Event | undefined; value: unknown }];
        'option-select': [payload: { originalEvent: Event | undefined; value: unknown }];
        'item-unselect': [payload: { originalEvent: Event; value: unknown }];
        'option-unselect': [payload: { originalEvent: Event; value: unknown }];
    }>();

    const query = ref('');
    const open = ref(false);
    // PrimeVue's `searching`: only suggestions that answer a search open the list.
    const searching = ref(false);
    // PrimeVue's `dirty`: completeOnFocus searches on the first focus only, not after a pick refocuses the input.
    let dirty = false;
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;
    const anchor = ref<{ $el: HTMLElement } | null>(null);

    function input(): HTMLInputElement | null {
        return anchor.value?.$el.querySelector<HTMLInputElement>('[data-slot=auto-complete-input]') ?? null;
    }

    // A single model shows its option's label, or its own text while the user types; the multiple input holds only
    // the text being typed.
    watch(
        model,
        (value) => {
            if (!props.multiple) query.value = value !== null && typeof value === 'object' ? labelOf(value, props.optionLabel) : value === null || value === undefined ? '' : String(value);
        },
        { immediate: true }
    );

    function show(): void {
        open.value = true;
    }

    // PrimeVue hides on a zero-delay timer ("For ScreenReaders"), and refocuses the input when asked to.
    function hide(isFocus = false): void {
        setTimeout(() => {
            dirty = isFocus;
            open.value = false;
            if (isFocus) input()?.focus();
        }, 0);
    }

    function search(text: string, source: 'input' | 'dropdown' | 'focus'): void {
        if (source === 'input' && text.trim().length === 0) return;
        searching.value = true;
        emit('complete', { query: text });
    }

    function onInput(event: Event): void {
        clearTimeout(searchTimeout);
        const text = (event.target as HTMLInputElement).value;
        query.value = text;
        if (!props.multiple) model.value = text;
        if (text.length === 0) {
            searching.value = false;
            hide();
            emit('clear');
        } else if (text.length >= props.minLength) {
            searchTimeout = setTimeout(() => search(text, 'input'), props.delay);
        } else {
            searching.value = false;
            hide();
        }
    }

    watch(
        () => props.suggestions,
        () => {
            if (!searching.value) return;
            show();
            searching.value = false;
        }
    );

    function onFocus(event: FocusEvent): void {
        if (props.disabled) return;
        if (!dirty && props.completeOnFocus) search((event.target as HTMLInputElement).value, 'focus');
        dirty = true;
    }

    function onBlur(): void {
        dirty = false;
    }

    function onDropdownClick(event: Event): void {
        let text: string | undefined;
        if (open.value) {
            hide(true);
        } else {
            const target = input();
            target?.focus();
            text = target?.value ?? '';
            if (props.dropdownMode === 'blank') search('', 'dropdown');
            else search(text, 'dropdown');
        }
        emit('dropdown-click', { originalEvent: event, query: text });
    }

    // Reka may close the list (Escape, a press outside, focus leaving), but it never opens it: PrimeVue opens only
    // for search results, so typing, the arrow keys and clicks on the input do nothing to a closed list.
    function onOpenRequest(value: boolean): void {
        if (!value) open.value = false;
    }

    function chips(): unknown[] {
        return props.multiple && Array.isArray(model.value) ? model.value : [];
    }

    function isSelected(option: unknown): boolean {
        if (props.multiple) return chips().some((selected) => sameOption(selected, option, props.optionLabel));
        return sameOption(model.value, option, props.optionLabel);
    }

    function remove(item: unknown): void {
        if (!Array.isArray(model.value)) return;
        model.value = model.value.filter((selected) => !sameOption(selected, item, props.optionLabel));
    }

    // Reka's own pick toggles a multiple value (so re-clicking a chosen country removed it) and leaves a multiple
    // list open; PrimeVue only adds what is not already chosen and always closes, so Reka's pick is cancelled here.
    function onSelect(event: CustomEvent<{ originalEvent?: Event }>, option: unknown): void {
        event.preventDefault();
        const originalEvent = event.detail?.originalEvent;
        if (props.multiple) {
            query.value = '';
            if (!isSelected(option)) model.value = [...chips(), option];
        } else {
            model.value = option;
        }
        emit('item-select', { originalEvent, value: option });
        emit('option-select', { originalEvent, value: option });
        hide(true);
    }

    onBeforeUnmount(() => clearTimeout(searchTimeout));

    // The public props keep PrimeVue's `unknown` shapes; Reka's generics want its AcceptableValue, so narrow at its boundary only.
    const rekaModel = computed(() => model.value as AcceptableValue | AcceptableValue[] | undefined);
    const rekaSuggestions = computed(() => props.suggestions as AcceptableValue[]);
</script>

<template>
    <!-- Both search-term resets are off: the query is owned here and by the parent, not by Reka's input. -->
    <Combobox
        :model-value="rekaModel"
        :multiple="props.multiple"
        :open="open"
        :disabled="props.disabled"
        ignore-filter
        :reset-search-term-on-select="false"
        :reset-search-term-on-blur="false"
        :by="(a: unknown, b: unknown) => sameOption(a, b, props.optionLabel)"
        @update:open="onOpenRequest"
    >
        <ComboboxAnchor ref="anchor" :class="cn('flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-background px-2 py-1 text-sm focus-within:ring-2 focus-within:ring-ring', props.class)" data-slot="auto-complete">
            <span v-for="(item, index) in chips()" :key="`${index}-${labelOf(item, props.optionLabel)}`" class="flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-secondary-foreground" data-slot="auto-complete-chip">
                {{ labelOf(item, props.optionLabel) }}
                <button type="button" class="rounded-sm hover:bg-secondary-foreground/10" :aria-label="`Remove ${labelOf(item, props.optionLabel)}`" @click.stop="remove(item)"><IconTimes class="size-3" /></button>
            </span>
            <!-- Reka's own input, not the vendored one: arrow keys, Home, End and Enter only navigate the list from it, and the vendored wrapper would nest a second bordered box in here. -->
            <ComboboxInput
                :model-value="query"
                :placeholder="props.placeholder"
                :disabled="props.disabled"
                class="min-w-24 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
                data-slot="auto-complete-input"
                @update:model-value="query = $event"
                @input="onInput"
                @focus="onFocus"
                @blur="onBlur"
            />
            <button
                v-if="props.dropdown"
                type="button"
                class="flex size-6 items-center justify-center rounded-sm hover:bg-muted"
                aria-label="Show suggestions"
                aria-haspopup="listbox"
                :aria-expanded="open"
                :disabled="props.disabled"
                data-slot="auto-complete-dropdown"
                @click="onDropdownClick"
            >
                <IconAngleDown class="size-4" />
            </button>
        </ComboboxAnchor>
        <ComboboxList class="w-(--reka-combobox-trigger-width) p-1">
            <!-- PrimeVue's emptySearchMessage; the list opens only for a finished search, so this never shows mid-search. -->
            <div v-if="props.suggestions.length === 0" class="px-2 py-1.5 text-sm" data-slot="auto-complete-empty">No results found</div>
            <ComboboxGroup>
                <ComboboxItem v-for="(item, index) in rekaSuggestions" :key="`${index}-${labelOf(item, props.optionLabel)}`" :value="item" @select="onSelect($event, item)">
                    <slot name="option" :option="item">{{ labelOf(item, props.optionLabel) }}</slot>
                </ComboboxItem>
            </ComboboxGroup>
        </ComboboxList>
    </Combobox>
</template>
