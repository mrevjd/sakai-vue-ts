import { afterAll, describe, expect, it, vi } from 'vitest';
import { formatDate, parseDate } from './dateFormat';

// A zone whose clocks once skipped midnight: São Paulo began DST at 00:00 on 2018-11-04 (to 01:00) and ended it
// at 00:00 on 2018-02-18 (back to 23:00 on the 17th). Brazil dropped DST in 2019.
vi.stubEnv('TZ', 'America/Sao_Paulo');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

function ymd(value: Date | null): [number, number, number] | null {
    return value ? [value.getFullYear(), value.getMonth() + 1, value.getDate()] : null;
}

describe('parseDate and formatDate across DST changes', () => {
    it('runs in the stubbed zone, with summer and winter offsets', () => {
        expect(new Date(2018, 6, 1).getTimezoneOffset()).toBe(180);
        expect(new Date(2018, 11, 1).getTimezoneOffset()).toBe(120);
    });

    it('reads the day whose midnight did not exist as that day, at the first hour it had', () => {
        const parsed = parseDate('11/04/2018', 'mm/dd/yy');
        expect(ymd(parsed)).toEqual([2018, 11, 4]);
        expect(parsed!.getHours()).toBe(new Date(2018, 10, 4).getHours());
        expect(formatDate(parsed, 'mm/dd/yy')).toBe('11/04/2018');
    });

    it('reads the days either side of the repeated hour as themselves', () => {
        expect(ymd(parseDate('02/17/2018', 'mm/dd/yy'))).toEqual([2018, 2, 17]);
        expect(ymd(parseDate('02/18/2018', 'mm/dd/yy'))).toEqual([2018, 2, 18]);
        expect(ymd(parseDate('2018 308', 'yy o'))).toEqual([2018, 11, 4]);
    });

    it('round-trips every day of 2018', () => {
        for (let day = new Date(2018, 0, 1); day.getFullYear() === 2018; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
            const text = formatDate(day, 'mm/dd/yy');
            expect(formatDate(parseDate(text, 'mm/dd/yy'), 'mm/dd/yy')).toBe(text);
        }
    });
});
