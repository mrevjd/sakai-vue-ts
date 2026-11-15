import { afterEach, describe, expect, it } from 'vitest';
import { absolutePosition, blockBodyScroll, createZIndex, pointerPosition, relativePosition, unblockBodyScroll } from './overlay';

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

describe('relativePosition', () => {
    it('puts the overlay under the target, at its own left edge', () => {
        const target = document.createElement('input');
        const overlay = document.createElement('div');
        box(target, { top: 100, left: 50, width: 24, height: 24 });
        box(overlay, { top: 0, left: 0, width: 193, height: 166 });
        relativePosition(overlay, target);
        expect([overlay.style.top, overlay.style.insetInlineStart, overlay.style.transformOrigin]).toEqual(['24px', '0px', 'top']);
    });

    it('flips above the target when there is no room below, and shifts left by what crosses the right edge', () => {
        const target = document.createElement('input');
        const overlay = document.createElement('div');
        box(target, { top: 700, left: 900, width: 24, height: 24 });
        box(overlay, { top: 0, left: 0, width: 193, height: 166 });
        relativePosition(overlay, target);
        expect([overlay.style.top, overlay.style.insetInlineStart, overlay.style.transformOrigin]).toEqual(['-166px', '-69px', 'bottom']);
    });

    it('pulls an overlay wider than the viewport back to the viewport left edge', () => {
        const target = document.createElement('input');
        const overlay = document.createElement('div');
        box(target, { top: 100, left: 300, width: 24, height: 24 });
        box(overlay, { top: 0, left: 0, width: 1200, height: 100 });
        relativePosition(overlay, target);
        expect(overlay.style.insetInlineStart).toBe('-300px');
    });

    it('stops a flipped overlay taller than the room above at the viewport top', () => {
        const target = document.createElement('input');
        const overlay = document.createElement('div');
        box(target, { top: 50, left: 10, width: 24, height: 24 });
        box(overlay, { top: 0, left: 0, width: 100, height: 800 });
        relativePosition(overlay, target);
        expect([overlay.style.top, overlay.style.transformOrigin]).toEqual(['-50px', 'bottom']);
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

describe('pointerPosition (PrimeVue ContextMenu position)', () => {
    it('puts the menu one pixel right of and below the pointer', () => {
        const menu = document.createElement('div');
        box(menu, { top: 0, left: 0, width: 160, height: 120 });
        pointerPosition(menu, 300, 200);
        expect(menu.style.left).toBe('301px');
        expect(menu.style.top).toBe('201px');
    });

    it('flips left of and above the pointer when it would overflow the viewport, and never past its top left', () => {
        const menu = document.createElement('div');
        box(menu, { top: 0, left: 0, width: 160, height: 120 });
        pointerPosition(menu, 1000, 700);
        expect(menu.style.left).toBe(`${1001 - 160}px`);
        expect(menu.style.top).toBe(`${701 - 120}px`);
        const wide = document.createElement('div');
        box(wide, { top: 0, left: 0, width: 1100, height: 900 });
        pointerPosition(wide, 1000, 700);
        expect(wide.style.left).toBe('0px');
        expect(wide.style.top).toBe('0px');
    });
});

describe('blockBodyScroll', () => {
    afterEach(() => {
        document.body.removeAttribute('style');
    });

    // A class, as PrimeVue's p-overflow-hidden, never the inline styles Reka's own lock saves and restores.
    it('keeps the blocking class until the last of several blocks is released, leaving inline styles alone', () => {
        const locked = () => document.body.classList.contains('p-overflow-hidden');
        document.body.style.overflow = 'scroll';
        blockBodyScroll();
        blockBodyScroll();
        expect(locked()).toBe(true);
        expect(document.body.style.getPropertyValue('--p-scrollbar-width')).not.toBe('');
        unblockBodyScroll();
        expect(locked()).toBe(true);
        unblockBodyScroll();
        expect(locked()).toBe(false);
        expect(document.body.style.getPropertyValue('--p-scrollbar-width')).toBe('');
        expect(document.body.style.overflow).toBe('scroll');
        // An unblock with nothing blocked changes nothing and does not unbalance the count.
        unblockBodyScroll();
        blockBodyScroll();
        expect(locked()).toBe(true);
        unblockBodyScroll();
        expect(locked()).toBe(false);
    });
});
