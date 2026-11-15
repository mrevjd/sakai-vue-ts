import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDate, parseDate } from './dateFormat';

// A zone west of UTC, so a parse that went through UTC would land on the previous day.
vi.stubEnv('TZ', 'America/Los_Angeles');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

describe('formatDate', () => {
    const date = new Date(2020, 4, 6);

    it('understands PrimeVue tokens: dd mm yy y d m M MM D DD', () => {
        expect(formatDate(date, 'mm/dd/yy')).toBe('05/06/2020');
        expect(formatDate(date, 'd/m/y')).toBe('6/5/20');
        expect(formatDate(date, 'dd M yy')).toBe('06 May 2020');
        expect(formatDate(date, 'DD, MM d, yy')).toBe('Wednesday, May 6, 2020');
        expect(formatDate(date, 'D')).toBe('Wed');
    });

    it('leaves literal text and returns an empty string for null', () => {
        expect(formatDate(date, "'Day' dd")).toBe('Day 06');
        expect(formatDate(null, 'mm/dd/yy')).toBe('');
    });

    it('formats the day of the year, epoch milliseconds and a doubled quote as PrimeVue does', () => {
        expect(formatDate(date, 'o')).toBe('127');
        expect(formatDate(new Date(2020, 0, 5), 'oo')).toBe('005');
        expect(formatDate(date, '@')).toBe(String(date.getTime()));
        expect(formatDate(date, "dd''mm")).toBe("06'05");
        expect(formatDate(date, "'it''s' yy")).toBe("it's 2020");
    });

    // .NET ticks: 100 ns since 0001-01-01, offset by 621355968000000000 at the Unix epoch, in JS number arithmetic.
    it('formats the ticks token as PrimeVue does', () => {
        expect(formatDate(date, '!')).toBe(String(date.getTime() * 10000 + 621355968000000000));
    });

    it('pads a two-digit year below 10', () => {
        expect(formatDate(new Date(2005, 0, 1), 'y')).toBe('05');
    });
});

describe('parseDate', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 10, 14, 12));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    function ymd(value: Date | null): [number, number, number] | null {
        return value ? [value.getFullYear(), value.getMonth() + 1, value.getDate()] : null;
    }

    it('runs in a zone that is not UTC', () => {
        expect(new Date(2026, 10, 14).getTimezoneOffset()).toBe(480);
    });

    it('reads a typed mm/dd/yy date as that local calendar day at midnight', () => {
        const parsed = parseDate('11/14/2026', 'mm/dd/yy');
        expect(ymd(parsed)).toEqual([2026, 11, 14]);
        expect(parsed!.getHours()).toBe(0);
        expect(parsed!.getMinutes()).toBe(0);
    });

    it('accepts one-digit days and months, names in either case, and trailing whitespace', () => {
        expect(ymd(parseDate('1/5/2026', 'mm/dd/yy'))).toEqual([2026, 1, 5]);
        expect(ymd(parseDate('06 may 2020', 'dd M yy'))).toEqual([2020, 5, 6]);
        expect(ymd(parseDate('Wednesday, May 6, 2020', 'DD, MM d, yy'))).toEqual([2020, 5, 6]);
        expect(ymd(parseDate('11/14/2026  ', 'mm/dd/yy'))).toEqual([2026, 11, 14]);
    });

    it('returns null for empty text', () => {
        expect(parseDate('', 'mm/dd/yy')).toBeNull();
    });

    it('throws on text that is not a complete date in the format, as PrimeVue does', () => {
        expect(() => parseDate('11/1', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('11/14/20', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('11/14/20261', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('11-14-2026', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('xx/14/2026', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('06 Mai 2020', 'dd M yy')).toThrow();
    });

    it('rejects a day the month does not have', () => {
        expect(() => parseDate('02/30/2026', 'mm/dd/yy')).toThrow();
        expect(() => parseDate('13/01/2026', 'mm/dd/yy')).toThrow();
    });

    it('puts a two-digit year in this century up to ten years ahead, otherwise the last (shortYearCutoff +10)', () => {
        expect(ymd(parseDate('5/6/36', 'm/d/y'))).toEqual([2036, 5, 6]);
        expect(ymd(parseDate('5/6/37', 'm/d/y'))).toEqual([1937, 5, 6]);
    });

    it('defaults a missing year to the current one and reads a day of the year', () => {
        expect(ymd(parseDate('05/06', 'mm/dd'))).toEqual([2026, 5, 6]);
        expect(ymd(parseDate('2020 127', 'yy o'))).toEqual([2020, 5, 6]);
    });

    it('reads literal text and epoch milliseconds', () => {
        expect(ymd(parseDate('Day 06 05 2020', "'Day' dd mm yy"))).toEqual([2020, 5, 6]);
        expect(() => parseDate('Dag 06 05 2020', "'Day' dd mm yy")).toThrow();
        expect(ymd(parseDate(String(new Date(2020, 4, 6).getTime()), '@'))).toEqual([2020, 5, 6]);
    });

    it('reads ticks, a padded day of the year and doubled quotes', () => {
        const date = new Date(2020, 4, 6);
        expect(ymd(parseDate(formatDate(date, '!'), '!'))).toEqual([2020, 5, 6]);
        expect(ymd(parseDate('2020 005', 'yy oo'))).toEqual([2020, 1, 5]);
        expect(ymd(parseDate('2020 5', 'yy o'))).toEqual([2020, 1, 5]);
        expect(ymd(parseDate("06'05", "dd''mm"))).toEqual([2026, 5, 6]);
        expect(ymd(parseDate("it's 2020-05-06", "'it''s' yy-mm-dd"))).toEqual([2020, 5, 6]);
        expect(() => parseDate('06"05', "dd''mm")).toThrow();
    });

    it('takes shortYearCutoff as a number (the cutoff itself) or a string (offset from this year)', () => {
        expect(ymd(parseDate('5/6/50', 'm/d/y', 50))).toEqual([2050, 5, 6]);
        expect(ymd(parseDate('5/6/51', 'm/d/y', 50))).toEqual([1951, 5, 6]);
        expect(ymd(parseDate('5/6/46', 'm/d/y', '+20'))).toEqual([2046, 5, 6]);
        expect(ymd(parseDate('5/6/47', 'm/d/y', '+20'))).toEqual([1947, 5, 6]);
    });

    it('round-trips with formatDate', () => {
        for (const format of ['mm/dd/yy', 'dd M yy', 'DD, MM d, yy', 'd/m/y', "'on' dd.mm.yy", 'o yy']) {
            const date = new Date(2024, 1, 29);
            expect(ymd(parseDate(formatDate(date, format), format))).toEqual([2024, 2, 29]);
        }
    });
});
