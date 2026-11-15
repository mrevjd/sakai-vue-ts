import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Knob from './Knob.vue';

// PrimeVue's Knob reads event.code (primevue/knob 4.5.5 onKeyDown), which names these keys as their key does.
const keydown = (code: string) => ({ key: code, code });

describe('Knob', () => {
    it('renders the value through valueTemplate and exposes slider semantics', () => {
        const wrapper = mount(Knob, { props: { modelValue: 20, min: -50, max: 50, step: 10, valueTemplate: '{value}%' } });
        expect(wrapper.get('[data-slot=knob-value]').text()).toBe('20%');
        const dial = wrapper.get('[role=slider]');
        expect(dial.attributes('aria-valuemin')).toBe('-50');
        expect(dial.attributes('aria-valuemax')).toBe('50');
        expect(dial.attributes('aria-valuenow')).toBe('20');
    });

    it('clamps an out-of-range bound value for display and ARIA without emitting', () => {
        const wrapper = mount(Knob, { props: { modelValue: 150, max: 100 } });
        expect(wrapper.get('[role=slider]').attributes('aria-valuenow')).toBe('100');
        expect(wrapper.get('[data-slot=knob-value]').text()).toBe('100');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('shows a value off the step grid as it is, as PrimeVue does', () => {
        const wrapper = mount(Knob, { props: { modelValue: 47, min: 0, max: 100, step: 10 } });
        expect(wrapper.get('[data-slot=knob-value]').text()).toBe('47');
        expect(wrapper.get('[role=slider]').attributes('aria-valuenow')).toBe('47');
    });

    it('steps with the keyboard and clamps at the ends', async () => {
        const wrapper = mount(Knob, { props: { modelValue: 45, min: 0, max: 50, step: 10 } });
        const dial = wrapper.get('[role=slider]');
        await dial.trigger('keydown', keydown('ArrowUp'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([50]);
        await wrapper.setProps({ modelValue: 50 });
        await dial.trigger('keydown', keydown('ArrowRight'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([50]);
        await dial.trigger('keydown', keydown('Home'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([0]);
        await dial.trigger('keydown', keydown('End'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([50]);
    });

    it('adds the step with the arrow keys without snapping to the step grid', async () => {
        const wrapper = mount(Knob, { props: { modelValue: 5, min: 0, max: 100, step: 10 } });
        const dial = wrapper.get('[role=slider]');
        await dial.trigger('keydown', keydown('ArrowUp'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([15]);
        await wrapper.setProps({ modelValue: 15 });
        await dial.trigger('keydown', keydown('ArrowLeft'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([5]);
    });

    it('moves by 10 with PageUp and PageDown whatever the step, held to min and max', async () => {
        const wrapper = mount(Knob, { props: { modelValue: 0, min: -50, max: 50, step: 10 } });
        const dial = wrapper.get('[role=slider]');
        await dial.trigger('keydown', keydown('PageUp'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([10]);
        await wrapper.setProps({ modelValue: -20 });
        await dial.trigger('keydown', keydown('PageDown'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([-30]);
        await wrapper.setProps({ modelValue: 45 });
        await dial.trigger('keydown', keydown('PageUp'));
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([50]);
        const fine = mount(Knob, { props: { modelValue: 3, step: 1 } });
        await fine.get('[role=slider]').trigger('keydown', keydown('PageUp'));
        expect(fine.emitted('update:modelValue')!.at(-1)).toEqual([13]);
    });

    it('replaces every {value} in a string template, and takes a function template', () => {
        expect(
            mount(Knob, { props: { modelValue: 30, valueTemplate: '{value} of {value}' } })
                .get('[data-slot=knob-value]')
                .text()
        ).toBe('30 of 30');
        expect(
            mount(Knob, { props: { modelValue: 30, valueTemplate: (value: number) => `${value * 2} pts` } })
                .get('[data-slot=knob-value]')
                .text()
        ).toBe('60 pts');
    });

    // PrimeVue's touchstart is non-passive and cancels the pan; the port's pointer drag needs touch-action none on
    // the dial, or a touch pan scrolls the page and cancels the pointer.
    it('keeps touch pans from scrolling the page while dragging the dial', () => {
        expect(
            mount(Knob, { props: { modelValue: 0 } })
                .get('[role=slider]')
                .classes()
        ).toContain('touch-none');
    });

    it('sets the value from the pointer angle on press and drag, emitting change, until the pointer is released', () => {
        const wrapper = mount(Knob, { props: { modelValue: 0, min: 0, max: 100 } });
        const dial = wrapper.get('[role=slider]').element as SVGSVGElement;
        dial.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
        const pointer = (type: string, clientX: number, clientY: number) => dial.dispatchEvent(new MouseEvent(type, { clientX, clientY, bubbles: true }));
        pointer('pointerdown', 50, 0);
        pointer('pointermove', 70, 84.64);
        pointer('pointerup', 70, 84.64);
        pointer('pointermove', 30, 84.64);
        expect(wrapper.emitted('update:modelValue')).toEqual([[50], [100]]);
        expect(wrapper.emitted('change')).toEqual([[50], [100]]);
    });

    it('ignores input when readonly or disabled', async () => {
        const readonly = mount(Knob, { props: { modelValue: 10, readonly: true } });
        await readonly.get('[role=slider]').trigger('keydown', keydown('ArrowUp'));
        expect(readonly.emitted('update:modelValue')).toBeUndefined();
        const disabled = mount(Knob, { props: { modelValue: 10, disabled: true } });
        await disabled.get('[role=slider]').trigger('keydown', keydown('ArrowUp'));
        expect(disabled.emitted('update:modelValue')).toBeUndefined();
        expect(disabled.get('[role=slider]').attributes('aria-disabled')).toBe('true');
    });
});
