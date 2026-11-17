<script setup lang="ts" generic="T">
    import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue';
    import { cn } from '@/lib/utils';
    import { useListboxSearch } from './useListboxSearch';

    // PrimeVue's Listbox in the `multiple` mode PickList and OrderList render it in: the list holds DOM focus and
    // points at a focused option with aria-activedescendant, a plain click toggles (metaKeySelection false), and the
    // selection is kept in click order. Selected options are tracked by key; the parents own the selection.
    const props = withDefaults(
        defineProps<{
            items: T[] | null;
            keyOf: (item: T) => string;
            selected: string[];
            label?: string;
            scrollHeight?: string;
            metaKeySelection?: boolean;
            tabindex?: number;
            class?: string;
        }>(),
        { label: undefined, scrollHeight: '14rem', metaKeySelection: false, tabindex: 0, class: undefined }
    );
    const emit = defineEmits<{ 'update:selected': [keys: string[]]; itemDblclick: [event: MouseEvent, key: string] }>();

    const id = useId();
    const list = ref<HTMLUListElement | null>(null);
    const options = computed<T[]>(() => props.items ?? []);
    const keys = computed(() => options.value.map(props.keyOf));
    const selectedKeys = computed(() => new Set(props.selected));
    const filled = computed(() => props.selected.length > 0);

    const focused = ref(false);
    const focusedIndex = ref(-1);
    let startRangeIndex = -1;
    let optionTouched = false;

    const optionId = (index: number) => `${id}_${index}`;
    const isSelected = (index: number) => selectedKeys.value.has(keys.value[index]!);
    // PrimeVue's isValidOption is isNotEmpty with no disabled or group options: the falsy values it rejects are these.
    const isValid = (index: number) => {
        const option = options.value[index];
        return option !== null && option !== undefined && option !== '';
    };
    const isValidSelected = (index: number) => isValid(index) && isSelected(index);

    function findIndex(predicate: (index: number) => boolean, from = 0, to = options.value.length): number {
        for (let index = from; index < to; index++) if (predicate(index)) return index;
        return -1;
    }
    function findLastIndex(predicate: (index: number) => boolean, from = 0, to = options.value.length): number {
        for (let index = to - 1; index >= from; index--) if (predicate(index)) return index;
        return -1;
    }
    const findFirstOptionIndex = () => findIndex(isValid);
    const findLastOptionIndex = () => findLastIndex(isValid);
    function findNextOptionIndex(index: number): number {
        const next = index < options.value.length - 1 ? findIndex(isValid, index + 1) : -1;
        return next > -1 ? next : index;
    }
    function findPrevOptionIndex(index: number): number {
        const prev = index > 0 ? findLastIndex(isValid, 0, index) : -1;
        return prev > -1 ? prev : index;
    }
    const findFirstSelectedOptionIndex = () => (filled.value ? findIndex(isValidSelected) : -1);
    const findLastSelectedOptionIndex = () => (filled.value ? findLastIndex(isValidSelected) : -1);
    const findNextSelectedOptionIndex = (index: number) => (filled.value && index < options.value.length - 1 ? findIndex(isValidSelected, index + 1) : -1);
    const findPrevSelectedOptionIndex = (index: number) => (filled.value && index > 0 ? findLastIndex(isValidSelected, 0, index) : -1);
    function findNearestSelectedOptionIndex(index: number, firstCheckUp = false): number {
        let matched = -1;
        if (filled.value) {
            if (firstCheckUp) {
                matched = findPrevSelectedOptionIndex(index);
                if (matched === -1) matched = findNextSelectedOptionIndex(index);
            } else {
                matched = findNextSelectedOptionIndex(index);
                if (matched === -1) matched = findPrevSelectedOptionIndex(index);
            }
        }
        return matched > -1 ? matched : index;
    }
    function findFirstFocusedOptionIndex(): number {
        const selected = findFirstSelectedOptionIndex();
        return selected < 0 ? findFirstOptionIndex() : selected;
    }
    function findLastFocusedOptionIndex(): number {
        const selected = findLastSelectedOptionIndex();
        return selected < 0 ? findLastOptionIndex() : selected;
    }

    function scrollInView(index = -1): void {
        void nextTick(() => {
            const target = index !== -1 ? index : focusedIndex.value;
            if (target === -1) return;
            const element = list.value?.querySelector(`li[id="${optionId(target)}"]`);
            element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        });
    }

    function changeFocusedOptionIndex(index: number): void {
        if (focusedIndex.value === index) return;
        focusedIndex.value = index;
        scrollInView();
    }

    const { searchOptions, resetSearch } = useListboxSearch({ options, isValid, focusedIndex, findFirstFocusedOptionIndex, changeFocusedOptionIndex });
    onBeforeUnmount(resetSearch);

    function onOptionSelect(event: MouseEvent | KeyboardEvent, index: number): void {
        const key = keys.value[index]!;
        const metaSelection = optionTouched ? false : props.metaKeySelection;
        let value: string[];
        if (metaSelection) {
            const metaKey = event.metaKey || event.ctrlKey;
            if (isSelected(index)) value = metaKey ? props.selected.filter((k) => k !== key) : [key];
            else value = [...(metaKey ? props.selected : []), key];
        } else {
            value = isSelected(index) ? props.selected.filter((k) => k !== key) : [...props.selected, key];
        }
        emit('update:selected', value);
        optionTouched = false;
        focusedIndex.value = index;
    }

    function onOptionSelectRange(start = -1, end = -1): void {
        if (start === -1) start = findNearestSelectedOptionIndex(end, true);
        if (end === -1) end = findNearestSelectedOptionIndex(start);
        if (start === -1 || end === -1) return;
        const low = Math.min(start, end);
        const high = Math.max(start, end);
        const range: string[] = [];
        for (let index = low; index <= high; index++) if (isValid(index)) range.push(keys.value[index]!);
        emit('update:selected', range);
    }

    function onListFocus(): void {
        focused.value = true;
        focusedIndex.value = focusedIndex.value !== -1 ? focusedIndex.value : findFirstFocusedOptionIndex();
        scrollInView(focusedIndex.value);
    }

    function onListBlur(): void {
        focused.value = false;
        focusedIndex.value = startRangeIndex = -1;
        resetSearch();
    }

    function onEnterKey(event: KeyboardEvent): void {
        if (focusedIndex.value === -1) return;
        if (event.shiftKey) onOptionSelectRange(focusedIndex.value);
        else onOptionSelect(event, focusedIndex.value);
    }

    // PrimeVue switches on `event.code` (so Ctrl+A is the physical A key), and reads `event.key` only for type-ahead.
    function onListKeydown(event: KeyboardEvent): void {
        // Keys from a control inside a consumer's option slot belong to that control, not to the list.
        if (event.target !== list.value) return;
        const metaKey = event.metaKey || event.ctrlKey;
        switch (event.code) {
            case 'ArrowDown': {
                const index = focusedIndex.value !== -1 ? findNextOptionIndex(focusedIndex.value) : findFirstFocusedOptionIndex();
                if (event.shiftKey) onOptionSelectRange(startRangeIndex, index);
                changeFocusedOptionIndex(index);
                event.preventDefault();
                break;
            }
            case 'ArrowUp': {
                const index = focusedIndex.value !== -1 ? findPrevOptionIndex(focusedIndex.value) : findLastFocusedOptionIndex();
                if (event.shiftKey) onOptionSelectRange(index, startRangeIndex);
                changeFocusedOptionIndex(index);
                event.preventDefault();
                break;
            }
            case 'Home': {
                const index = findFirstOptionIndex();
                if (event.shiftKey && metaKey) onOptionSelectRange(index, startRangeIndex);
                changeFocusedOptionIndex(index);
                event.preventDefault();
                break;
            }
            case 'End': {
                const index = findLastOptionIndex();
                if (event.shiftKey && metaKey) onOptionSelectRange(startRangeIndex, index);
                changeFocusedOptionIndex(index);
                event.preventDefault();
                break;
            }
            case 'PageDown':
                scrollInView(options.value.length - 1);
                event.preventDefault();
                break;
            case 'PageUp':
                scrollInView(0);
                event.preventDefault();
                break;
            case 'Enter':
            case 'NumpadEnter':
            case 'Space':
                event.preventDefault();
                onEnterKey(event);
                break;
            case 'Tab':
                break;
            case 'ShiftLeft':
            case 'ShiftRight':
                startRangeIndex = focusedIndex.value;
                break;
            default:
                if (event.code === 'KeyA' && metaKey) {
                    const all: string[] = [];
                    options.value.forEach((_, index) => isValid(index) && all.push(keys.value[index]!));
                    emit('update:selected', all);
                    event.preventDefault();
                    break;
                }
                if (!metaKey && event.key.length === 1 && /\S| /.test(event.key)) {
                    searchOptions(event.key);
                    event.preventDefault();
                }
        }
    }

    // PrimeVue's optionTouched: the click that follows a touch toggles even under metaKeySelection.
    function onOptionTouchEnd(): void {
        optionTouched = true;
    }

    function onOptionMouseMove(index: number): void {
        // PrimeVue's focusOnHover (default true) only follows the pointer while the list has focus.
        if (focused.value) changeFocusedOptionIndex(index);
    }

    const selectedMessage = computed(() => (filled.value ? `${props.selected.length} items selected` : 'No selected item'));
