import { describe, expect, it } from 'vitest';
import { moveBottom, moveDown, moveDownSorted, moveTop, moveUp, moveUpSorted, transfer, transferAll } from './moves';

const items = ['a', 'b', 'c', 'd', 'e'];
const id = (item: string) => item;

// Selections are in click order, as PrimeVue's Listbox appends each newly selected option.
describe('OrderList moves (PrimeVue walks the selection in click order)', () => {
    it('moves a selection one step up, item by item in click order', () => {
        expect(moveUp(items, ['c', 'd'], id)).toEqual(['a', 'c', 'd', 'b', 'e']);
        // d goes up past c, then c goes up past d again: PrimeVue ends where it started.
        expect(moveUp(items, ['d', 'c'], id)).toBe(items);
        expect(moveUp(items, ['a'], id)).toBe(items);
    });

    it('stops moving up at the first selected item already at the top', () => {
        expect(moveUp(items, ['a', 'c'], id)).toBe(items);
        expect(moveUp(items, ['c', 'a'], id)).toEqual(['a', 'c', 'b', 'd', 'e']);
    });

    it('moves a selection one step down in reverse click order and stops at the first item at the bottom', () => {
        expect(moveDown(items, ['b', 'c'], id)).toEqual(['a', 'd', 'b', 'c', 'e']);
        expect(moveDown(items, ['c', 'e'], id)).toBe(items);
        expect(moveDown(items, ['e', 'c'], id)).toEqual(['a', 'b', 'd', 'c', 'e']);
    });

    it('moves to the top one item at a time in click order, so a block ends up reversed', () => {
        expect(moveTop(items, ['b', 'd'], id)).toEqual(['d', 'b', 'a', 'c', 'e']);
        expect(moveTop(items, ['c', 'a'], id)).toEqual(['a', 'c', 'b', 'd', 'e']);
        expect(moveTop(items, ['a', 'c'], id)).toBe(items);
    });

    it('moves to the bottom one item at a time in reverse click order', () => {
        expect(moveBottom(items, ['a', 'c'], id)).toEqual(['b', 'd', 'e', 'c', 'a']);
        expect(moveBottom(items, ['e', 'a'], id)).toEqual(['b', 'c', 'd', 'a', 'e']);
        expect(moveBottom(items, ['a', 'e'], id)).toBe(items);
    });

    it('returns the same array instance when nothing is selected', () => {
        expect(moveUp(items, [], id)).toBe(items);
        expect(moveDown(items, [], id)).toBe(items);
        expect(moveTop(items, [], id)).toBe(items);
        expect(moveBottom(items, [], id)).toBe(items);
    });
});

describe('PickList reorder moves (PrimeVue sorts the selected indexes for up and down)', () => {
    it('moves up in list order whatever the click order, and stops at an item at the top', () => {
        expect(moveUpSorted(items, ['d', 'c'], id)).toEqual(['a', 'c', 'd', 'b', 'e']);
        expect(moveUpSorted(items, ['c', 'a'], id)).toBe(items);
        expect(moveUpSorted(items, [], id)).toBe(items);
    });

    it('moves down from the bottom-most selected item, and stops at an item at the bottom', () => {
        expect(moveDownSorted(items, ['b', 'c'], id)).toEqual(['a', 'd', 'b', 'c', 'e']);
        expect(moveDownSorted(items, ['c', 'e'], id)).toBe(items);
    });
});

describe('PickList transfers', () => {
    it('appends the selection to the other list in click order', () => {
        expect(transfer(items, ['x'], ['d', 'b'], id)).toEqual({ from: ['a', 'c', 'e'], to: ['x', 'd', 'b'] });
    });

    it('returns the same instances for an empty selection', () => {
        const target = ['x'];
        const result = transfer(items, target, [], id);
        expect(result.from).toBe(items);
        expect(result.to).toBe(target);
    });

    it('moves everything to the end of the other list', () => {
        expect(transferAll(items, ['x'])).toEqual({ from: [], to: ['x', 'a', 'b', 'c', 'd', 'e'] });
        const source: string[] = [];
        const target = ['x'];
        const result = transferAll(source, target);
        expect(result.from).toBe(source);
        expect(result.to).toBe(target);
    });
});
