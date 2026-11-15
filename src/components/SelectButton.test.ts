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

    // primevue/selectbutton onOptionSelect and isOptionReadonly: with allowEmpty off, the sole selected button of a
    // multiple SelectButton is readonly and a change that would leave nothing selected is dropped.
    it('keeps the last selected option of a multiple SelectButton when allowEmpty is false', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: ['list'], options: ['list', 'grid'], multiple: true, allowEmpty: false } });
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.findAll('button')[0]!.attributes('aria-pressed')).toBe('true');
        await wrapper.findAll('button')[1]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([['list', 'grid']]);
        await wrapper.setProps({ modelValue: ['list', 'grid'] });
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([['grid']]);
    });

    it('empties a multiple SelectButton when allowEmpty is on', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: ['list'], options: ['list', 'grid'], multiple: true } });
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[]]);
    });

    it('disables the options optionDisabled names, by field or function', async () => {
        const items = [
            { name: 'A', off: false },
            { name: 'B', off: true }
        ];
        const byField = mount(SelectButton, { props: { modelValue: null, options: items, optionLabel: 'name', optionDisabled: 'off' } });
        expect(byField.findAll('button').map((button) => (button.element as HTMLButtonElement).disabled)).toEqual([false, true]);
        await byField.findAll('button')[1]!.trigger('click');
        expect(byField.emitted('update:modelValue')).toBeUndefined();
        const byFunction = mount(SelectButton, { props: { modelValue: null, options: items, optionLabel: 'name', optionDisabled: (option: { name: string }) => option.name === 'A' } });
        expect(byFunction.findAll('button').map((button) => (button.element as HTMLButtonElement).disabled)).toEqual([true, false]);
    });

    it('reads labels and values through functions', async () => {
        const items = [
            { code: 'a', name: 'Alpha' },
            { code: 'b', name: 'Beta' }
        ];
        const wrapper = mount(SelectButton, { props: { modelValue: 'b', options: items, optionLabel: (option: { name: string }) => option.name.toUpperCase(), optionValue: (option: { code: string }) => option.code } });
        expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['ALPHA', 'BETA']);
        expect(wrapper.findAll('button').map((button) => button.attributes('aria-pressed'))).toEqual(['false', 'true']);
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['a']);
    });

    it('keeps the value when allowEmpty is false and the active option is clicked again', async () => {
        const wrapper = mount(SelectButton, { props: { modelValue: 'list', options: ['list', 'grid'], allowEmpty: false } });
        await wrapper.findAll('button')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });
});
