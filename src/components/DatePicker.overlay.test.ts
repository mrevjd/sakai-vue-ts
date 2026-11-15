import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { all, click, mountDatePicker, openOverlay, overlay, slot, wait } from '@/test/datePicker';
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
