import { CalendarDate } from '@internationalized/date';

// PrimeVue's currentView: the day grid, the twelve months of a year, or the ten years of a decade.
export type DatePickerView = 'date' | 'month' | 'year';

// The page keeps native Dates, as with PrimeVue; Reka's calendar speaks CalendarDate. Both conversions go through
// the local calendar fields, never through UTC, so a date cannot move a day in a zone away from UTC.
export function toCalendarDate(date: Date): CalendarDate {
    return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function toLocalDate(date: CalendarDate): Date {
    return new Date(date.year, date.month - 1, date.day);
}

/**
 * The view date for a month, with the day PrimeVue's initFocusableCell means to give the grid's one tabbable cell:
 * the selected day when it is in that month, else today when it is, else the 1st. Reka makes the placeholder's
 * day the tabbable one, so setting the day here gives that cell. (PrimeVue 4.5.5 looks for the selected day by
 * `span[data-p-selected="true"]`, an attribute its day cells no longer carry, so when run it skips to today or
 * the 1st; that miss is not copied.)
 */
export function viewDateFor(year: number, month: number, selected: Date | null, today: Date = new Date()): CalendarDate {
    if (selected && selected.getFullYear() === year && selected.getMonth() + 1 === month) return new CalendarDate(year, month, selected.getDate());
    if (today.getFullYear() === year && today.getMonth() + 1 === month) return new CalendarDate(year, month, today.getDate());
    return new CalendarDate(year, month, 1);
}

/**
 * PrimeVue's navBackward and navForward: a year in the month view, a decade in the year view, and a month in the
 * day grid unless Shift is held, which moves a year there too.
 */
export function navigate(view: DatePickerView, date: CalendarDate, direction: -1 | 1, shiftKey: boolean, selected: Date | null): CalendarDate {
    let year = date.year;
    let month = date.month;
    if (view === 'month' || (view === 'date' && shiftKey)) year += direction;
    else if (view === 'year') year += 10 * direction;
    else {
        month += direction;
        if (month === 0) {
            month = 12;
            year -= 1;
        } else if (month === 13) {
            month = 1;
            year += 1;
        }
    }
    return viewDateFor(year, month, selected);
}

// PrimeVue's yearPickerValues: the decade holding the year, from its round year.
export function decadeOf(year: number): number[] {
    const base = year - (year % 10);
    return Array.from({ length: 10 }, (_, i) => base + i);
}

// PrimeVue's weekDays: dayNamesMin from the first day of the week.
export function weekDayNames(names: string[], firstDayOfWeek: number): string[] {
    return Array.from({ length: 7 }, (_, i) => names[(firstDayOfWeek + i) % 7]!);
}
