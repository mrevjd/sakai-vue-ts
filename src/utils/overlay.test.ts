import { afterEach, describe, expect, it } from 'vitest';
import { absolutePosition, createZIndex } from './overlay';

function box(element: HTMLElement, rect: { top: number; left: number; width: number; height: number }): void {
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: rect.width });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: rect.height });
    element.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) });
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('absolutePosition', () => {
    // jsdom's window is 1024 by 768.
    it('puts the overlay under the target, left edges aligned', () => {
        const target = document.createElement('button');
        const overlay = document.createElement('div');
        box(target, { top: 100, left: 50, width: 80, height: 30 });
        box(overlay, { top: 0, left: 0, width: 200, height: 150 });
        absolutePosition(overlay, target);
        expect(overlay.style.top).toBe('130px');
        expect(overlay.style.insetInlineStart).toBe('50px');
        expect(overlay.style.transformOrigin).toBe('top');
    });

    it('flips above the target when there is no room below, and right-aligns when there is none to the right', () => {
        const target = document.createElement('button');
        const overlay = document.createElement('div');
        box(target, { top: 700, left: 900, width: 80, height: 30 });
        box(overlay, { top: 0, left: 0, width: 200, height: 150 });
        absolutePosition(overlay, target);
        expect(overlay.style.top).toBe('550px');
        expect(overlay.style.insetInlineStart).toBe('780px');
        expect(overlay.style.transformOrigin).toBe('bottom');
    });
});

describe('createZIndex', () => {
    it('stacks overlays of one key above the base and frees a value on clear, as PrimeVue ZIndex does', () => {
        const zIndex = createZIndex();
        const first = document.createElement('div');
        const second = document.createElement('div');
        zIndex.set('menu', first, 1000);
        zIndex.set('menu', second, 1000);
        expect(first.style.zIndex).toBe('1001');
        expect(second.style.zIndex).toBe('1002');
        zIndex.clear(second);
        expect(second.style.zIndex).toBe('');
        const third = document.createElement('div');
        zIndex.set('menu', third, 1000);
        expect(third.style.zIndex).toBe('1002');
    });

    it('starts a different key above the last value plus its base', () => {
        const zIndex = createZIndex();
        const modal = document.createElement('div');
        const menu = document.createElement('div');
        zIndex.set('modal', modal, 1100);
        zIndex.set('menu', menu, 1000);
        expect(modal.style.zIndex).toBe('1101');
        expect(menu.style.zIndex).toBe('2102');
    });
});
