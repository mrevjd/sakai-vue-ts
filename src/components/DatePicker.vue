<script setup lang="ts">
    import { onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
    import { IconCalendar } from '@/components/icons';
    import DatePickerPanel from '@/components/date-picker/DatePickerPanel.vue';
    import PopoverContentId from '@/components/date-picker/PopoverContentId.vue';
    import { viewDateFor, type DatePickerView } from '@/components/date-picker/datePickerView';
    import { cn } from '@/lib/utils';
    import { formatDate, parseDate } from '@/utils/dateFormat';

    // PrimeVue's DatePicker in single selection: a text field the date can be typed into (manualInput), which opens
    // the calendar on focus (showOnFocus), with an optional button beside it (showIcon), or the calendar alone
    // (inline). The field is uncontrolled as PrimeVue's is: typing leaves the text alone, and blur or a model change
    // from outside writes the formatted model back.
    const props = withDefaults(
        defineProps<{
            showIcon?: boolean;
            showButtonBar?: boolean;
            dateFormat?: string;
            placeholder?: string;
            inline?: boolean;
            disabled?: boolean;
            class?: string;
        }>(),
        { showIcon: false, showButtonBar: false, dateFormat: 'mm/dd/yy', placeholder: '', inline: false, disabled: false, class: undefined }
    );

    const model = defineModel<Date | null>({ default: null });
    const open = ref(false);
    const view = ref<DatePickerView>('date');
    const text = ref(formatDate(model.value, props.dateFormat));
    const container = ref<HTMLElement | null>(null);
    const panel = ref<InstanceType<typeof DatePickerPanel> | null>(null);
    const panelId = useId();
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    // PrimeVue's typeUpdate: the model change a keystroke made must not rewrite the text being typed.
    let typeUpdate = false;

    function field(): HTMLInputElement | null {
        return container.value?.querySelector<HTMLInputElement>('[data-slot=date-picker-input]') ?? null;
    }

    // PrimeVue's updateCurrentMetaData: every model change brings the view to the chosen month, or today's.
    function viewDateOf(value: Date | null) {
        const shown = value ?? new Date();
        return viewDateFor(shown.getFullYear(), shown.getMonth() + 1, value);
    }
    // Shallow: CalendarDate has private fields that a deep ref's unwrapped type drops.
    const viewDate = shallowRef(viewDateOf(model.value));
    watch(model, (value) => {
        viewDate.value = viewDateOf(value);
        if (!typeUpdate) text.value = formatDate(value, props.dateFormat);
        typeUpdate = false;
    });
    watch(
        () => props.dateFormat,
        (format) => {
            text.value = formatDate(model.value, format);
        }
    );

    // PrimeVue's onOverlayLeave puts the view back to the day grid for the next opening.
    watch(open, (isOpen) => {
        if (!isOpen) view.value = 'date';
    });

    function show(): void {
        if (!props.disabled) open.value = true;
    }

    function hide(): void {
        clearTimeout(hideTimer);
        open.value = false;
    }

    // PrimeVue's parseValue for one date: null for blank text, undefined for text that is not yet a whole date in
    // the format. parseDate throws for the second case, which while typing is expected rather than an error.
    function parseTyped(value: string): Date | null | undefined {
        if (value.trim().length === 0) return null;
        try {
            return parseDate(value, props.dateFormat);
        } catch {
            return undefined;
        }
    }

    // PrimeVue's onInput: a whole date (or blank text) becomes the model at once; anything else waits for more typing.
    function onInput(event: Event): void {
        text.value = (event.target as HTMLInputElement).value;
        const parsed = parseTyped(text.value);
        if (parsed === undefined) return;
        typeUpdate = true;
        model.value = parsed;
    }

    function onFocus(): void {
        show();
    }

    function onInputClick(): void {
        if (!open.value) show();
    }

    function onBlur(): void {
        text.value = formatDate(model.value, props.dateFormat);
    }

    // PrimeVue's onKeyDown on the field.
    function onKeydown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                if (open.value) {
                    event.preventDefault();
                    panel.value?.focusInitialCell();
                } else show();
                break;
            case 'Escape':
                // Stopped here so an enclosing overlay, such as a DataTable filter menu, stays open.
                if (open.value) {
                    hide();
                    event.preventDefault();
                    event.stopPropagation();
                }
                break;
            case 'Tab':
                if (open.value) hide();
                break;
            case 'Enter':
                if ((event.target as HTMLInputElement).value.trim() !== '' && parseTyped((event.target as HTMLInputElement).value) !== undefined) hide();
                break;
        }
    }

    // PrimeVue's onButtonClick: opening goes through the field so typing can follow; a second press closes.
    function onButtonClick(): void {
        if (props.disabled) return;
        if (open.value) {
            hide();
            return;
        }
        field()?.focus();
        show();
    }

    // PrimeVue's isOutsideClicked leaves out the picker's own root, so pressing the field or its button while the
    // calendar is open does not hide it; Reka would treat both as outside the popover.
    function onInteractOutside(event: CustomEvent<{ originalEvent: Event }>): void {
        const target = event.detail.originalEvent.target;
        if (target instanceof Node && container.value?.contains(target)) event.preventDefault();
    }

    // PrimeVue's onOverlayKeyDown: Escape in the calendar hands focus back to the field as it closes.
    function onEscapeInPanel(): void {
        field()?.focus();
    }

    // PrimeVue's onDateSelect: a single pick sets the model (again, for the chosen day), refocuses the field, and
    // hides the overlay 150 ms later, so the new selection shows before it goes.
    function onSelect(date: Date): void {
        if (props.disabled) return;
        model.value = date;
        if (props.inline) return;
        field()?.focus();
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            open.value = false;
        }, 150);
    }

    function clear(): void {
        model.value = null;
        hide();
    }

    onBeforeUnmount(() => clearTimeout(hideTimer));
