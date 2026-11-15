import { describe, expect, it } from 'vitest';
import { filterOptions } from './filterOptions';

const countries = [
    { name: 'Australia', code: 'AU', region: { name: 'Oceania' } },
    { name: "Côte d'Ivoire", code: 'CI', region: { name: 'Africa' } },
    { name: 'Brazil', code: 'BR', region: { name: 'South America' } },
    { name: null, code: 'XX', region: null }
];

describe('filterOptions (PrimeVue FilterService.filter over option fields)', () => {
    it('keeps the options whose field contains the text, folding case and accents on both sides', () => {
        expect(filterOptions(countries, ['name'], 'COTE').map((c) => c.code)).toEqual(['CI']);
        expect(filterOptions(countries, ['name'], 'côte').map((c) => c.code)).toEqual(['CI']);
        expect(filterOptions(countries, ['name'], 'a').map((c) => c.code)).toEqual(['AU', 'BR']);
    });

    it('passes every option for an empty filter, and never matches a null field', () => {
        expect(filterOptions(countries, ['name'], '')).toEqual(countries);
        expect(filterOptions(countries, ['name'], 'x').map((c) => c.code)).toEqual([]);
    });

    it('matches on any of several fields, dotted paths included', () => {
        expect(filterOptions(countries, ['name', 'code'], 'br').map((c) => c.code)).toEqual(['BR']);
        expect(filterOptions(countries, ['region.name'], 'oce').map((c) => c.code)).toEqual(['AU']);
    });

    it('matches nothing on an object option when no field is named, as resolveFieldData returns null', () => {
        expect(filterOptions(countries, [undefined], 'a')).toEqual([]);
    });

    it('matches string options directly', () => {
        expect(filterOptions(['Rome', 'Paris', 'London'], [undefined], 'o')).toEqual(['Rome', 'London']);
    });

    it('supports the startsWith and endsWith match modes', () => {
        expect(filterOptions(countries, ['name'], 'bra', 'startsWith').map((c) => c.code)).toEqual(['BR']);
        expect(filterOptions(countries, ['name'], 'ia', 'startsWith')).toEqual([]);
        expect(filterOptions(countries, ['name'], 'LIA', 'endsWith').map((c) => c.code)).toEqual(['AU']);
    });

    it('supports the notContains, equals and notEquals modes FilterService also runs', () => {
        expect(filterOptions(countries, ['name'], 'a', 'notContains').map((c) => c.code)).toEqual(['CI']);
        expect(filterOptions(countries, ['name'], 'BRAZIL', 'equals').map((c) => c.code)).toEqual(['BR']);
        // notEquals passes a null field, so the option with no name stays.
        expect(filterOptions(countries, ['name'], 'brazil', 'notEquals').map((c) => c.code)).toEqual(['AU', 'CI', 'XX']);
    });

    it('lowercases with the given locale', () => {
        // Under Turkish a capital I lowercases to a dotless ı, so TITLE no longer contains "title".
        expect(filterOptions(['TITLE'], [undefined], 'title')).toEqual(['TITLE']);
        expect(filterOptions(['TITLE'], [undefined], 'title', 'contains', 'tr')).toEqual([]);
    });
});
