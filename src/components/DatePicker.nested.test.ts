import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { day, openOverlay, overlay, press, slot, wait } from '@/test/datePicker';
import { fakeToday } from '@/test/today';
import { tracked, unmountTracked } from '@/test/tracked';
import DatePicker from './DatePicker.vue';

beforeEach(() => {
    fakeToday(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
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
        // Both layers attach their document pointerdown listeners on a zero timeout after opening.
        await wait(30);
        const cell = day('2026-11-20');
        cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        cell.click();
        await wait(200);
        expect(overlay()).toBeNull();
        expect(outerOpen.value).toBe(true);
        expect(slot('outer-content')).not.toBeNull();
        // The control: a press outside both does close the enclosing overlay, so its listener was live.
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        expect(outerOpen.value).toBe(false);
    });

    it('stays open, with the enclosing overlay, when its own field is pressed', async () => {
        const { outerOpen } = mountInFilterMenu();
        await nextTick();
        await openOverlay();
        await wait(30);
        slot('date-picker-input').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        expect(overlay()).not.toBeNull();
        expect(outerOpen.value).toBe(true);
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