</script>

<template>
    <div v-if="props.inline" :class="cn('inline-flex flex-col gap-2 rounded-lg border border-border bg-card p-2', props.class)" data-slot="date-picker" data-inline="true">
        <DatePickerPanel v-model:view-date="viewDate" v-model:view="view" :model-value="model" :disabled="props.disabled" :show-button-bar="props.showButtonBar" @select="onSelect" @clear="clear" />
    </div>
    <Popover v-else v-model:open="open">
        <PopoverContentId :id="panelId" />
        <PopoverAnchor as-child>
            <div ref="container" :class="cn('relative inline-flex w-full', props.class)" data-slot="date-picker">
                <!-- inputmode none and the combobox attributes are PrimeVue's own, as rendered by its DatePicker. -->
                <Input
                    :model-value="text"
                    :placeholder="props.placeholder"
                    :disabled="props.disabled"
                    :class="cn('flex-1', props.showIcon && 'rounded-r-none')"
                    role="combobox"
                    autocomplete="off"
                    aria-autocomplete="none"
                    aria-haspopup="dialog"
                    :aria-expanded="open"
                    :aria-controls="open ? panelId : undefined"
                    inputmode="none"
                    data-slot="date-picker-input"
                    @input="onInput"
                    @click="onInputClick"
                    @focus="onFocus"
                    @blur="onBlur"
                    @keydown="onKeydown"
                />
                <Button
                    v-if="props.showIcon"
                    type="button"
                    variant="outline"
                    size="icon"
                    class="rounded-l-none border-l-0"
                    :disabled="props.disabled"
                    aria-label="Choose Date"
                    aria-haspopup="dialog"
                    :aria-expanded="open"
                    :aria-controls="panelId"
                    data-slot="date-picker-dropdown"
                    @click="onButtonClick"
                >
                    <IconCalendar />
                </Button>
            </div>
        </PopoverAnchor>
        <!-- Focus stays in the field on opening and is placed by the handlers above on closing, as PrimeVue does. -->
        <PopoverContent
            align="start"
            class="w-auto p-2"
            aria-modal="true"
            aria-label="Choose Date"
            data-slot="date-picker-content"
            @open-auto-focus.prevent
            @close-auto-focus.prevent
            @interact-outside="onInteractOutside"
            @escape-key-down="onEscapeInPanel"
        >
            <DatePickerPanel ref="panel" v-model:view-date="viewDate" v-model:view="view" :model-value="model" :disabled="props.disabled" :show-button-bar="props.showButtonBar" @select="onSelect" @clear="clear" />
        </PopoverContent>
    </Popover>
</template>
