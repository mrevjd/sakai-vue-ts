<script setup lang="ts">
    import { CalendarDate, isSameDay, isSameMonth } from '@internationalized/date';
    import { CalendarRoot, type DateValue } from 'reka-ui';
    import { computed, nextTick, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { CalendarCell, CalendarCellTrigger, CalendarGrid, CalendarGridBody, CalendarGridHead, CalendarGridRow, CalendarHeadCell } from '@/components/ui/calendar';
    import { IconAngleLeft, IconAngleRight } from '@/components/icons';
    import { DAY_NAMES_MIN, MONTH_NAMES, MONTH_NAMES_SHORT } from '@/utils/dateFormat';
    import { decadeOf, navigate, toCalendarDate, toLocalDate, viewDateFor, weekDayNames, type DatePickerView } from './datePickerView';
    import { onDayGridKeydown } from './dayGridKeys';
    import { trapFocus } from './focusTrap';

    // PrimeVue's DatePicker panel: navigators either side of the month and year buttons, then the day grid, the
    // month view or the year view. Reka supplies the day grid with Enter and Space; the header, the two views, the
    // view state and the rest of the keyboard are PrimeVue's (switchToMonthView, switchToYearView, onMonthSelect,
    // onYearSelect, navBackward, navForward, onDateCellKeydown, onMonthCellKeydown, onYearCellKeydown, trapFocus).
    // `overlay` is set when the panel is the popover's, where Tab is trapped.
    const props = withDefaults(defineProps<{ modelValue: Date | null; disabled?: boolean; showButtonBar?: boolean; overlay?: boolean }>(), {
        disabled: false,
        showButtonBar: false,
        overlay: false
    });
    // PrimeVue's currentMonth and currentYear (held as Reka's placeholder, whose day is the grid's tabbable cell) and currentView.
    const viewDate = defineModel<CalendarDate>('viewDate', { required: true });
    const view = defineModel<DatePickerView>('view', { required: true });
    const emit = defineEmits<{ select: [date: Date]; clear: []; close: [] }>();

    // PrimeVue's firstDayOfWeek in its default locale.
    const FIRST_DAY_OF_WEEK = 0;
    const weekDays = weekDayNames(DAY_NAMES_MIN, FIRST_DAY_OF_WEEK);

    const root = ref<HTMLElement | null>(null);
    const calendarValue = computed(() => (props.modelValue ? toCalendarDate(props.modelValue) : undefined));
    const decade = computed(() => decadeOf(viewDate.value.year));

    const prevLabel = computed(() => (view.value === 'year' ? 'Previous Decade' : view.value === 'month' ? 'Previous Year' : 'Previous Month'));
    const nextLabel = computed(() => (view.value === 'year' ? 'Next Decade' : view.value === 'month' ? 'Next Year' : 'Next Month'));

    function onPlaceholder(value: DateValue): void {
        viewDate.value = new CalendarDate(value.year, value.month, value.day);
    }

    // preventDeselect: PrimeVue's single selection sets the clicked day again rather than clearing it, so a re-click
    // still reaches the parent as a pick (B73).
    function onPick(value: DateValue | DateValue[] | undefined): void {
        if (value && !Array.isArray(value)) emit('select', toLocalDate(new CalendarDate(value.year, value.month, value.day)));
    }

    function onToday(): void {
        emit('select', toLocalDate(toCalendarDate(new Date())));
    }

    function isOutside(day: DateValue, month: DateValue): boolean {
        return !isSameMonth(day, month);
    }

    // PrimeVue's isSelected for a day cell, other-month cells included, which carries the hidden live region.
    function isPicked(day: DateValue): boolean {
        return calendarValue.value !== undefined && isSameDay(day, calendarValue.value);
    }

    function isMonthSelected(index: number): boolean {
        return props.modelValue !== null && props.modelValue.getMonth() === index && props.modelValue.getFullYear() === viewDate.value.year;
    }

    function isYearSelected(year: number): boolean {
        return props.modelValue !== null && props.modelValue.getFullYear() === year;
    }

    // initFocusableCell: the selected month or year is the tabbable cell, else the first.
    const tabbableMonth = ref(0);
    const tabbableYear = ref(0);
    watch(
        [view, () => viewDate.value.year, () => props.modelValue],
        () => {
            const month = MONTH_NAMES_SHORT.findIndex((_, index) => isMonthSelected(index));
            tabbableMonth.value = month === -1 ? 0 : month;
            const year = decade.value.findIndex(isYearSelected);
            tabbableYear.value = year === -1 ? 0 : year;
        },
        { immediate: true }
    );

    function cells(name: 'date-picker-month' | 'date-picker-year'): HTMLElement[] {
        return [...(root.value?.querySelectorAll<HTMLElement>(`[data-slot=${name}]`) ?? [])];
    }

    function focusInitialCell(): void {
        if (view.value === 'date') root.value?.querySelector<HTMLElement>('[data-slot=calendar-cell-trigger][tabindex="0"]')?.focus();
        else if (view.value === 'month') cells('date-picker-month')[tabbableMonth.value]?.focus();
        else cells('date-picker-year')[tabbableYear.value]?.focus();
    }

    // The field's ArrowDown when open is PrimeVue's trapFocus from outside the panel: the view's tabbable cell.
    defineExpose({
        trapFocus: (event: KeyboardEvent) => {
            if (root.value) trapFocus(root.value, event);
        }
    });

    // PrimeVue refocuses after a view switch only when focus has left the panel, which happens when the button
    // that switched it is no longer rendered (the month button in the month view, a picked month or year cell).
    // Focus resting elsewhere, such as the input while the overlay closes, is left alone.
    watch(view, async () => {
        await nextTick();
        const active = document.activeElement;
        if (!active || active === document.body) focusInitialCell();
    });

    function nav(direction: -1 | 1, shiftKey: boolean): void {
        if (props.disabled) return;
        viewDate.value = navigate(view.value, viewDate.value, direction, shiftKey, props.modelValue);
    }

    // The day the grid's arrow keys reach becomes Reka's placeholder, so it is also the one tab stop.
    function focusDay(trigger: HTMLElement): void {
        const [year, month, day] = (trigger.getAttribute('data-value') ?? '').split('-').map(Number);
        if (year && month && day) viewDate.value = new CalendarDate(year, month, day);
        trigger.focus();
    }

    // PrimeVue's updateFocus after a keyboard page: the new grid's last selectable day going back, its first going on.
    async function pageDays(direction: -1 | 1, shiftKey: boolean): Promise<void> {
        if (props.disabled) return;
        nav(direction, shiftKey);
        await nextTick();
        const days = [...(root.value?.querySelectorAll<HTMLElement>('[data-slot=calendar-cell-trigger]:not([data-disabled])') ?? [])];
        const target = direction === -1 ? days[days.length - 1] : days[0];
        if (target) focusDay(target);
    }

    // Capture, so these keys never reach Reka's own day-cell handler, which would move by a day or a week.
    function onKeydownCapture(event: KeyboardEvent): void {
        if (view.value !== 'date' || props.disabled) return;
        const handled = onDayGridKeydown(event, { focus: focusDay, page: (direction, shiftKey) => void pageDays(direction, shiftKey), close: () => emit('close') });
        if (handled) event.stopPropagation();
    }

    // PrimeVue traps Tab on every cell and button of its overlay. Not inline: PrimeVue 4.5.5 does it there too, and
    // with every key's default prevented on its day cells, Tab never leaves an inline calendar; that keyboard trap
    // is not copied.
    function onKeydown(event: KeyboardEvent): void {
        if (event.code !== 'Tab' || !props.overlay || !root.value) return;
        trapFocus(root.value, event);
        // Reka's FocusScope around the popover content handles Tab on the same dispatch, ignores defaultPrevented,
        // and would wrap focus a second time when the trap has just landed on its first or last tabbable.
        event.stopPropagation();
    }

    function onNavClick(event: MouseEvent, direction: -1 | 1): void {
        event.preventDefault();
        nav(direction, event.shiftKey);
    }

    function onMonthSelect(index: number): void {
        viewDate.value = viewDateFor(viewDate.value.year, index + 1, props.modelValue);
        view.value = 'date';
    }

    function onYearSelect(year: number): void {
        viewDate.value = viewDateFor(year, viewDate.value.month, props.modelValue);
        view.value = 'month';
    }

    // onMonthCellKeydown and onYearCellKeydown: arrows move within the view, a row being three months or two
    // years; past either end, and with PageUp or PageDown, the view pages and focus lands on its last cell going
    // back or its first going forward. Enter and Space are the buttons' own click.
    async function onCellKeydown(event: KeyboardEvent, index: number, name: 'date-picker-month' | 'date-picker-year'): Promise<void> {
        const row = name === 'date-picker-month' ? 3 : 2;
        const list = cells(name);
        const focusAt = (target: number) => {
            const cell = list[target];
            if (!cell) return;
            if (name === 'date-picker-month') tabbableMonth.value = target;
            else tabbableYear.value = target;
            cell.focus();
        };
        const page = async (direction: -1 | 1) => {
            nav(direction, false);
            await nextTick();
            const fresh = cells(name);
            const target = direction === -1 ? fresh.length - 1 : 0;
            if (name === 'date-picker-month') tabbableMonth.value = target;
            else tabbableYear.value = target;
            fresh[target]?.focus();
        };
        switch (event.code) {
            case 'ArrowUp':
            case 'ArrowDown':
                event.preventDefault();
                focusAt(index + (event.code === 'ArrowDown' ? row : -row));
                break;
            case 'ArrowLeft':
                event.preventDefault();
                if (index > 0) focusAt(index - 1);
                else await page(-1);
                break;
            case 'ArrowRight':
                event.preventDefault();
                if (index < list.length - 1) focusAt(index + 1);
                else await page(1);
                break;
            case 'PageUp':
            case 'PageDown':
                if (event.shiftKey) return;
                await page(event.code === 'PageUp' ? -1 : 1);
                break;
        }
    }

    const viewButton = 'rounded-md px-2 py-1 font-semibold hover:text-primary disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
    const viewCell = 'rounded-md p-2 text-sm hover:bg-muted data-selected:bg-primary data-selected:text-primary-foreground disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
</script>

<template>
    <div ref="root" class="flex flex-col gap-2" data-slot="date-picker-panel" @keydown.capture="onKeydownCapture" @keydown="onKeydown">
        <div class="flex items-center justify-between gap-2" data-slot="date-picker-header">
            <Button type="button" variant="ghost" size="icon-sm" class="rounded-full" :disabled="props.disabled" :aria-label="prevLabel" data-slot="date-picker-prev" @click="onNavClick($event, -1)">
                <IconAngleLeft />
            </Button>
            <div class="flex items-center gap-1" data-slot="date-picker-title">
                <button v-if="view === 'date'" type="button" :class="viewButton" :disabled="props.disabled" aria-label="Choose Month" data-slot="date-picker-select-month" @click="view = 'month'">
                    {{ MONTH_NAMES[viewDate.month - 1] }}
                </button>
                <button v-if="view !== 'year'" type="button" :class="viewButton" :disabled="props.disabled" aria-label="Choose Year" data-slot="date-picker-select-year" @click="view = 'year'">
                    {{ viewDate.year }}
                </button>
                <span v-if="view === 'year'" class="px-2 py-1 font-semibold" data-slot="date-picker-decade">{{ decade[0] }} - {{ decade[decade.length - 1] }}</span>
            </div>
            <Button type="button" variant="ghost" size="icon-sm" class="rounded-full" :disabled="props.disabled" :aria-label="nextLabel" data-slot="date-picker-next" @click="onNavClick($event, 1)">
                <IconAngleRight />
            </Button>
        </div>

        <!-- disableDaysOutsideCurrentView: PrimeVue shows other-month days (showOtherMonths) but they are not
             selectable (selectOtherMonths is false), so they are inert (B72). -->
        <CalendarRoot
            v-if="view === 'date'"
            v-slot="{ grid }"
            :model-value="calendarValue"
            :placeholder="viewDate"
            :week-starts-on="FIRST_DAY_OF_WEEK"
            :disabled="props.disabled"
            prevent-deselect
            disable-days-outside-current-view
            data-slot="calendar"
            @update:placeholder="onPlaceholder"
            @update:model-value="onPick"
        >
            <CalendarGrid v-for="month in grid" :key="month.value.toString()">
                <CalendarGridHead>
                    <CalendarGridRow>
                        <!-- PrimeVue's dayNamesMin (Su to Sa); Reka's own weekday formats give S or Sun (B71). -->
                        <CalendarHeadCell v-for="name in weekDays" :key="name" :abbr="name">{{ name }}</CalendarHeadCell>
                    </CalendarGridRow>
                </CalendarGridHead>
                <CalendarGridBody>
                    <CalendarGridRow v-for="(weekDates, index) in month.rows" :key="`week-${index}`" class="mt-2 w-full">
                        <CalendarCell v-for="weekDate in weekDates" :key="weekDate.toString()" :date="weekDate">
                            <!-- Reka leaves an outside day's tabindex unset, which on the vendored button keeps it in
                                 the tab order; PrimeVue's other-month days are never tab stops. -->
                            <CalendarCellTrigger :day="weekDate" :month="month.value" v-bind="isOutside(weekDate, month.value) ? { tabindex: -1 } : {}" />
                            <div v-if="isPicked(weekDate)" class="sr-only" aria-live="polite" data-slot="date-picker-live">{{ weekDate.day }}</div>
                        </CalendarCell>
                    </CalendarGridRow>
                </CalendarGridBody>
            </CalendarGrid>
        </CalendarRoot>

        <div v-else-if="view === 'month'" class="grid grid-cols-3 gap-2" data-slot="date-picker-month-view">
            <button
                v-for="(name, index) in MONTH_NAMES_SHORT"
                :key="name"
                type="button"
                :class="viewCell"
                :tabindex="index === tabbableMonth ? 0 : -1"
                :disabled="props.disabled"
                :data-selected="isMonthSelected(index) || undefined"
                data-slot="date-picker-month"
                @click="onMonthSelect(index)"
                @keydown="onCellKeydown($event, index, 'date-picker-month')"
            >
                {{ name }}
                <span v-if="isMonthSelected(index)" class="sr-only" aria-live="polite" data-slot="date-picker-live">{{ name }}</span>
            </button>
        </div>

        <div v-else class="grid grid-cols-2 gap-2" data-slot="date-picker-year-view">
            <button
                v-for="(year, index) in decade"
                :key="year"
                type="button"
                :class="viewCell"
                :tabindex="index === tabbableYear ? 0 : -1"
                :disabled="props.disabled"
                :data-selected="isYearSelected(year) || undefined"
                data-slot="date-picker-year"
                @click="onYearSelect(year)"
                @keydown="onCellKeydown($event, index, 'date-picker-year')"
            >
                {{ year }}
                <span v-if="isYearSelected(year)" class="sr-only" aria-live="polite" data-slot="date-picker-live">{{ year }}</span>
            </button>
        </div>

        <div v-if="props.showButtonBar" class="flex justify-between border-t border-border pt-2" data-slot="date-picker-buttonbar">
            <Button type="button" variant="ghost" size="sm" data-slot="date-picker-today" @click="onToday">Today</Button>
            <Button type="button" variant="ghost" size="sm" data-slot="date-picker-clear" @click="emit('clear')">Clear</Button>
        </div>
    </div>
</template>
