import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { all, click, mountDatePicker, openOverlay, overlay, press, slot, wait } from '@/test/datePicker';
import { fakeToday } from '@/test/today';
import { withoutTouch } from '@/test/touch';
import { unmountTracked } from '@/test/tracked';

beforeEach(() => {
    fakeToday(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

function live(): string[] {
    return [...document.querySelectorAll('[data-slot=date-picker-live]')].map((region) => {
        expect(region.getAttribute('aria-live')).toBe('polite');
        expect(region.classList.contains('sr-only')).toBe(true);
        return region.textContent!.trim();
    });
}

describe('DatePicker hidden live regions (PrimeVue hiddenSelectedDay, hiddenMonth, hiddenYear)', () => {
    it('announces the selected day in the day grid, the selected month in the month view and the year in the year view', async () => {
        mountDatePicker({ inline: true, modelValue: new Date(2026, 10, 20) });
        expect(live()).toEqual(['20']);
        await click(slot('date-picker-select-month'));
        expect(live()).toEqual(['Nov']);
        await click(slot('date-picker-select-year'));
        expect(live()).toEqual(['2026']);
        await click(slot('date-picker-next'));
        expect(live()).toEqual([]);
    });

    it('has none without a value', () => {
        mountDatePicker({ inline: true });
        expect(live()).toEqual([]);
    });
});

describe('DatePicker overlay hides on scroll and resize (PrimeVue scroll handler and resize listener)', () => {
    function mountInScroller() {
        // An inline overflow, since jsdom computes no stylesheet for a class.
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const host = document.createElement('div');
        scroller.appendChild(host);
        mountDatePicker({}, host);
        return scroller;
    }

    it('closes when a scrollable ancestor of the field scrolls', async () => {
        const scroller = mountInScroller();
        await openOverlay();
        expect(overlay()).not.toBeNull();
        scroller.dispatchEvent(new Event('scroll'));
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('closes on a window resize on a device without touch, and stays open on one with touch', async () => {
        mountInScroller();
        await openOverlay();
        window.dispatchEvent(new Event('resize'));
        await wait(20);
        expect(overlay()).not.toBeNull();
        await withoutTouch(() => window.dispatchEvent(new Event('resize')));
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('stays open when an element that does not hold the field scrolls', async () => {
        mountInScroller();
        const unrelated = document.createElement('div');
        unrelated.style.overflow = 'auto';
        document.body.appendChild(unrelated);
        await openOverlay();
        unrelated.dispatchEvent(new Event('scroll'));
        await wait(20);
        expect(overlay()).not.toBeNull();
    });

    // Every scroll listener put on the field's scrollable ancestor and every resize listener put on the window
    // while open, the popover's own positioning listeners included, has to come off again.
    function spyListeners(scroller: HTMLElement) {
        const spies = {
            scrollAdded: vi.spyOn(scroller, 'addEventListener'),
            scrollRemoved: vi.spyOn(scroller, 'removeEventListener'),
            resizeAdded: vi.spyOn(window, 'addEventListener'),
            resizeRemoved: vi.spyOn(window, 'removeEventListener')
        };
        const of = (spy: { mock: { calls: unknown[][] } }, type: string) => spy.mock.calls.filter((call) => call[0] === type).map((call) => call[1]);
        return {
            added: () => ({ scroll: of(spies.scrollAdded, 'scroll'), resize: of(spies.resizeAdded, 'resize') }),
            removed: () => ({ scroll: of(spies.scrollRemoved, 'scroll'), resize: of(spies.resizeRemoved, 'resize') })
        };
    }

    async function expectAllRemoved(listeners: ReturnType<typeof spyListeners>): Promise<void> {
        const { scroll, resize } = listeners.added();
        expect(scroll.length).toBeGreaterThan(0);
        expect(resize.length).toBeGreaterThan(0);
        for (const handler of scroll) expect(listeners.removed().scroll).toContain(handler);
        for (const handler of resize) expect(listeners.removed().resize).toContain(handler);
    }

    it('takes its scroll and resize listeners off when the overlay closes', async () => {
        const scroller = mountInScroller();
        const listeners = spyListeners(scroller);
        await openOverlay();
        press(slot('date-picker-input'), 'Escape');
        await wait(20);
        expect(overlay()).toBeNull();
        await expectAllRemoved(listeners);
        // Nothing left listening: a scroll after closing does not reopen or throw.
        scroller.dispatchEvent(new Event('scroll'));
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('takes its scroll and resize listeners off when unmounted while open', async () => {
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const host = document.createElement('div');
        scroller.appendChild(host);
        const listeners = spyListeners(scroller);
        const wrapper = mountDatePicker({}, host);
        await openOverlay();
        expect(overlay()).not.toBeNull();
        wrapper.unmount();
        await wait(20);
        await expectAllRemoved(listeners);
    });
});

describe('DatePicker root attributes (PrimeVue ptmi root)', () => {
    it('puts id, style, data and aria attributes on the root element, in both modes', () => {
        for (const inline of [false, true]) {
            const wrapper = mountDatePicker({ inline, id: `when-${inline}`, style: 'margin-top: 3px', 'data-test': 'x', 'aria-describedby': 'hint', class: 'extra' });
            const root = document.getElementById(`when-${inline}`);
            expect(root?.getAttribute('data-slot')).toBe('date-picker');
            expect(root?.style.marginTop).toBe('3px');
            expect(root?.getAttribute('data-test')).toBe('x');
            expect(root?.getAttribute('aria-describedby')).toBe('hint');
            expect(root?.classList.contains('extra')).toBe(true);
            wrapper.unmount();
        }
    });
});

describe('DatePicker overlay labelling', () => {
    it('labels the dialog Choose Date with no empty aria-labelledby (the field is an anchor, not a Reka trigger)', async () => {
        mountDatePicker();
        await openOverlay();
        await nextTick();
        expect(overlay()!.getAttribute('aria-label')).toBe('Choose Date');
        expect(overlay()!.hasAttribute('aria-labelledby')).toBe(false);
        expect(all('date-picker-content')).toHaveLength(1);
    });
});
