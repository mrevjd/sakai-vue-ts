import { describe, expect, it } from 'vitest';
import { deepEquals } from './equals';

describe('deepEquals (PrimeVue @primeuix/utils)', () => {
    it('compares objects by content in any key order and arrays in order', () => {
        expect(deepEquals({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
        expect(deepEquals([1, 2], [2, 1])).toBe(false);
        expect(deepEquals({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    });

    it('compares Dates by time, RegExps by source and functions by identity', () => {
        const fn = () => 1;
        expect(deepEquals(new Date(5), new Date(5))).toBe(true);
        expect(deepEquals(/a/g, /a/g)).toBe(true);
        expect(deepEquals(/a/g, /a/i)).toBe(false);
        expect(deepEquals({ fn }, { fn })).toBe(true);
        expect(deepEquals({ fn }, { fn: () => 1 })).toBe(false);
    });

    it('stops on a cycle instead of recursing for ever', () => {
        const a: Record<string, unknown> = { x: 1 };
        a.self = a;
        const b: Record<string, unknown> = { x: 1 };
        b.self = b;
        expect(deepEquals(a, b)).toBe(false);
    });
});
