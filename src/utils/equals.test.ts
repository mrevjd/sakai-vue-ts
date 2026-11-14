import { describe, expect, it } from 'vitest';
import { deepEquals, equals } from './equals';

describe('deepEquals (PrimeVue @primeuix/utils)', () => {
    it('compares objects by content in any key order and arrays in order', () => {
        expect(deepEquals({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
        expect(deepEquals([1, 2], [2, 1])).toBe(false);
        expect(deepEquals({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    });

    it('compares Dates by time, RegExps by source and flags and functions by identity', () => {
        const fn = () => 1;
        expect(deepEquals(new Date(5), new Date(5))).toBe(true);
        expect(deepEquals(new Date(5), new Date(6))).toBe(false);
        expect(deepEquals(new Date(5), { getTime: () => 5 })).toBe(false);
        expect(deepEquals(/a/g, /a/g)).toBe(true);
        expect(deepEquals(/a/g, /a/i)).toBe(false);
        expect(deepEquals({ fn }, { fn })).toBe(true);
        expect(deepEquals({ fn }, { fn: () => 1 })).toBe(false);
    });

    it('never equates an array with an object of the same indexes', () => {
        expect(deepEquals([1, 2], { 0: 1, 1: 2 })).toBe(false);
        expect(deepEquals({ 0: 1, 1: 2 }, [1, 2])).toBe(false);
        expect(deepEquals([], {})).toBe(false);
    });

    // The visited set is shared by the whole walk, so the second sight of one sub-object fails even though its
    // counterpart is a different, equal object. PrimeVue's deepEquals does the same.
    it('compares a sub-object shared by two positions unequal to the same shape rebuilt at each', () => {
        const shared = { k: 1 };
        expect(deepEquals({ x: shared, y: shared }, { x: { k: 1 }, y: { k: 1 } })).toBe(false);
        expect(deepEquals({ x: { k: 1 }, y: { k: 1 } }, { x: { k: 1 }, y: { k: 1 } })).toBe(true);
    });

    it('stops on a cycle instead of recursing for ever', () => {
        const a: Record<string, unknown> = { x: 1 };
        a.self = a;
        const b: Record<string, unknown> = { x: 1 };
        b.self = b;
        expect(deepEquals(a, b)).toBe(false);
    });
});

describe('equals (PrimeVue @primeuix/utils, no field)', () => {
    it('is deepEquals', () => {
        expect(equals({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
        expect(equals({ a: 1 }, { a: 2 })).toBe(false);
        expect(equals(null, undefined)).toBe(false);
        expect(equals(3, 3)).toBe(true);
    });
});
