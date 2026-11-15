<script setup lang="ts">
    import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, useAttrs, useSlots, watch } from 'vue';
    import { IconTimes } from '@/components/icons';
    import InputNumberButton from '@/components/input-number/InputNumberButton.vue';
    import { cn } from '@/lib/utils';
    import { addWithPrecision, backspaceEdit, createNumberInputFormat, deleteEdit, initCursor, insertEdit, isValueChanged, renderEdit, renderValue, validateValue, type EditOperation, type ParsedNumber, type RoundingMode } from '@/utils/numberInput';

    // PrimeVue's InputNumber (primevue/inputnumber 4.5.5): a text field that formats as it is typed, through the
    // parser and editing rules in utils/numberInput. Like PrimeVue it has no wheel or PageUp/PageDown handling, so
    // the wheel scrolls the page, and it writes the model only on blur, Enter, Tab, a spin, Home or End.
    defineOptions({ inheritAttrs: false });

    const props = withDefaults(
        defineProps<{
            modelValue?: number | null;
            defaultValue?: number | null;
            name?: string;
            invalid?: boolean;
            disabled?: boolean;
            size?: 'small' | 'large';
            fluid?: boolean;
            variant?: 'outlined' | 'filled';
            format?: boolean;
            showButtons?: boolean;
            buttonLayout?: 'stacked' | 'horizontal' | 'vertical';
            incrementButtonClass?: string;
            decrementButtonClass?: string;
            incrementButtonIcon?: string;
            incrementIcon?: string;
            decrementButtonIcon?: string;
            decrementIcon?: string;
            locale?: string;
            localeMatcher?: 'lookup' | 'best fit';
            mode?: 'decimal' | 'currency';
            prefix?: string | null;
            suffix?: string | null;
            currency?: string;
            currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
            useGrouping?: boolean;
            minFractionDigits?: number;
            maxFractionDigits?: number;
            roundingMode?: RoundingMode;
            min?: number | null;
            max?: number | null;
            step?: number;
            allowEmpty?: boolean;
            highlightOnFocus?: boolean;
            showClear?: boolean;
            readonly?: boolean;
            placeholder?: string;
            inputId?: string;
            inputClass?: string;
            inputStyle?: Record<string, string | number>;
            ariaLabelledby?: string;
            ariaLabel?: string;
            required?: boolean;
            class?: string;
        }>(),
        { format: true, buttonLayout: 'stacked', mode: 'decimal', prefix: null, suffix: null, useGrouping: true, roundingMode: 'halfExpand', min: null, max: null, step: 1, allowEmpty: true }
    );

    const emit = defineEmits<{
        'update:modelValue': [value: number | null];
        'value-change': [value: number | null];
        input: [event: { originalEvent: Event; value: ParsedNumber; formattedValue: string | number | null }];
        focus: [event: FocusEvent];
        blur: [event: { originalEvent: FocusEvent; value: string }];
    }>();

    const attrs = useAttrs();
    const slots = useSlots();

    // BaseEditableHolder: the model is controlled unless only defaultValue is given, in which case edits only emit
    // value-change.
    const vnodeProps = getCurrentInstance()?.vnode.props ?? {};
    const has = (camel: string, kebab: string) => camel in vnodeProps || kebab in vnodeProps;
    const controlled = has('modelValue', 'model-value') || !has('defaultValue', 'default-value');
    const value = ref<number | null>(props.defaultValue !== undefined ? props.defaultValue : (props.modelValue ?? null));
    watch(
        () => props.modelValue,
        (next) => (value.value = next ?? null)
    );
    watch(
        () => props.defaultValue,
        (next) => (value.value = next ?? null)
    );

    function writeValue(next: number | null): void {
        if (controlled) {
            value.value = next;
            emit('update:modelValue', next);
        }
        emit('value-change', next);
    }

    // constructParser runs again whenever a formatting prop changes.
    const numberFormat = computed(() =>
        createNumberInputFormat({
            locale: props.locale,
            localeMatcher: props.localeMatcher,
            mode: props.mode,
            currency: props.currency,
            currencyDisplay: props.currencyDisplay,
            useGrouping: props.useGrouping,
            minFractionDigits: props.minFractionDigits,
            maxFractionDigits: props.maxFractionDigits,
            roundingMode: props.roundingMode,
            prefix: props.prefix,
            suffix: props.suffix,
            format: props.format
        })
    );
    const formattedValue = computed(() => numberFormat.value.format(!value.value && !props.allowEmpty ? 0 : value.value));

    const input = ref<HTMLInputElement | null>(null);
    // PrimeVue hands the formatted value to its InputText, which writes it to the field only when it changes, so
    // text typed since the last commit survives any other re-render. A :value binding would be re-applied on every
    // render of this component, so the field is written here instead.
    watch(formattedValue, (text) => {
        if (input.value) input.value.value = text;
    });

    const focused = ref(false);
    // InputNumber toggles the clear icon's display itself: by the model, and by the text after each edit.
    const clearHidden = ref(value.value === null || value.value === undefined);
    watch(value, (next) => (clearHidden.value = next === null || next === undefined));

    onMounted(() => {
        if (input.value) input.value.value = formattedValue.value;
    });

    function setCaret(position: number): void {
        input.value?.setSelectionRange(position, position);
    }

    function handleOnInput(event: Event, current: string | number | null, next: ParsedNumber): void {
        if (isValueChanged(numberFormat.value, current, next)) emit('input', { originalEvent: event, value: next, formattedValue: current });
    }

    function updateInput(next: ParsedNumber, inserted: string, operation: EditOperation, valueStr?: string): void {
        const el = input.value;
        if (!el) return;
        const result = renderValue(numberFormat.value, el.value, el.selectionStart ?? 0, el.selectionEnd ?? 0, next, inserted, operation, valueStr);
        el.value = result.text;
        setCaret(result.caret);
        el.setAttribute('aria-valuenow', String(next));
        clearHidden.value = result.text === '';
    }

    function updateValue(event: Event, valueStr: string | null, inserted: string, operation: EditOperation): void {
        const el = input.value;
        if (!el || valueStr === null) return;
        const current = el.value;
        const result = renderEdit(numberFormat.value, current, el.selectionStart ?? 0, el.selectionEnd ?? 0, valueStr, inserted, operation, props.allowEmpty);
        el.value = result.text;
        setCaret(result.caret);
        el.setAttribute('aria-valuenow', String(result.value));
        clearHidden.value = result.text === '';
        handleOnInput(event, current, result.value);
    }

    function spin(event: Event, dir: number): void {
        const el = input.value;
        if (!el) return;
        // InputNumber spins from `parse() || 0`, so a lone minus spins as the string it is (see addWithPrecision).
        const current = numberFormat.value.parse(el.value) || 0;
        const sum = addWithPrecision(current, props.step * dir);
        // InputNumber would write NaN to the model and show "NaN" (a lone minus spun down); the port leaves the field.
        if (Number.isNaN(sum)) return;
        const next = validateValue(sum, props.min, props.max);
        updateInput(next, '', 'spin');
        writeValue(next);
        handleOnInput(event, current, next);
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    function clearTimer(): void {
        if (timer) clearTimeout(timer);
    }

    function repeat(event: Event, interval: number | null, dir: number): void {
        if (props.readonly) return;
        clearTimer();
        timer = setTimeout(() => repeat(event, 40, dir), interval || 500);
        spin(event, dir);
    }

    onBeforeUnmount(clearTimer);

    function buttonListeners(dir: number) {
        return {
            mousedown: (event: MouseEvent) => {
                if (props.disabled) return;
                input.value?.focus();
                repeat(event, null, dir);
                event.preventDefault();
            },
            mouseup: () => {
                if (!props.disabled) clearTimer();
            },
            mouseleave: () => {
                if (!props.disabled) clearTimer();
            },
            keydown: (event: KeyboardEvent) => {
                if (event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter') repeat(event, null, dir);
            },
            keyup: () => {
                if (!props.disabled) clearTimer();
            }
        };
    }
    const upButtonListeners = buttonListeners(1);
    const downButtonListeners = buttonListeners(-1);

    // onUserInput: an edit made with a modifier key held (cut, undo) is put back.
    let isSpecialChar = false;
    let lastValue = '';

    function onInput(): void {
        if (isSpecialChar && input.value) input.value.value = lastValue;
        isSpecialChar = false;
    }

    function commit(el: HTMLInputElement): void {
        const next = validateValue(numberFormat.value.parse(el.value), props.min, props.max);
        el.value = numberFormat.value.format(next);
        el.setAttribute('aria-valuenow', String(next));
        writeValue(next);
    }

    function onKeydown(event: KeyboardEvent): void {
        const el = event.target as HTMLInputElement;
        if (props.readonly || event.isComposing) return;
        if (event.altKey || event.ctrlKey || event.metaKey) {
            isSpecialChar = true;
            lastValue = el.value;
            return;
        }
        lastValue = el.value;
        const selectionStart = el.selectionStart ?? 0;
        const selectionEnd = el.selectionEnd ?? 0;
        const range = selectionEnd - selectionStart;
        const text = el.value;
        const format = numberFormat.value;
        switch (event.code || event.key) {
            case 'ArrowUp':
                spin(event, 1);
                event.preventDefault();
                break;
            case 'ArrowDown':
                spin(event, -1);
                event.preventDefault();
                break;
            case 'ArrowLeft':
                if (range > 1) setCaret(format.isNumeralChar(text.charAt(selectionStart)) ? selectionStart + 1 : selectionStart + 2);
                else if (!format.isNumeralChar(text.charAt(selectionStart - 1))) event.preventDefault();
                break;
            case 'ArrowRight':
                if (range > 1) setCaret(selectionEnd - 1);
                else if (!format.isNumeralChar(text.charAt(selectionStart))) event.preventDefault();
                break;
            case 'Tab':
            case 'Enter':
            case 'NumpadEnter':
                commit(el);
                break;
            case 'Backspace':
            case 'Delete': {
                event.preventDefault();
                const edit = event.code === 'Backspace' || event.key === 'Backspace' ? backspaceEdit : deleteEdit;
                const result = edit(format, text, selectionStart, selectionEnd, props.minFractionDigits);
                if (result.selection !== undefined) setCaret(result.selection);
                updateValue(event, result.valueStr, '', result.operation);
                break;
            }
            case 'Home':
                event.preventDefault();
                if (props.min !== null && props.min !== undefined) writeValue(props.min);
                break;
            case 'End':
                event.preventDefault();
                if (props.max !== null && props.max !== undefined) writeValue(props.max);
                break;
        }
    }

    function insert(event: Event, text: string, sign: { isMinusSign: boolean; isDecimalSign: boolean } = { isMinusSign: false, isDecimalSign: false }): void {
        const el = input.value;
        if (!el) return;
        const allowMinusSign = props.min === null || props.min === undefined || props.min < 0;
        const result = insertEdit(numberFormat.value, el.value, el.selectionStart ?? 0, el.selectionEnd ?? 0, text, sign, allowMinusSign);
        if (result) updateValue(event, result.valueStr, text, result.operation);
    }

    // onInputKeyPress: every key but Enter is kept from the browser, and only a digit (by Number(), which also passes
    // a space), a minus sign or a decimal sign is inserted.
    function onKeypress(event: KeyboardEvent): void {
        if (props.readonly) return;
        const char = event.key;
        const isDecimalSign = numberFormat.value.isDecimalSign(char);
        const isMinusSign = numberFormat.value.isMinusSign(char);
        if (event.code !== 'Enter') event.preventDefault();
        const digit = Number(char);
        if ((digit >= 0 && digit <= 9) || isMinusSign || isDecimalSign) insert(event, char, { isDecimalSign, isMinusSign });
    }

    function onPaste(event: ClipboardEvent): void {
        if (props.readonly || props.disabled) return;
        event.preventDefault();
        const data = event.clipboardData?.getData('Text') ?? '';
        // InputNumber checks for an inputId of 'integeronly' here, a leftover it still carries.
        if (props.inputId === 'integeronly' && /[^\d-]/.test(data)) return;
        if (!data) return;
        const parsed = numberFormat.value.parse(data);
        if (parsed !== null) insert(event, parsed.toString());
    }

    function selectedText(): string {
        return window.getSelection()?.toString() ?? '';
    }

    function onClick(): void {
        const el = input.value;
        if (!el || props.readonly || el.value === selectedText()) return;
        const { selection } = initCursor(numberFormat.value, el.value, el.selectionStart ?? 0);
        if (selection !== null) setCaret(selection);
    }

    function onFocus(event: FocusEvent): void {
        focused.value = true;
        const el = event.target as HTMLInputElement;
        if (!props.disabled && !props.readonly && el.value !== selectedText() && props.highlightOnFocus) el.select();
        emit('focus', event);
    }

    function onBlur(event: FocusEvent): void {
        focused.value = false;
        const el = event.target as HTMLInputElement;
        emit('blur', { originalEvent: event, value: el.value });
        commit(el);
        if (!props.disabled && !props.readonly && props.highlightOnFocus) window.getSelection()?.removeAllRanges();
    }

    function onClearClick(): void {
        writeValue(null);
        input.value?.focus();
    }

    const stacked = computed(() => props.showButtons && props.buttonLayout === 'stacked');
    const horizontal = computed(() => props.showButtons && props.buttonLayout === 'horizontal');
    const vertical = computed(() => props.showButtons && props.buttonLayout === 'vertical');
    // The boundary checks behind PrimeVue's p-disabled class, which also takes the button out of pointer events.
    const atMax = computed(() => props.showButtons && props.max !== null && props.max !== undefined && value.value !== null && value.value >= props.max);
    const atMin = computed(() => props.showButtons && props.min !== null && props.min !== undefined && value.value !== null && value.value <= props.min);
    const filled = computed(() => value.value !== null && value.value !== undefined);

    const inputClasses = computed(() =>
        cn(
            'dark:bg-input/30 border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 h-8 rounded-lg border bg-transparent px-2.5 py-1 text-base transition-colors focus-visible:ring-3 aria-invalid:ring-3 md:text-sm min-w-0 flex-auto outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
            props.fluid && 'w-[1%]',
            props.fluid && vertical.value && 'w-full',
            stacked.value && 'pr-12',
            props.showClear && 'pr-8',
            stacked.value && props.showClear && 'pr-20',
            (horizontal.value || vertical.value) && 'order-2 rounded-none',
            vertical.value && 'text-center',
            props.size === 'small' && 'h-7 text-sm',
            props.size === 'large' && 'h-10 text-lg',
            props.variant === 'filled' && 'bg-muted',
            props.inputClass
        )
    );
    const buttonClass = 'flex flex-none cursor-pointer items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-auto data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-60';
    const incrementClass = computed(() =>
        cn(
            buttonClass,
            stacked.value && 'relative w-10 flex-auto rounded-tr-[calc(var(--radius-lg)-1px)] border-0 p-0',
            horizontal.value && 'order-3 w-10 rounded-r-lg border border-l-0 border-input',
            vertical.value && 'order-1 w-full rounded-t-lg border border-b-0 border-input py-2',
            props.incrementButtonClass
        )
    );
    const decrementClass = computed(() =>
        cn(
            buttonClass,
            stacked.value && 'relative w-10 flex-auto rounded-br-[calc(var(--radius-lg)-1px)] border-0 p-0',
            horizontal.value && 'order-1 w-10 rounded-l-lg border border-r-0 border-input',
            vertical.value && 'order-3 w-full rounded-b-lg border border-t-0 border-input py-2',
            props.decrementButtonClass
        )
    );
    const incrementIconClass = computed(() => cn(props.incrementIcon, props.incrementButtonIcon) || undefined);
    const decrementIconClass = computed(() => cn(props.decrementIcon, props.decrementButtonIcon) || undefined);
    const incrementIconSlot = computed(() => (slots.incrementicon ? 'incrementicon' : 'incrementbuttonicon'));
    const decrementIconSlot = computed(() => (slots.decrementicon ? 'decrementicon' : 'decrementbuttonicon'));

    defineExpose({ getFormatter: () => numberFormat.value.formatter });
</script>

<template>
    <span
        v-bind="attrs"
        :class="cn('relative inline-flex', props.fluid && 'w-full', vertical && 'flex-col', props.class)"
        data-slot="input-number"
        :data-filled="filled || props.allowEmpty === false || undefined"
        :data-focus="focused || undefined"
        :data-layout="props.showButtons ? props.buttonLayout : undefined"
    >
        <input
            :id="props.inputId"
            ref="input"
            type="text"
            role="spinbutton"
            :name="props.name"
            :class="inputClasses"
            :style="props.inputStyle"
            :aria-valuemin="props.min ?? undefined"
            :aria-valuemax="props.max ?? undefined"
            :aria-valuenow="value ?? undefined"
            :inputmode="props.mode === 'decimal' && !props.minFractionDigits ? 'numeric' : 'decimal'"
            :disabled="props.disabled"
            :readonly="props.readonly"
            :placeholder="props.placeholder"
            :aria-labelledby="props.ariaLabelledby"
            :aria-label="props.ariaLabel"
            :required="props.required"
            :aria-invalid="props.invalid || undefined"
            data-slot="input-number-input"
            @input="onInput"
            @keydown="onKeydown"
            @keypress="onKeypress"
            @paste="onPaste"
            @click="onClick"
            @focus="onFocus"
            @blur="onBlur"
        />
        <template v-if="props.showClear && props.buttonLayout !== 'vertical'">
            <slot name="clearicon" class="absolute top-1/2 -mt-2" :clearCallback="onClearClick">
                <IconTimes
                    :class="cn('absolute top-1/2 size-4 -mt-2 cursor-pointer text-muted-foreground', stacked || horizontal ? 'right-12' : 'right-2.5')"
                    :style="{ display: clearHidden ? 'none' : 'block' }"
                    data-slot="input-number-clear"
                    @click="onClearClick"
                />
            </slot>
        </template>
        <span v-if="stacked" class="absolute top-px right-px z-[1] flex h-[calc(100%-2px)] flex-col" data-slot="input-number-button-group">
            <slot name="incrementbutton" :listeners="upButtonListeners">
                <InputNumberButton kind="increment" :class="incrementClass" :disabled="props.disabled" :at-bound="atMax" :icon="incrementIconClass" v-on="upButtonListeners">
                    <template v-if="slots[incrementIconSlot]" #icon><slot :name="incrementIconSlot" /></template>
                </InputNumberButton>
            </slot>
            <slot name="decrementbutton" :listeners="downButtonListeners">
                <InputNumberButton kind="decrement" :class="decrementClass" :disabled="props.disabled" :at-bound="atMin" :icon="decrementIconClass" v-on="downButtonListeners">
                    <template v-if="slots[decrementIconSlot]" #icon><slot :name="decrementIconSlot" /></template>
                </InputNumberButton>
            </slot>
        </span>
        <!-- PrimeVue renders these two slots outside the group too, so a custom button slot would show twice in the
             stacked layout; here it renders once, in the group. -->
        <template v-else>
            <slot name="incrementbutton" :listeners="upButtonListeners">
                <InputNumberButton v-if="props.showButtons" kind="increment" :class="incrementClass" :disabled="props.disabled" :at-bound="atMax" :icon="incrementIconClass" v-on="upButtonListeners">
                    <template v-if="slots[incrementIconSlot]" #icon><slot :name="incrementIconSlot" /></template>
                </InputNumberButton>
            </slot>
            <slot name="decrementbutton" :listeners="downButtonListeners">
                <InputNumberButton v-if="props.showButtons" kind="decrement" :class="decrementClass" :disabled="props.disabled" :at-bound="atMin" :icon="decrementIconClass" v-on="downButtonListeners">
                    <template v-if="slots[decrementIconSlot]" #icon><slot :name="decrementIconSlot" /></template>
                </InputNumberButton>
            </slot>
        </template>
    </span>
</template>
