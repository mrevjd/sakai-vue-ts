import { describe, expect, it } from 'vitest';
import type { Row } from '@tanstack/vue-table';
import type { DataTableFeatures } from './features';
import { matchModeFilter, matchModeFns, type MatchModeFilterValue } from './filters';

type AnyRow = Row<DataTableFeatures, Record<string, unknown>>;

function row(cell: unknown): AnyRow {
    return { getValue: () => cell } as unknown as AnyRow;
}

function run(cell: unknown, filter: MatchModeFilterValue): boolean {
    return matchModeFilter(row(cell), 'col', filter);
}

describe('matchModeFns', () => {
    it('text modes are case-insensitive', () => {
        expect(run('James Butt', { matchMode: 'startsWith', value: 'ja' })).toBe(true);
        expect(run('James Butt', { matchMode: 'contains', value: 'BUTT' })).toBe(true);
        expect(run('James Butt', { matchMode: 'notContains', value: 'x' })).toBe(true);
        expect(run('James Butt', { matchMode: 'endsWith', value: 'tt' })).toBe(true);
        expect(run('James Butt', { matchMode: 'equals', value: 'james butt' })).toBe(true);
        expect(run('James Butt', { matchMode: 'notEquals', value: 'james butt' })).toBe(false);
    });

    it('numeric modes compare numbers', () => {
        expect(run(70663, { matchMode: 'equals', value: 70663 })).toBe(true);
        expect(run(5, { matchMode: 'lt', value: 10 })).toBe(true);
        expect(run(10, { matchMode: 'lte', value: 10 })).toBe(true);
        expect(run(11, { matchMode: 'gt', value: 10 })).toBe(true);
        expect(run(10, { matchMode: 'gte', value: 10 })).toBe(true);
        expect(run(50, { matchMode: 'between', value: [0, 100] })).toBe(true);
        expect(run(150, { matchMode: 'between', value: [0, 100] })).toBe(false);
    });

    it('date modes compare calendar days and accept Date or ISO string cells', () => {
        const day = new Date(2020, 4, 15, 13, 0);
        expect(run(new Date(2020, 4, 15, 9, 0), { matchMode: 'dateIs', value: day })).toBe(true);
        expect(run('2020-05-15T00:00:00', { matchMode: 'dateIs', value: day })).toBe(true);
        expect(run(new Date(2020, 4, 16), { matchMode: 'dateIsNot', value: day })).toBe(true);
        expect(run(new Date(2020, 4, 14), { matchMode: 'dateBefore', value: day })).toBe(true);
        expect(run(new Date(2020, 4, 16), { matchMode: 'dateAfter', value: day })).toBe(true);
    });

    it('in matches any of the given options, comparing objects by their fields', () => {
        const amy = { name: 'Amy Elsner', image: 'amyelsner.png' };
        expect(run(amy, { matchMode: 'in', value: [{ name: 'Amy Elsner', image: 'amyelsner.png' }] })).toBe(true);
        expect(run(amy, { matchMode: 'in', value: [{ name: 'Anna Fali', image: 'annafali.png' }] })).toBe(false);
        expect(run('qualified', { matchMode: 'in', value: ['new', 'qualified'] })).toBe(true);
    });

    it('in compares object options by value, whatever order their fields were written in', () => {
        const amy = { name: 'Amy Elsner', image: 'amyelsner.png', tags: ['a', 'b'] };
        expect(run(amy, { matchMode: 'in', value: [{ tags: ['a', 'b'], image: 'amyelsner.png', name: 'Amy Elsner' }] })).toBe(true);
        expect(run(amy, { matchMode: 'in', value: [{ name: 'Amy Elsner', image: 'amyelsner.png', tags: ['b', 'a'] }] })).toBe(false);
        expect(run({ day: new Date(2024, 0, 1) }, { matchMode: 'in', value: [{ day: new Date(2024, 0, 2) }] })).toBe(false);
        expect(run({ day: new Date(2024, 0, 1) }, { matchMode: 'in', value: [{ day: new Date(2024, 0, 1) }] })).toBe(true);
    });

    it('passes every row when the filter value is empty', () => {
        expect(run('anything', { matchMode: 'contains', value: '' })).toBe(true);
        expect(run('anything', { matchMode: 'contains', value: null })).toBe(true);
        expect(run('anything', { matchMode: 'in', value: [] })).toBe(true);
        expect(matchModeFilter(row('anything'), 'col', undefined)).toBe(true);
    });

    it('folds accents on both sides in the text modes, as FilterService does', () => {
        expect(run('Café', { matchMode: 'contains', value: 'cafe' })).toBe(true);
        expect(run('Cafe', { matchMode: 'contains', value: 'CAFÉ' })).toBe(true);
        expect(run('Émile', { matchMode: 'startsWith', value: 'em' })).toBe(true);
        expect(run('Noël', { matchMode: 'endsWith', value: 'el' })).toBe(true);
        expect(run('Noël', { matchMode: 'equals', value: 'noel' })).toBe(true);
        expect(run('Noël', { matchMode: 'notEquals', value: 'noel' })).toBe(false);
        expect(run('Noël', { matchMode: 'notContains', value: 'oe' })).toBe(false);
    });

    it('fails a null or undefined cell in every text mode but notEquals', () => {
        for (const matchMode of ['contains', 'startsWith', 'endsWith', 'notContains', 'equals'] as const) {
            expect(run(null, { matchMode, value: 'x' })).toBe(false);
            expect(run(undefined, { matchMode, value: 'x' })).toBe(false);
        }
        expect(run(null, { matchMode: 'notEquals', value: 'x' })).toBe(true);
    });

    it('fails a null cell in the numeric comparisons', () => {
        for (const matchMode of ['lt', 'lte', 'gt', 'gte'] as const) expect(run(null, { matchMode, value: 10 })).toBe(false);
    });

    // FilterService.notEquals returns false for an empty filter, and the DataTable drops only null constraints.
    it('rejects every row under notEquals with an empty string, but drops a null or undefined value', () => {
        expect(run('anything', { matchMode: 'notEquals', value: '' })).toBe(false);
        expect(run('anything', { matchMode: 'notEquals', value: null })).toBe(true);
        expect(run('anything', { matchMode: 'notEquals', value: undefined })).toBe(true);
    });

    // FilterService.between: a missing bound passes every row, a null cell fails, values compare with <=.
    it('matches between as FilterService does', () => {
        expect(run(null, { matchMode: 'between', value: [0, 100] })).toBe(false);
        expect(run(undefined, { matchMode: 'between', value: [0, 100] })).toBe(false);
        expect(run(500, { matchMode: 'between', value: [null, 100] })).toBe(true);
        expect(run(-5, { matchMode: 'between', value: [0, undefined] })).toBe(true);
        expect(run(null, { matchMode: 'between', value: [null, 100] })).toBe(true);
        expect(run(0, { matchMode: 'between', value: [0, 0] })).toBe(true);
        expect(run(new Date(2024, 0, 2), { matchMode: 'between', value: [new Date(2024, 0, 1), new Date(2024, 0, 3)] })).toBe(true);
        expect(run(new Date(2024, 0, 5), { matchMode: 'between', value: [new Date(2024, 0, 1), new Date(2024, 0, 3)] })).toBe(false);
    });

    it('exposes one function per match mode', () => {
        expect(Object.keys(matchModeFns).sort()).toEqual(['between', 'contains', 'dateAfter', 'dateBefore', 'dateIs', 'dateIsNot', 'endsWith', 'equals', 'gt', 'gte', 'in', 'lt', 'lte', 'notContains', 'notEquals', 'startsWith']);
    });
});

