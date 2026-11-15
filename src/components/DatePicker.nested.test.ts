import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { day, openOverlay, overlay, press, slot, wait } from '@/test/datePicker';
import { tracked, unmountTracked } from '@/test/tracked';
import DatePicker from './DatePicker.vue';

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

// The TableDoc date filter: a DatePicker inside a DataTable filter menu, itself a Reka popover.
function mountInFilterMenu() {
    const outerOpen = ref(true);
    const Host = defineComponent({
        setup: () => () =>
            h(
                Popover,
                { open: outerOpen.value, 'onUpdate:open': (value: boolean) => (outerOpen.value = value) },
                {
                    default: () => [h(PopoverTrigger, { 'data-slot': 'outer-trigger' }, () => 'Filter'), h(PopoverContent, { 'data-slot': 'outer-content' }, () => h(DatePicker, { modelValue: null, placeholder: 'mm/dd/yyyy' }))]
                }
            )
    });
    const wrapper = tracked(mount(Host, { attachTo: document.body }));
    return { wrapper, outerOpen };
}

describe('DatePicker inside another overlay', () => {
    it('picks a day without closing the enclosing overlay', async () => {
        const { outerOpen } = mountInFilterMenu();
        await nextTick();
        await openOverlay();
        expect(overlay()).not.toBeNull();
        const cell = day('2026-11-20');
        cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        cell.click();
        await wait(200);
        expect(overlay()).toBeNull();
        expect(outerOpen.value).toBe(true);
        expect(slot('outer-content')).not.toBeNull();
    });

    it('closes only its own calendar on Escape in the field, then the enclosing overlay on the next', async () => {
        const { outerOpen } = mountInFilterMenu();
        await nextTick();
        await openOverlay();
        const field = slot('date-picker-input');
        press(field, 'Escape');
        await wait(20);
        expect(overlay()).toBeNull();
        expect(outerOpen.value).toBe(true);
        press(field, 'Escape');
        await wait(20);
        expect(outerOpen.value).toBe(false);
    });
});