</script>

<template>
    <div :class="cn('flex flex-col rounded-lg border border-border bg-card', props.class)" data-slot="list-items">
        <div v-if="$slots.header" class="px-3 pt-2" data-slot="list-header"><slot name="header" /></div>
        <div class="overflow-auto" :style="{ maxHeight: props.scrollHeight }" data-slot="list-container">
            <ul
                :id="`${id}_list`"
                ref="list"
                role="listbox"
                :tabindex="props.tabindex"
                :aria-label="props.label"
                aria-multiselectable="true"
                :aria-activedescendant="focused && focusedIndex !== -1 ? optionId(focusedIndex) : undefined"
                class="flex flex-col gap-0.5 p-1 outline-none"
                @focus="onListFocus"
                @blur="onListBlur"
                @keydown="onListKeydown"
            >
                <li
                    v-for="(item, index) in options"
                    :id="optionId(index)"
                    :key="`${props.keyOf(item)}_${index}`"
                    role="option"
                    :aria-selected="isSelected(index)"
                    :aria-setsize="options.length"
                    :aria-posinset="index + 1"
                    :data-focused="focusedIndex === index || undefined"
                    :class="cn('cursor-pointer rounded-md px-3 py-2 text-sm select-none hover:bg-muted data-[focused]:bg-muted', isSelected(index) && 'bg-accent text-accent-foreground data-[focused]:bg-accent')"
                    data-slot="list-item"
                    @click="onOptionSelect($event, index)"
                    @mousedown="changeFocusedOptionIndex(index)"
                    @mousemove="onOptionMouseMove(index)"
                    @touchend="onOptionTouchEnd"
                    @dblclick="emit('itemDblclick', $event, keys[index]!)"
                >
                    <slot name="option" :option="item" :index="index">{{ props.keyOf(item) }}</slot>
                </li>
                <li v-if="options.length === 0" role="option" class="px-3 py-2 text-sm text-muted-foreground" data-slot="list-empty">No available options</li>
            </ul>
        </div>
        <span v-if="options.length === 0" role="status" aria-live="polite" class="sr-only">No available options</span>
        <span role="status" aria-live="polite" class="sr-only">{{ selectedMessage }}</span>
    </div>
</template>
