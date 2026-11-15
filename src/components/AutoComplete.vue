<script setup lang="ts">
    import { ComboboxInput, type AcceptableValue } from 'reka-ui';
    import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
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
            scrollHeight?: string;
            class?: string;
        }>(),
        { optionLabel: undefined, multiple: false, dropdown: false, dropdownMode: 'blank', display: 'comma', placeholder: '', disabled: false, delay: 300, minLength: 1, completeOnFocus: false, scrollHeight: '14rem', class: undefined }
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

    // PrimeVue's removeOption: by position, so of two equal chips only the one pressed goes, then back to the input.
    function removeOption(event: Event, index: number): void {
        const values = chips();
        const removed = values[index];
        model.value = values.filter((_, position) => position !== index);
        emit('item-unselect', { originalEvent: event, value: removed });
        emit('option-unselect', { originalEvent: event, value: removed });
        dirty = true;
        input()?.focus();
    }

    // PrimeVue's focusedMultipleOptionIndex: the chip the arrow keys have reached in the chip container, or -1.
    const focusedChip = ref(-1);
    const id = useId();

    function chipId(index: number): string {
        return `${id}_multiple_option_${index}`;
    }

    // Keys on the input reach the container's handler by bubbling, as PrimeVue's input sits inside its chip list:
    // ArrowLeft from an empty input focuses the container and lets the same press step onto the last chip, while
    // every other case stops the event so the container does not act on it as well.
    function onInputKeydown(event: KeyboardEvent): void {
        if (props.disabled) {
            event.preventDefault();
            return;
        }
        if (!props.multiple) return;
        const target = event.currentTarget as HTMLInputElement;
        if (event.code === 'ArrowLeft') {
            if (target.value === '' && chips().length > 0) {
                anchor.value?.$el.focus();
                focusedChip.value = chips().length;
            } else {
                event.stopPropagation();
            }
        } else if (event.code === 'ArrowRight') {
            event.stopPropagation();
        } else if (event.code === 'Backspace') {
            const values = chips();
            if (values.length > 0 && !target.value) {
                const removed = values[values.length - 1];
                model.value = values.slice(0, -1);
                emit('item-unselect', { originalEvent: event, value: removed });
                emit('option-unselect', { originalEvent: event, value: removed });
            }
            event.stopPropagation();
        }
    }

    function onContainerKeydown(event: KeyboardEvent): void {
        if (!props.multiple) return;
        if (props.disabled) {
            event.preventDefault();
            return;
        }
        if (event.code === 'ArrowLeft') {
            focusedChip.value = focusedChip.value < 1 ? 0 : focusedChip.value - 1;
        } else if (event.code === 'ArrowRight') {
            focusedChip.value++;
            if (focusedChip.value > chips().length - 1) {
                focusedChip.value = -1;
                input()?.focus();
            }
        } else if (event.code === 'Backspace' && focusedChip.value !== -1) {
            removeOption(event, focusedChip.value);
        }
    }

    // Blur does not bubble, so this fires only when the container itself loses focus, as PrimeVue's ul does.
    function onContainerBlur(): void {
        focusedChip.value = -1;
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
        <!-- In multiple mode this is PrimeVue's chip container: a horizontal listbox of the chosen values that ArrowLeft from the input moves into. -->
        <ComboboxAnchor
            ref="anchor"
            :class="cn('flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-background px-2 py-1 text-sm outline-none focus-within:ring-2 focus-within:ring-ring', props.class)"
            :tabindex="props.multiple ? -1 : undefined"
            :role="props.multiple ? 'listbox' : undefined"
            :aria-orientation="props.multiple ? 'horizontal' : undefined"
            :aria-activedescendant="focusedChip !== -1 ? chipId(focusedChip) : undefined"
            data-slot="auto-complete"
            @keydown="onContainerKeydown"
            @blur="onContainerBlur"
        >
            <span
                v-for="(item, index) in chips()"
                :id="chipId(index)"
                :key="`${index}-${labelOf(item, props.optionLabel)}`"
                role="option"
                :aria-label="labelOf(item, props.optionLabel)"
                aria-selected="true"
                :aria-setsize="chips().length"
                :aria-posinset="index + 1"
                :data-focused="focusedChip === index || undefined"
                class="flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-secondary-foreground data-focused:bg-secondary-foreground/15"
                data-slot="auto-complete-chip"
            >
                {{ labelOf(item, props.optionLabel) }}
                <button type="button" class="rounded-sm hover:bg-secondary-foreground/10" :aria-label="`Remove ${labelOf(item, props.optionLabel)}`" @click.stop="removeOption($event, index)"><IconTimes class="size-3" /></button>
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
                @keydown="onInputKeydown"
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
        <!-- PrimeVue caps only its list container, at scrollHeight, and lets it scroll; the vendored panel's own 18rem
             cap with overflow hidden clipped long lists instead, so it is lifted (tailwind-merge drops max-h-72 for
             max-h-[none], not for max-h-none). -->
        <ComboboxList class="max-h-[none] w-(--reka-combobox-trigger-width) p-1">
            <div class="overflow-auto" :style="{ maxHeight: props.scrollHeight }" data-slot="auto-complete-list">
                <!-- PrimeVue's emptySearchMessage; the list opens only for a finished search, so this never shows mid-search. -->
                <div v-if="props.suggestions.length === 0" class="px-2 py-1.5 text-sm" data-slot="auto-complete-empty">No results found</div>
                <ComboboxGroup>
                    <!-- PrimeVue's p-autocomplete-option-selected marks what is already chosen; the shade itself is Plan 4c's. -->
                    <ComboboxItem
                        v-for="(item, index) in rekaSuggestions"
                        :key="`${index}-${labelOf(item, props.optionLabel)}`"
                        :value="item"
                        class="data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary"
                        @select="onSelect($event, item)"
                    >
                        <slot name="option" :option="item">{{ labelOf(item, props.optionLabel) }}</slot>
                    </ComboboxItem>
                </ComboboxGroup>
            </div>
        </ComboboxList>
    </Combobox>
</template>
