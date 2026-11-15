import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { all, click, day, mountDatePicker, openOverlay, overlay, press, slot, text, wait } from '@/test/datePicker';
import { fakeToday } from '@/test/today';
import { unmountTracked } from '@/test/tracked';

vi.stubEnv('TZ', 'America/Los_Angeles');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
    fakeToday(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const chosen = new Date(2026, 10, 14);

describe('DatePicker month and year views (B70)', () => {
    it('runs in the stubbed zone, west of UTC', () => {
        expect(new Date(2026, 10, 14).getTimezoneOffset()).toBe(480);
    });

    it('heads the day grid with month and year buttons between the navigators', () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        expect(text(slot('date-picker-select-month'))).toBe('November');
        expect(slot('date-picker-select-month').getAttribute('aria-label')).toBe('Choose Month');
        expect(text(slot('date-picker-select-year'))).toBe('2026');
        expect(slot('date-picker-select-year').getAttribute('aria-label')).toBe('Choose Year');
        expect(slot('date-picker-prev').getAttribute('aria-label')).toBe('Previous Month');
        expect(slot('date-picker-next').getAttribute('aria-label')).toBe('Next Month');
    });

    it('moves a month with the navigators, and a year with Shift held', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        await click(slot('date-picker-next'));
        expect(text(slot('date-picker-select-month'))).toBe('December');
        await click(slot('date-picker-next'));
        expect(text(slot('date-picker-select-month'))).toBe('January');
        expect(text(slot('date-picker-select-year'))).toBe('2027');
        await click(slot('date-picker-prev'), { shiftKey: true });
        expect(text(slot('date-picker-select-month'))).toBe('January');
        expect(text(slot('date-picker-select-year'))).toBe('2026');
    });

    it('opens the month view from the month button, picks a month and returns to the day grid', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        await click(slot('date-picker-select-month'));
        expect(document.querySelector('[data-slot=calendar-cell-trigger]')).toBeNull();
        expect(document.querySelector('[data-slot=date-picker-select-month]')).toBeNull();
        const months = all('date-picker-month');
        expect(months.map(text)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
        expect(months.filter((m) => m.hasAttribute('data-selected')).map(text)).toEqual(['Nov']);
        expect(slot('date-picker-prev').getAttribute('aria-label')).toBe('Previous Year');
        expect(slot('date-picker-next').getAttribute('aria-label')).toBe('Next Year');

        await click(slot('date-picker-prev'));
        expect(text(slot('date-picker-select-year'))).toBe('2025');
        expect(all('date-picker-month').some((m) => m.hasAttribute('data-selected'))).toBe(false);

        await click(all('date-picker-month')[2]!);
        expect(text(slot('date-picker-select-month'))).toBe('March');
        expect(text(slot('date-picker-select-year'))).toBe('2025');
        expect(day('2025-03-01').hasAttribute('data-outside-view')).toBe(false);
    });

    it('opens the year view from the year button, a decade at a time, and goes on to the month view', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        await click(slot('date-picker-select-year'));
        expect(document.querySelector('[data-slot=date-picker-select-year]')).toBeNull();
        expect(document.querySelector('[data-slot=date-picker-select-month]')).toBeNull();
        expect(text(slot('date-picker-decade'))).toBe('2020 - 2029');
        const years = all('date-picker-year');
        expect(years.map(text)).toEqual(['2020', '2021', '2022', '2023', '2024', '2025', '2026', '2027', '2028', '2029']);
        expect(years.filter((y) => y.hasAttribute('data-selected')).map(text)).toEqual(['2026']);
        expect(slot('date-picker-prev').getAttribute('aria-label')).toBe('Previous Decade');
        expect(slot('date-picker-next').getAttribute('aria-label')).toBe('Next Decade');

        await click(slot('date-picker-next'));
        expect(text(slot('date-picker-decade'))).toBe('2030 - 2039');
        await click(all('date-picker-year')[1]!);
        expect(all('date-picker-month')).toHaveLength(12);
        expect(text(slot('date-picker-select-year'))).toBe('2031');
        await click(all('date-picker-month')[5]!);
        expect(text(slot('date-picker-select-month'))).toBe('June');
        expect(text(slot('date-picker-select-year'))).toBe('2031');
    });

    it('moves focus into the new view when the button that opened it goes away', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        const monthButton = slot('date-picker-select-month');
        monthButton.focus();
        await click(monthButton);
        await nextTick();
        expect(text(document.activeElement)).toBe('Nov');
        await click(all('date-picker-month')[2]!);
        await nextTick();
        // March holds neither the chosen day nor today, so the 1st takes focus (initFocusableCell).
        expect(document.activeElement).toBe(day('2026-03-01'));
    });

    it('moves through the month view with the arrow keys, into the next and previous year at the ends', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        await click(slot('date-picker-select-month'));
        await nextTick();
        const months = () => all('date-picker-month');
        press(months()[10]!, 'ArrowRight');
        await nextTick();
        expect(document.activeElement).toBe(months()[11]);
        press(months()[11]!, 'ArrowRight');
        await nextTick();
        await nextTick();
        expect(text(slot('date-picker-select-year'))).toBe('2027');
        expect(document.activeElement).toBe(months()[0]);
        press(months()[0]!, 'ArrowDown');
        await nextTick();
        expect(document.activeElement).toBe(months()[3]);
        press(months()[3]!, 'ArrowUp');
        await nextTick();
        expect(document.activeElement).toBe(months()[0]);
        press(months()[0]!, 'ArrowUp');
        await nextTick();
        expect(document.activeElement).toBe(months()[0]);
        press(months()[0]!, 'ArrowLeft');
        await nextTick();
        await nextTick();
        expect(text(slot('date-picker-select-year'))).toBe('2026');
        expect(document.activeElement).toBe(months()[11]);
        press(months()[11]!, 'PageDown');
        await nextTick();
        await nextTick();
        expect(text(slot('date-picker-select-year'))).toBe('2027');
        expect(document.activeElement).toBe(months()[0]);
    });

    it('moves through the year view two to a row, into the previous decade at the start', async () => {
        mountDatePicker({ inline: true, modelValue: chosen });
        await click(slot('date-picker-select-year'));
        await nextTick();
        const years = () => all('date-picker-year');
        press(years()[6]!, 'ArrowDown');
        await nextTick();
        expect(document.activeElement).toBe(years()[8]);
        press(years()[8]!, 'ArrowUp');
        await nextTick();
        expect(document.activeElement).toBe(years()[6]);
        press(years()[0]!, 'ArrowLeft');
        await nextTick();
        await nextTick();
        expect(text(slot('date-picker-decade'))).toBe('2010 - 2019');
        expect(document.activeElement).toBe(years()[9]);
    });

    it('returns to the day grid when the overlay closes', async () => {
        mountDatePicker({ modelValue: chosen });
        await openOverlay();
        await click(slot('date-picker-select-month'));
        expect(all('date-picker-month')).toHaveLength(12);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        await wait(20);
        await nextTick();
        expect(overlay()).toBeNull();
        await openOverlay();
        expect(document.querySelector('[data-slot=date-picker-month]')).toBeNull();
        expect(text(slot('date-picker-select-month'))).toBe('November');
    });

    it('disables the navigators and view buttons when the picker is disabled', () => {
        mountDatePicker({ inline: true, disabled: true });
        for (const name of ['date-picker-prev', 'date-picker-next', 'date-picker-select-month', 'date-picker-select-year']) expect((slot(name) as HTMLButtonElement).disabled).toBe(true);
    });
});
