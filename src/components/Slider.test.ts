import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import Slider from './Slider.vue';

// PrimeVue's Slider (primevue/slider 4.5.5). The key steps were also run in Chromium against the main build's InputDoc
// slider and TableDoc Activity filter: Shift does nothing extra, PageUp is 10 without a step on one handle and 1 on a
// range, and a bar click floors to a whole number.
function mountSlider(props: Record<string, unknown>) {
    return tracked(mount(Slider, { props, attachTo: document.body }));
}

const handles = (wrapper: ReturnType<typeof mountSlider>) => wrapper.findAll('[role=slider]').map((handle) => handle.element as HTMLElement);
const last = (wrapper: ReturnType<typeof mountSlider>) => wrapper.emitted('update:modelValue')?.at(-1)?.[0];

function key(target: HTMLElement, code: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: code, code, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}

// jsdom has no layout: give the bar a box so pointer positions map onto values.
function placeBar(element: Element, left: number, width: number): void {
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 4 });
    element.getBoundingClientRect = () => ({ left, top: 0, right: left + width, bottom: 4, width, height: 4, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
}

afterEach(unmountTracked);

describe('Slider', () => {
    it('places one handle and the range from the value, with slider semantics', () => {
        const wrapper = mountSlider({ modelValue: 25 });
        const [handle] = handles(wrapper);
        expect(handles(wrapper)).toHaveLength(1);
        expect([handle!.getAttribute('aria-valuenow'), handle!.getAttribute('aria-valuemin'), handle!.getAttribute('aria-valuemax'), handle!.getAttribute('aria-orientation'), handle!.tabIndex]).toEqual(['25', '0', '100', 'horizontal', 0]);
        expect(handle!.style.insetInlineStart).toBe('25%');
        expect((wrapper.get('[data-slot=slider-range]').element as HTMLElement).style.width).toBe('25%');
    });

    it('puts the handle at 0 for an empty string, as arithmetic on it gives, and at the ends past min and max', async () => {
        const wrapper = mountSlider({ modelValue: '' });
        expect(handles(wrapper)[0]!.style.insetInlineStart).toBe('0%');
        await wrapper.setProps({ modelValue: 150 });
        expect(handles(wrapper)[0]!.style.insetInlineStart).toBe('100%');
        await wrapper.setProps({ modelValue: -5 });
        expect(handles(wrapper)[0]!.style.insetInlineStart).toBe('0%');
    });

    it('steps by 1 with the arrows, Shift or not, by 10 with PageUp and PageDown, and to the ends with Home and End', () => {
        const wrapper = mountSlider({ modelValue: 50 });
        const [handle] = handles(wrapper);
        const steps: [string, KeyboardEventInit, number][] = [
            ['ArrowRight', {}, 51],
            ['ArrowUp', { shiftKey: true }, 52],
            ['ArrowLeft', {}, 51],
            ['ArrowDown', { shiftKey: true }, 50],
            ['PageUp', {}, 60],
            ['PageDown', {}, 50],
            ['Home', {}, 0],
            ['End', {}, 100]
        ];
        for (const [code, init, expected] of steps) {
            expect(key(handle!, code, init).defaultPrevented).toBe(true);
            expect(last(wrapper)).toBe(expected);
        }
    });

    it('steps by the step with the arrows and with PageUp and PageDown when a step is set, held to min and max', async () => {
        const wrapper = mountSlider({ modelValue: 95, step: 20 });
        const [handle] = handles(wrapper);
        key(handle!, 'PageUp');
        expect(last(wrapper)).toBe(100);
        key(handle!, 'ArrowLeft');
        expect(last(wrapper)).toBe(80);
        expect(wrapper.emitted('change')!.at(-1)).toEqual([80]);
    });

    describe('range', () => {
        it('has a start and an end handle with the range between them', () => {
            const wrapper = mountSlider({ modelValue: [20, 80], range: true });
            const [start, end] = handles(wrapper);
            expect([start!.getAttribute('aria-valuenow'), end!.getAttribute('aria-valuenow')]).toEqual(['20', '80']);
            expect([start!.style.insetInlineStart, end!.style.insetInlineStart]).toEqual(['20%', '80%']);
            const range = wrapper.get('[data-slot=slider-range]').element as HTMLElement;
            expect([range.style.insetInlineStart, range.style.width]).toEqual(['20%', '60%']);
        });

        it('reads an empty value as min to max', () => {
            const wrapper = mountSlider({ modelValue: null, range: true });
            expect(handles(wrapper).map((handle) => handle.style.insetInlineStart)).toEqual(['0%', '100%']);
        });

        it('steps a handle by 1 with the arrows and with PageUp, and lets End take the start handle past the end one', () => {
            const wrapper = mountSlider({ modelValue: [0, 100], range: true });
            const [start] = handles(wrapper);
            key(start!, 'ArrowRight');
            expect(last(wrapper)).toEqual([1, 100]);
            key(start!, 'PageUp');
            expect(last(wrapper)).toEqual([2, 100]);
            key(start!, 'End');
            expect(last(wrapper)).toEqual([100, 100]);
        });
    });

    it('sets the value floored to a whole number from a click on the bar', async () => {
        const wrapper = mountSlider({ modelValue: 50 });
        placeBar(wrapper.element, 100, 200);
        await wrapper.trigger('click', { clientX: 100 + 200 * 0.624 });
        expect(last(wrapper)).toBe(62);
        await wrapper.trigger('click', { clientX: 100 + 200 * 0.999 });
        expect(last(wrapper)).toBe(99);
    });

    it('follows a drag from the handle, focusing it, and reports slideend on release', async () => {
        const wrapper = mountSlider({ modelValue: 50 });
        placeBar(wrapper.element, 0, 100);
        const [handle] = handles(wrapper);
        handle!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 50 }));
        expect(document.activeElement).toBe(handle);
        await nextTick();
        expect(wrapper.attributes('data-sliding')).toBe('true');
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 30.6 }));
        expect(last(wrapper)).toBe(30);
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: 30.6 }));
        await nextTick();
        expect(wrapper.emitted('slideend')).toHaveLength(1);
        expect(wrapper.attributes('data-sliding')).toBe('false');
    });

    it('ignores the pointer and keys when disabled', async () => {
        const wrapper = mountSlider({ modelValue: 50, disabled: true });
        placeBar(wrapper.element, 0, 100);
        await wrapper.trigger('click', { clientX: 10 });
        key(handles(wrapper)[0]!, 'ArrowRight');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('takes its document listeners off when it unmounts mid-drag', () => {
        const spy = spyListeners();
        try {
            const wrapper = mountSlider({ modelValue: 50 });
            placeBar(wrapper.element, 0, 100);
            handles(wrapper)[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 50 }));
            wrapper.unmount();
            expect(spy.leaked(['mousemove', 'mouseup'], [document])).toEqual([]);
        } finally {
            spy.restore();
        }
    });

    it('snaps a bar click and a drag to whole steps from the old value, toward the pointer', async () => {
        const wrapper = mountSlider({ modelValue: 50, step: 20 });
        placeBar(wrapper.element, 0, 100);
        await wrapper.trigger('click', { clientX: 77 });
        expect(last(wrapper)).toBe(70);
        await wrapper.trigger('click', { clientX: 12 });
        expect(last(wrapper)).toBe(30);
        handles(wrapper)[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 30 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 95 }));
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: 95 }));
        expect(last(wrapper)).toBe(90);
    });

    it('reads a vertical bar from the bottom on click and drag', () => {
        const wrapper = mountSlider({ modelValue: 0, orientation: 'vertical' });
        Object.defineProperty(wrapper.element, 'offsetHeight', { configurable: true, value: 200 });
        Object.defineProperty(wrapper.element, 'offsetWidth', { configurable: true, value: 4 });
        wrapper.element.getBoundingClientRect = () => ({ left: 0, top: 100, right: 4, bottom: 300, width: 4, height: 200, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect;
        wrapper.element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientY: 150 }));
        expect(last(wrapper)).toBe(75);
        handles(wrapper)[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientY: 150 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientY: 280 }));
        document.dispatchEvent(new MouseEvent('mouseup', { clientY: 280 }));
        expect(last(wrapper)).toBe(10);
    });

    it('follows a touch drag on the handle and reports slideend when it ends', () => {
        const wrapper = mountSlider({ modelValue: 50 });
        placeBar(wrapper.element, 0, 100);
        const [handle] = handles(wrapper);
        const touch = (type: string, pageX: number) => {
            const event = new Event(type, { bubbles: true, cancelable: true });
            Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ pageX, pageY: 0 }] });
            handle!.dispatchEvent(event);
        };
        touch('touchstart', 50);
        touch('touchmove', 20.7);
        touch('touchend', 20.7);
        expect(last(wrapper)).toBe(20);
        expect(wrapper.emitted('slideend')).toHaveLength(1);
    });

    it('drags the start handle when both range handles sit at max, whichever is pressed', () => {
        const wrapper = mountSlider({ modelValue: [100, 100], range: true });
        placeBar(wrapper.element, 0, 100);
        handles(wrapper)[1]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 100 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 40 }));
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: 40 }));
        expect(last(wrapper)).toEqual([40, 100]);
    });

    it('takes its document listeners off when the drag is released', () => {
        const spy = spyListeners();
        try {
            const wrapper = mountSlider({ modelValue: 50 });
            placeBar(wrapper.element, 0, 100);
            handles(wrapper)[0]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: 50 }));
            document.dispatchEvent(new MouseEvent('mouseup', { clientX: 50 }));
            expect(spy.added(['mousemove', 'mouseup'], [document])).toHaveLength(2);
            expect(spy.leaked(['mousemove', 'mouseup'], [document])).toEqual([]);
        } finally {
            spy.restore();
        }
    });

    it('given only defaultValue, starts there and emits value-change but not update:modelValue', () => {
        const wrapper = mountSlider({ defaultValue: 30 });
        const [handle] = handles(wrapper);
        expect(handle!.style.insetInlineStart).toBe('30%');
        key(handle!, 'ArrowRight');
        expect(wrapper.emitted('value-change')).toEqual([[31]]);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('places the handle from the bottom when vertical', () => {
        const wrapper = mountSlider({ modelValue: 40, orientation: 'vertical' });
        expect(handles(wrapper)[0]!.style.bottom).toBe('40%');
        expect((wrapper.get('[data-slot=slider-range]').element as HTMLElement).style.height).toBe('40%');
    });
});
