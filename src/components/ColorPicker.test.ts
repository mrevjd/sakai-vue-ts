import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { withoutTouch } from '@/test/touch';
import { tracked, unmountTracked } from '@/test/tracked';
import ColorPicker from './ColorPicker.vue';

// PrimeVue's ColorPicker (primevue/colorpicker 4.5.5): a readonly preview field that opens a panel with a 150px
// saturation and brightness square and a 150px hue bar; the model is hex without a leading hash.
function mountPicker(props: Record<string, unknown> = {}) {
    return tracked(mount(ColorPicker, { props: { modelValue: 'ff0000', ...props }, attachTo: document.body }));
}

const panel = () => document.body.querySelector<HTMLElement>('[data-slot=color-picker-panel]');
const preview = (wrapper: ReturnType<typeof mountPicker>) => wrapper.get('[data-slot=color-picker-preview]');

// jsdom has no layout: place an element's box so pointer positions map onto the 150px areas.
function placeAt(element: Element, left: number, top: number, size = 150): void {
    element.getBoundingClientRect = () => ({ left, top, right: left + size, bottom: top + size, width: size, height: size, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
}

function mouse(target: EventTarget, type: string, clientX: number, clientY: number): MouseEvent {
    const event = new MouseEvent(type, { clientX, clientY, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

const models = (wrapper: ReturnType<typeof mountPicker>) => wrapper.emitted('update:modelValue')?.map(([value]) => value);

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

describe('ColorPicker', () => {
    it('shows the colour in a readonly preview field', () => {
        const wrapper = mountPicker({ modelValue: '#1976D2' });
        const input = preview(wrapper).element as HTMLInputElement;
        expect(input.type).toBe('text');
        expect(input.readOnly).toBe(true);
        // The preview is painted from the HSB round trip, as PrimeVue's updateInput does: 1976d2 comes back 1975d2.
        expect(input.style.backgroundColor).toBe('rgb(25, 117, 210)');
        expect(panel()).toBeNull();
    });

    it('paints the default colour, ff0000, when there is no model', () => {
        const wrapper = mountPicker({ modelValue: null });
        expect((preview(wrapper).element as HTMLInputElement).style.backgroundColor).toBe('rgb(255, 0, 0)');
    });

    it('opens the panel in the body on a click of the preview, and closes it on another', async () => {
        const wrapper = mountPicker();
        await preview(wrapper).trigger('click');
        expect(panel()).not.toBeNull();
        expect(wrapper.element.contains(panel())).toBe(false);
        expect(panel()!.style.zIndex).not.toBe('');
        expect(wrapper.emitted('show')).toHaveLength(1);
        await preview(wrapper).trigger('click');
        expect(panel()).toBeNull();
        expect(wrapper.emitted('hide')).toHaveLength(1);
    });

    it('toggles with Space, and closes with Escape and Tab', async () => {
        const wrapper = mountPicker();
        const space = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
        preview(wrapper).element.dispatchEvent(space);
        await nextTick();
        expect(space.defaultPrevented).toBe(true);
        expect(panel()).not.toBeNull();
        await preview(wrapper).trigger('keydown', { code: 'Escape', key: 'Escape' });
        expect(panel()).toBeNull();
        await preview(wrapper).trigger('click');
        await preview(wrapper).trigger('keydown', { code: 'Tab', key: 'Tab' });
        expect(panel()).toBeNull();
    });

    it('stays shut when disabled', async () => {
        const wrapper = mountPicker({ disabled: true });
        await preview(wrapper).trigger('click');
        expect(panel()).toBeNull();
    });

    it('closes on a click outside the panel and the preview, not on one inside the panel', async () => {
        const wrapper = mountPicker();
        await preview(wrapper).trigger('click');
        panel()!.click();
        await nextTick();
        expect(panel()).not.toBeNull();
        document.body.click();
        await nextTick();
        expect(panel()).toBeNull();
        expect(wrapper.exists()).toBe(true);
    });

    it('picks saturation and brightness from the square, and follows a drag until the button is released', async () => {
        const wrapper = mountPicker();
        await preview(wrapper).trigger('click');
        const selector = panel()!.querySelector('[data-slot=color-picker-selector]')!;
        placeAt(selector, 100, 200);
        mouse(selector, 'mousedown', 175, 200);
        await nextTick();
        expect(models(wrapper)).toEqual(['ff7f7f']);
        const handle = panel()!.querySelector<HTMLElement>('[data-slot=color-picker-color-handle]')!;
        expect([handle.style.left, handle.style.top]).toEqual(['75px', '0px']);
        mouse(document, 'mousemove', 250, 350);
        expect(models(wrapper)!.at(-1)).toBe('000000');
        mouse(document, 'mouseup', 250, 350);
        mouse(document, 'mousemove', 100, 200);
        expect(models(wrapper)).toHaveLength(2);
    });

    it('picks the hue from the bar, keeping saturation and brightness', async () => {
        const wrapper = mountPicker();
        await preview(wrapper).trigger('click');
        const hue = panel()!.querySelector('[data-slot=color-picker-hue]')!;
        placeAt(hue, 270, 200);
        mouse(hue, 'mousedown', 275, 275);
        mouse(document, 'mouseup', 275, 275);
        await nextTick();
        expect(models(wrapper)).toEqual(['00ffff']);
        expect(panel()!.querySelector<HTMLElement>('[data-slot=color-picker-hue-handle]')!.style.top).toBe('75px');
        expect(panel()!.querySelector<HTMLElement>('[data-slot=color-picker-selector]')!.style.backgroundColor).toBe('rgb(0, 255, 255)');
        expect(wrapper.emitted('change')!.at(-1)![0]).toMatchObject({ value: '00ffff' });
    });

    it('hides when a scrollable ancestor scrolls, or the window resizes on a device without touch', async () => {
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const wrapper = tracked(mount(ColorPicker, { props: { modelValue: 'ff0000' }, attachTo: scroller }));
        await preview(wrapper).trigger('click');
        await nextTick();
        scroller.dispatchEvent(new Event('scroll'));
        await nextTick();
        expect(panel()).toBeNull();
        await preview(wrapper).trigger('click');
        await nextTick();
        window.dispatchEvent(new Event('resize'));
        await nextTick();
        expect(panel()).not.toBeNull();
        await withoutTouch(() => window.dispatchEvent(new Event('resize')));
        await nextTick();
        expect(panel()).toBeNull();
    });

    it('renders the panel in place and no preview when inline', () => {
        const wrapper = mountPicker({ inline: true });
        expect(wrapper.find('[data-slot=color-picker-preview]').exists()).toBe(false);
        expect(wrapper.element.contains(panel())).toBe(true);
        expect(wrapper.get('[data-slot=color-picker]').attributes('data-inline')).toBe('true');
    });

    it('takes its document listeners off when it closes and when it unmounts mid-drag', async () => {
        const spy = spyListeners();
        try {
            const wrapper = mountPicker();
            await preview(wrapper).trigger('click');
            const selector = panel()!.querySelector('[data-slot=color-picker-selector]')!;
            placeAt(selector, 0, 0);
            mouse(selector, 'mousedown', 10, 10);
            wrapper.unmount();
            expect(spy.leaked(['click', 'mousemove', 'mouseup', 'resize', 'scroll'], [document, window])).toEqual([]);
        } finally {
            spy.restore();
        }
    });
});
