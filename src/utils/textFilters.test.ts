import { describe, expect, it } from 'vitest';
import { TEXT_MATCH_MODES, textFilters } from './textFilters';

const { startsWith, contains, notContains, endsWith, equals, notEquals } = textFilters;

describe('textFilters (@primevue/core FilterService text filters)', () => {
    it('names the six text modes', () => {
        expect([...TEXT_MATCH_MODES]).toEqual(['startsWith', 'contains', 'notContains', 'endsWith', 'equals', 'notEquals']);
    });

    it('passes every value for an undefined, null or empty filter, except notEquals, which passes none', () => {
        for (const filter of [undefined, null, '']) {
            for (const mode of ['startsWith', 'contains', 'notContains', 'endsWith', 'equals'] as const) {
                expect(textFilters[mode]('x', filter), `${mode} ${String(filter)}`).toBe(true);
                expect(textFilters[mode](null, filter), `${mode} null value`).toBe(true);
            }
            expect(notEquals('x', filter)).toBe(false);
            expect(notEquals(null, filter)).toBe(false);
        }
    });

    it('does not trim the filter: a space is a real filter', () => {
        expect(contains('ab', ' ')).toBe(false);
        expect(contains('a b', ' ')).toBe(true);
    });

    it('fails a null or undefined value in every mode but notEquals, which passes it', () => {
        for (const mode of ['startsWith', 'contains', 'notContains', 'endsWith', 'equals'] as const) {
            expect(textFilters[mode](null, 'a'), mode).toBe(false);
            expect(textFilters[mode](undefined, 'a'), mode).toBe(false);
        }
        expect(notEquals(null, 'a')).toBe(true);
        expect(notEquals(undefined, 'a')).toBe(true);
    });

    it('folds accents and case on both sides', () => {
        expect(startsWith('Ébène', 'eb')).toBe(true);
        expect(contains("Côte d'Ivoire", 'COTE')).toBe(true);
        expect(notContains("Côte d'Ivoire", 'COTE')).toBe(false);
        expect(endsWith('Zürich', 'RICH')).toBe(true);
        expect(equals('Ålesund', 'alesund')).toBe(true);
        expect(notEquals('Ålesund', 'alesund')).toBe(false);
    });

    it('matches numbers through their string form', () => {
        expect(startsWith(1234, 12)).toBe(true);
        expect(equals(10, '10')).toBe(true);
        expect(notEquals(10, '11')).toBe(true);
    });

    it('compares by getTime when both sides have one, as FilterService duck-types Dates', () => {
        expect(equals(new Date(2020, 0, 1), new Date(2020, 0, 1))).toBe(true);
        expect(notEquals(new Date(2020, 0, 1), new Date(2020, 0, 2))).toBe(true);
        const stamp = { getTime: () => 5, toString: () => 'five' };
        expect(equals(stamp, { getTime: () => 5, toString: () => 'other' })).toBe(true);
        // Only one side has getTime, so both are compared as text.
        expect(equals(stamp, 'FIVE')).toBe(true);
    });

    it('endsWith finds the filter only at the end, and never for a filter longer than the value', () => {
        expect(endsWith('banana', 'na')).toBe(true);
        expect(endsWith('banana', 'nab')).toBe(false);
        expect(endsWith('na', 'banana')).toBe(false);
    });

    it('lowercases with the locale on both sides', () => {
        // Under Turkish a capital I lowercases to a dotless ı.
        expect(contains('TITLE', 'title')).toBe(true);
        expect(contains('TITLE', 'title', 'tr')).toBe(false);
        expect(equals('TITLE', 'title')).toBe(true);
        expect(equals('TITLE', 'title', 'tr')).toBe(false);
    });
});
