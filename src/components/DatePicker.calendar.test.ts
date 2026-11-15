import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { day, lastEmitted, mountDatePicker, openOverlay, overlay, text, wait } from '@/test/datePicker';
import { unmountTracked } from '@/test/tracked';

// West of UTC, so a date that went through UTC would come back a day early.
vi.stubEnv('TZ', 'America/Los_Angeles');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
    // Only Date is faked: Reka's popover and PrimeVue's 150 ms close run on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('DatePicker day grid', () => {
    it('heads the week with PrimeVue dayNamesMin, Su to Sa (B71)', () => {
        mountDatePicker({ inline: true });
        const heads = [...document.querySelectorAll('[data-slot=calendar-head-cell]')].map(text);
        expect(heads).toEqual(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
    });

    it('picks a day as that local date at midnight', async () => {
        expect(new Date(2026, 10, 20).getTimezoneOffset()).toBe(480);
        const wrapper = mountDatePicker({ inline: true });
        day('2026-11-20').click();
        await nextTick();
        const picked = lastEmitted(wrapper) as Date;
        expect([picked.getFullYear(), picked.getMonth(), picked.getDate(), picked.getHours()]).toEqual([2026, 10, 20, 0]);
    });

    it('shows other-month days but leaves them inert: no click, no Enter, out of the tab order (B72)', async () => {
        const wrapper = mountDatePicker({ inline: true });
        const outside = day('2026-12-01');
        expect(outside.hasAttribute('data-outside-view')).toBe(true);
        expect(outside.getAttribute('aria-disabled')).toBe('true');
        expect(outside.tabIndex).toBe(-1);
        outside.click();
        outside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
        await nextTick();
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('keeps the value when the chosen day is clicked again, inline (B73)', async () => {
        const wrapper = mountDatePicker({ inline: true, modelValue: new Date(2026, 10, 14) });
        day('2026-11-14').click();
        await nextTick();
        const kept = lastEmitted(wrapper);
        expect(kept).toBeInstanceOf(Date);
        expect((kept as Date).getTime()).toBe(new Date(2026, 10, 14).getTime());
    });

    it('keeps the value on a re-click and still closes the overlay after 150 ms (B73)', async () => {
        const wrapper = mountDatePicker({ modelValue: new Date(2026, 10, 14) });
        await openOverlay(wrapper);
        day('2026-11-14').click();
        await nextTick();
        expect((lastEmitted(wrapper) as Date).getTime()).toBe(new Date(2026, 10, 14).getTime());
        await wait(200);
        await nextTick();
        expect(overlay()).toBeNull();
    });

    it('closes the overlay 150 ms after a pick, not at once (PrimeVue onDateSelect)', async () => {
        const wrapper = mountDatePicker();
        await openOverlay(wrapper);
        day('2026-11-20').click();
        await wait(60);
        await nextTick();
        expect(overlay()).not.toBeNull();
        await wait(150);
        await nextTick();
        expect(overlay()).toBeNull();
    });
});
