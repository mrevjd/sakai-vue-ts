import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import SelectButton from './SelectButton.vue';

const options = [{ name: 'Option 1' }, { name: 'Option 2' }];

describe('SelectButton', () => {
    it('emits the clicked option and renders the option slot', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: null, options, optionLabel: 'name' }, slots: { option: `<template #option="{ option }"><i data-testid="opt">{{ option.name }}</i></template>` } });
        expect(wrapper.findAll('[data-testid=opt]')).toHaveLength(2);
        await wrapper.findAll('button')[1]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([options[1]]);
    });

    // PrimeVue's SelectButton is a role=group of ToggleButtons, each a plain button in the tab order, with no key
    // handling of its own (primevue/selectbutton and primevue/togglebutton 4.5.5).
    it('puts every button in the tab order and leaves the arrow keys alone', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: options[1], options, optionLabel: 'name' }, attachTo: document.body });
        const buttons = wrapper.findAll('button').map((button) => button.element as HTMLButtonElement);
        expect(wrapper.get('[data-slot=select-button]').attributes('role')).toBe('group');
        expect(buttons.map((button) => button.tabIndex)).toEqual([0, 0]);
        expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
        buttons[0]!.focus();
        const arrow = new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true });
        buttons[0]!.dispatchEvent(arrow);
        await wrapper.vm.$nextTick();
        expect(arrow.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(buttons[0]);
        wrapper.unmount();
    });

    it('keeps the value when allowEmpty is false and the active option is clicked again', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: 'list', options: ['list', 'grid'], allowEmpty: false } });
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });
});
