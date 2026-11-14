import { describe, expect, it } from 'vitest';
import { compareField, isEmptyValue, resolveFieldData } from './fieldSort';

describe('isEmptyValue', () => {
    it('counts null, undefined, empty strings, arrays and plain objects as empty, but not dates or zero', () => {
        expect([null, undefined, '', [], {}].map(isEmptyValue)).toEqual([true, true, true, true, true]);
        expect([0, false, ' ', [0], { a: 1 }, new Date(0)].map(isEmptyValue)).toEqual([false, false, false, false, false, false]);
    });
});

describe('resolveFieldData', () => {
    it('reads a flat key, a dotted path, a dotted key that exists literally, and a function', () => {
        const data = { name: 'Watch', category: { name: 'Accessories' }, 'a.b': 'literal' };
        expect(resolveFieldData(data, 'name')).toBe('Watch');
        expect(resolveFieldData(data, 'category.name')).toBe('Accessories');
        expect(resolveFieldData(data, 'a.b')).toBe('literal');
        expect(resolveFieldData(data, (item: typeof data) => item.name.length)).toBe(5);
    });

    it('returns null for a missing record or field and for a path through null', () => {
        expect(resolveFieldData(null, 'name')).toBeNull();
        expect(resolveFieldData({ name: 'x' }, '')).toBeNull();
        expect(resolveFieldData({ category: null }, 'category.name')).toBeNull();
    });
});

describe('compareField', () => {
    const collator = new Intl.Collator(undefined, { numeric: true }).compare;

    it('collates strings numerically and compares other values with < and >', () => {
        expect(compareField('item2', 'item10', 1, collator)).toBeLessThan(0);
        expect(compareField(10, 9, 1, collator)).toBeGreaterThan(0);
        expect(compareField(new Date(1), new Date(2), 1, collator)).toBeLessThan(0);
        expect(compareField('b', 'a', -1, collator)).toBeLessThan(0);
    });

    it('puts empty values after non-empty ones whatever the order, and keeps two empties equal', () => {
        expect(compareField(null, 'a', 1, collator)).toBeGreaterThan(0);
        expect(compareField(null, 'a', -1, collator)).toBeGreaterThan(0);
        expect(compareField('a', '', -1, collator)).toBeLessThan(0);
        expect(compareField(undefined, [], 1, collator)).toBe(0);
    });

    it('leaves the order alone when there is no sort order, as PrimeVue multiplies by a null sortOrder', () => {
        expect(compareField('b', 'a', null, collator)).toBe(0);
        expect(compareField(null, 'a', null, collator)).toBe(0);
    });
});
