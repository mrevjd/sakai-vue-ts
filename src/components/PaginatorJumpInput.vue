<script setup lang="ts">
    import { nextTick, ref, watch } from 'vue';
    import { Input } from '@/components/ui/input';
    import { backspaceEdit, createNumberInputFormat, deleteEdit, insertEdit, renderEdit, type EditOperation, type ParsedNumber } from '@/utils/numberInput';

    // PrimeVue's JumpToPageInput: an InputNumber holding the 1-based page, which asks for page `value - 1` when a
    // committed value differs from the current page and leaves the range check to the paginator.
    const props = withDefaults(defineProps<{ page: number; disabled?: boolean }>(), { disabled: false });
    const emit = defineEmits<{ pageChange: [page: number] }>();

    // InputNumber passes its locale prop, undefined by default, so the runtime's default locale groups the digits.
    const numberFormat = createNumberInputFormat();
    const text = ref(numberFormat.format(props.page));
    // JumpToPageInput's d_page, InputNumber's model value: it follows the page and takes a committed value that
    // differs from it. aria-valuenow is bound to it, and InputNumber also writes the attribute directly on every edit
    // and commit, so between commits it shows the value being typed.
    const committed = ref<number | null>(props.page);
    watch(
        () => props.page,
        (page) => {
            text.value = numberFormat.format(page);
            committed.value = page;
        }
    );

    function write(input: HTMLInputElement, value: string, caret?: number): void {
        input.value = value;
        text.value = value;
        if (caret !== undefined) input.setSelectionRange(caret, caret);
    }

    function change(value: ParsedNumber): void {
        const page = typeof value === 'number' ? value : null;
        if (page === props.page) return;
        committed.value = page;
        emit('pageChange', page === null ? -1 : page - 1);
    }

    function edit(input: HTMLInputElement, valueStr: string | null, inserted: string, operation: EditOperation): void {
        if (valueStr === null) return;
        const result = renderEdit(numberFormat, input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, valueStr, inserted, operation);
        write(input, result.text, result.caret);
        // String(null) is the "null" InputNumber's setAttribute writes for an empty box.
        input.setAttribute('aria-valuenow', String(result.value));
    }

    // InputNumber's blur and Enter: write the parsed value back formatted, then commit it (a lone minus is null).
    function commit(input: HTMLInputElement): void {
        const parsed = numberFormat.parse(input.value);
        const value = parsed === '-' ? null : parsed;
        write(input, numberFormat.format(value));
        input.setAttribute('aria-valuenow', String(value));
        change(value);
    }

    // InputNumber restores the text after an edit made with a modifier key held (cut, undo), as onUserInput does.
    let specialChar = false;
    let lastValue = '';

    function onKeydown(event: KeyboardEvent): void {
        const input = event.target as HTMLInputElement;
        if (event.isComposing) return;
        if (event.altKey || event.ctrlKey || event.metaKey) {
            specialChar = true;
            lastValue = input.value;
            return;
        }
        lastValue = input.value;
        const start = input.selectionStart ?? 0;
        const end = input.selectionEnd ?? 0;
        const code = event.code || event.key;
        switch (code) {
            case 'ArrowUp':
            case 'ArrowDown': {
                event.preventDefault();
                // InputNumber spins from `parse() || 0`; a lone minus counts as 0 here rather than as the string it
                // would concatenate onto.
                const current = numberFormat.parse(input.value);
                const value = (typeof current === 'number' ? current : 0) + (code === 'ArrowUp' ? 1 : -1);
                edit(input, String(value), '', 'spin');
                change(value);
                break;
            }
            case 'Tab':
            case 'Enter':
            case 'NumpadEnter':
                commit(input);
                break;
            case 'Backspace': {
                event.preventDefault();
                const result = backspaceEdit(numberFormat, input.value, start, end);
                // InputNumber moves the caret first when it sits past a suffix, which the jump input has none of.
                if (result.selection !== undefined) input.setSelectionRange(result.selection, result.selection);
                edit(input, result.valueStr, '', result.operation);
                break;
            }
            case 'Delete': {
                event.preventDefault();
                const result = deleteEdit(numberFormat, input.value, start, end);
                if (result.selection !== undefined) input.setSelectionRange(result.selection, result.selection);
                edit(input, result.valueStr, '', result.operation);
                break;
            }
            // InputNumber moves to min and max here; the jump input has neither, so the keys do nothing.
            case 'Home':
            case 'End':
                event.preventDefault();
                break;
        }
    }

    // InputNumber's keypress filter: every key but Enter is kept from the browser, and only a digit (by Number(),
    // which also passes a space) or a minus sign is inserted. A typed decimal sign is dropped as InputNumber drops it:
    // its insert() takes one only when the text already has a decimal or maxFractionDigits is set, and neither holds.
    function onKeypress(event: KeyboardEvent): void {
        const input = event.target as HTMLInputElement;
        if (event.code !== 'Enter') event.preventDefault();
        const char = event.key;
        const isMinus = numberFormat.isMinusSign(char);
        const digit = Number(char);
        if ((digit >= 0 && digit <= 9) || isMinus) {
            const result = insertEdit(numberFormat, input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, char, isMinus);
            if (result) edit(input, result.valueStr, char, result.operation);
        }
    }

    // InputNumber's paste: the browser's paste is replaced by inserting the parsed number, if the text is one. This
    // is the one place the port departs from it: InputNumber would insert a pasted 2.5 and the jump would set a
    // fractional row offset, so a fractional number is refused.
    function onPaste(event: ClipboardEvent): void {
        const input = event.target as HTMLInputElement;
        event.preventDefault();
        const data = event.clipboardData?.getData('Text') ?? '';
        if (!data) return;
        const parsed = numberFormat.parse(data);
        if (parsed === null || (typeof parsed === 'number' && !Number.isInteger(parsed))) return;
        const textValue = String(parsed);
        const result = insertEdit(numberFormat, input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, textValue, false);
        if (result) edit(input, result.valueStr, textValue, result.operation);
    }

    function onInput(event: Event): void {
        if (specialChar) {
            const input = event.target as HTMLInputElement;
            const restored = lastValue;
            // The vendored Input's own v-model takes the cut text on this same event and re-renders with it, so the
            // restore waits for that render; written sooner, it would be overwritten.
            void nextTick(() => write(input, restored));
        }
        specialChar = false;
    }
</script>

<template>
    <Input
        v-model="text"
        class="w-16"
        role="spinbutton"
        inputmode="numeric"
        aria-label="Jump to page input"
        :aria-valuenow="committed ?? undefined"
        :disabled="props.disabled"
        @keydown="onKeydown"
        @keypress="onKeypress"
        @paste="onPaste"
        @input="onInput"
        @blur="commit($event.target as HTMLInputElement)"
    />
</template>
