<script setup lang="ts">
    import { ref, watch } from 'vue';
    import { Input } from '@/components/ui/input';
    import { backspaceEdit, createNumberInputFormat, deleteEdit, insertEdit, renderEdit, type EditOperation, type ParsedNumber } from '@/utils/numberInput';

    // PrimeVue's JumpToPageInput: an InputNumber holding the 1-based page, which asks for page `value - 1` when a
    // committed value differs from the current page and leaves the range check to the paginator.
    const props = withDefaults(defineProps<{ page: number; disabled?: boolean }>(), { disabled: false });
    const emit = defineEmits<{ pageChange: [page: number] }>();

    // InputNumber passes its locale prop, undefined by default, so the runtime's default locale groups the digits.
    const numberFormat = createNumberInputFormat();
    const text = ref(numberFormat.format(props.page));
    watch(
        () => props.page,
        (page) => (text.value = numberFormat.format(page))
    );

    function write(input: HTMLInputElement, value: string, caret?: number): void {
        input.value = value;
        text.value = value;
        if (caret !== undefined) input.setSelectionRange(caret, caret);
    }

    function change(value: ParsedNumber): void {
        const page = typeof value === 'number' ? value : null;
        if (page !== props.page) emit('pageChange', page === null ? -1 : page - 1);
    }

    function edit(input: HTMLInputElement, valueStr: string | null, inserted: string, operation: EditOperation): void {
        if (valueStr === null) return;
        const result = renderEdit(numberFormat, input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, valueStr, inserted, operation);
        write(input, result.text, result.caret);
    }

    // InputNumber's blur and Enter: write the parsed value back formatted, then commit it (a lone minus is null).
    function commit(input: HTMLInputElement): void {
        const parsed = numberFormat.parse(input.value);
        const value = parsed === '-' ? null : parsed;
        write(input, numberFormat.format(value));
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
                edit(input, result.valueStr, '', result.operation);
                break;
            }
            case 'Delete': {
                event.preventDefault();
                const result = deleteEdit(numberFormat, input.value, start, end);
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
    // which also passes a space) or a minus sign is inserted. The decimal sign it would also take is refused here,
    // because a fractional page would set a fractional row offset.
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

    // InputNumber's paste: the browser's paste is replaced by inserting the parsed number, if the text is one. A
    // fractional number is refused for the same reason as the decimal sign.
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
        if (specialChar) write(event.target as HTMLInputElement, lastValue);
        specialChar = false;
    }
</script>

<template>
    <Input v-model="text" class="w-16" inputmode="numeric" aria-label="Jump to page input" :disabled="props.disabled" @keydown="onKeydown" @keypress="onKeypress" @paste="onPaste" @input="onInput" @blur="commit($event.target as HTMLInputElement)" />
</template>
