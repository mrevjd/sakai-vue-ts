import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { withoutTouch } from '@/test/touch';
import { scrollableParents, useHideOnScrollOrResize } from './useHideOnScrollOrResize';

// jsdom computes no stylesheet, so the scrollable ancestors here set their overflow inline.
function tree(): { outer: HTMLElement; inner: HTMLElement; plain: HTMLElement; anchor: HTMLElement } {
    document.body.innerHTML = `
        <div id="outer" style="overflow-y: scroll">
            <div id="plain">
                <div id="inner" style="overflow: auto"><button id="anchor">open</button></div>
            </div>
        </div>`;
    const get = (id: string) => document.getElementById(id)!;
    return { outer: get('outer'), inner: get('inner'), plain: get('plain'), anchor: get('anchor') };
}

function setup(anchor: HTMLElement, initiallyOpen = true) {
    const open = ref(initiallyOpen);
    const hide = vi.fn(() => {
        open.value = false;
    });
    const scope = effectScope();
    scope.run(() => useHideOnScrollOrResize(anchor, open, hide));
    return { open, hide, scope };
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('scrollableParents', () => {
    it('lists the ancestors whose overflow, overflow-x or overflow-y is auto or scroll, nearest first', () => {
        const { outer, inner, anchor } = tree();
        expect(scrollableParents(anchor)).toEqual([inner, outer]);
    });
});

describe('useHideOnScrollOrResize', () => {
    it('hides when a scrollable ancestor of the anchor scrolls, but not for a plain ancestor or the window', async () => {
        const { outer, inner, plain, anchor } = tree();
        const { hide, open, scope } = setup(anchor);
        await nextTick();
        plain.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('scroll'));
        expect(hide).not.toHaveBeenCalled();
        inner.dispatchEvent(new Event('scroll'));
        expect(hide).toHaveBeenCalledTimes(1);
        open.value = true;
        await nextTick();
        outer.dispatchEvent(new Event('scroll'));
        expect(hide).toHaveBeenCalledTimes(2);
        scope.stop();
    });

    it('hides on a window resize while open on a device without touch', async () => {
        await withoutTouch(async () => {
            const { anchor } = tree();
            const { hide, scope } = setup(anchor);
            await nextTick();
            window.dispatchEvent(new Event('resize'));
            expect(hide).toHaveBeenCalledTimes(1);
            scope.stop();
        });
    });

    it('stays open on a resize on a touch device, detected by ontouchstart or maxTouchPoints', async () => {
        const { anchor } = tree();
        const { hide, scope } = setup(anchor);
        await nextTick();
        window.dispatchEvent(new Event('resize'));
        expect(hide).not.toHaveBeenCalled();
        // Shadows navigator.maxTouchPoints for this test only; the delete removes the shadow again.
        Object.defineProperty(navigator, 'maxTouchPoints', { value: 1, configurable: true });
        try {
            await withoutTouch(() => window.dispatchEvent(new Event('resize')));
            expect(hide).not.toHaveBeenCalled();
        } finally {
            delete (navigator as { maxTouchPoints?: number }).maxTouchPoints;
            scope.stop();
        }
    });

    it('listens only while open and stops when its scope ends', async () => {
        const { inner, anchor } = tree();
        const { hide, open, scope } = setup(anchor, false);
        await nextTick();
        await withoutTouch(async () => {
            inner.dispatchEvent(new Event('scroll'));
            window.dispatchEvent(new Event('resize'));
            expect(hide).not.toHaveBeenCalled();
            open.value = true;
            await nextTick();
            scope.stop();
            inner.dispatchEvent(new Event('scroll'));
            window.dispatchEvent(new Event('resize'));
            expect(hide).not.toHaveBeenCalled();
        });
    });
});
