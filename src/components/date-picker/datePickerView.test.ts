import { CalendarDate } from '@internationalized/date';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { decadeOf, navigate, toCalendarDate, toLocalDate, viewDateFor, weekDayNames } from './datePickerView';

// East of UTC, so a conversion through UTC would land on the previous day.
vi.stubEnv('TZ', 'Pacific/Auckland');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

const today = new Date(2026, 10, 14);

describe('date conversions', () => {
    it('keeps the local calendar day both ways', () => {
        expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-780);
        expect(toCalendarDate(new Date(2026, 0, 1)).toString()).toBe('2026-01-01');
        const back = toLocalDate(new CalendarDate(2026, 1, 1));
        expect([back.getFullYear(), back.getMonth(), back.getDate(), back.getHours()]).toEqual([2026, 0, 1, 0]);
    });
});

describe('viewDateFor', () => {
    it('lands on the selected day, else today, else the 1st (initFocusableCell)', () => {
        expect(viewDateFor(2026, 3, new Date(2026, 2, 9), today).toString()).toBe('2026-03-09');
        expect(viewDateFor(2026, 11, new Date(2026, 2, 9), today).toString()).toBe('2026-11-14');
        expect(viewDateFor(2026, 4, null, today).toString()).toBe('2026-04-01');
    });
});

describe('navigate', () => {
    const date = new CalendarDate(2026, 1, 14);

    it('moves a month in the day grid, across the year', () => {
        expect(navigate('date', date, -1, false, null).toString()).toBe('2025-12-01');
        expect(navigate('date', new CalendarDate(2026, 12, 3), 1, false, null).toString()).toBe('2027-01-01');
    });

    it('moves a year with Shift in the day grid and in the month view, a decade in the year view', () => {
        expect(navigate('date', date, 1, true, null).toString()).toBe('2027-01-01');
        expect(navigate('month', date, -1, false, null).toString()).toBe('2025-01-01');
        expect(navigate('year', date, 1, false, null).toString()).toBe('2036-01-01');
    });
});

describe('decadeOf and weekDayNames', () => {
    it('lists the decade from its round year', () => {
        expect(decadeOf(2026)).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029]);
        expect(decadeOf(2030)[0]).toBe(2030);
    });

    it('rotates the names to the first day of the week', () => {
        const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
        expect(weekDayNames(names, 0)).toEqual(names);
        expect(weekDayNames(names, 1)).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    });
});