describe('multi-rule filters', () => {
    it('requires every rule under and, and any rule under or', () => {
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'and',
                constraints: [
                    { matchMode: 'startsWith', value: 'amy' },
                    { matchMode: 'endsWith', value: 'x' }
                ]
            })
        ).toBe(false);
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'or',
                constraints: [
                    { matchMode: 'startsWith', value: 'zed' },
                    { matchMode: 'contains', value: 'els' }
                ]
            })
        ).toBe(true);
    });

    it('treats a blank rule as a match, as PrimeVue does, so a blank rule under or matches every row', () => {
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'or',
                constraints: [
                    { matchMode: 'startsWith', value: 'zed' },
                    { matchMode: 'contains', value: '' }
                ]
            })
        ).toBe(true);
        expect(
            matchModeFilter(row('Amy Elsner'), 'col', {
                operator: 'and',
                constraints: [
                    { matchMode: 'startsWith', value: 'amy' },
                    { matchMode: 'contains', value: null }
                ]
            })
        ).toBe(true);
    });

    // getActiveFilters removes a null constraint before matching, so under or it does not count as a match.
    it('drops a rule with no value, so under or only the other rule decides', () => {
        const filter = (second: unknown) => ({
            operator: 'or' as const,
            constraints: [
                { matchMode: 'startsWith' as const, value: 'zed' },
                { matchMode: 'contains' as const, value: second }
            ]
        });
        expect(matchModeFilter(row('Amy Elsner'), 'col', filter(null))).toBe(false);
        expect(matchModeFilter(row('Amy Elsner'), 'col', filter(undefined))).toBe(false);
        expect(matchModeFilter(row('Amy Elsner'), 'col', { operator: 'or', constraints: [{ matchMode: 'contains', value: null }] })).toBe(true);
    });

    // PrimeVue's filter functions skip only undefined, null and '' (no trim); only its active-icon check trims.
    it('keeps a whitespace-only value as a real filter value, as PrimeVue does', () => {
        expect(matchModeFilter(row('Amy Elsner'), 'col', { matchMode: 'startsWith', value: '   ' })).toBe(false);
    });
});
