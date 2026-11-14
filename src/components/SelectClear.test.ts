import { mount } from '@vue/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';
import SelectClear from './SelectClear.vue';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// PrimeVue's Select with showClear: the X shows while there is a value and unsets only the value.
const Harness = defineComponent({
    // Select is a reserved HTML element name, so the root is registered under another name.
    components: { UiSelect: Select, SelectClear, SelectContent, SelectItem, SelectTrigger, SelectValue },
    props: { initial: { type: String, default: null } },
    setup(props) {
        const value = ref<string | null>(props.initial);
        return { value };
    },
    template: `
        <UiSelect :model-value="value" @update:model-value="value = $event">
            <SelectTrigger aria-label="Status"><SelectValue placeholder="Select One" /><SelectClear v-if="value != null" @clear="value = null" /></SelectTrigger>
            <SelectContent><SelectItem value="new">new</SelectItem><SelectItem value="qualified">qualified</SelectItem></SelectContent>
        </UiSelect>
    `
});

describe('SelectClear', () => {
    // jsdom lacks pointer capture, which Reka's trigger calls on pointerdown; without it a press that reached the
    // trigger would throw instead of opening the list, and the test could not tell the two apart.
    const proto = Element.prototype as Partial<Pick<Element, 'hasPointerCapture' | 'releasePointerCapture'>>;
    const stubbed = !proto.hasPointerCapture;
    beforeAll(() => {
        if (!stubbed) return;
        proto.hasPointerCapture = () => false;
        proto.releasePointerCapture = () => undefined;
    });
    afterAll(() => {
        if (!stubbed) return;
        delete proto.hasPointerCapture;
        delete proto.releasePointerCapture;
    });

    it('shows only while the Select holds a value', async () => {
        const empty = mount(Harness, { attachTo: document.body });
        expect(empty.find('[data-slot=select-clear]').exists()).toBe(false);
        empty.unmount();
        const filled = mount(Harness, { props: { initial: 'qualified' }, attachTo: document.body });
        expect(filled.find('[data-slot=select-clear]').exists()).toBe(true);
        filled.unmount();
    });

    it('unsets the value on click without opening the Select', async () => {
        const wrapper = mount(Harness, { props: { initial: 'qualified' }, attachTo: document.body });
        const clear = wrapper.get('[data-slot=select-clear]').element;
        // jsdom has no PointerEvent; a MouseEvent of the same type reaches the same listeners.
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'click']) {
            clear.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, cancelable: true }));
        }
        await settle();
        expect(wrapper.get('[role=combobox]').attributes('aria-expanded')).toBe('false');
        expect(document.body.querySelector('[role=listbox]')).toBeNull();
        expect(wrapper.find('[data-slot=select-clear]').exists()).toBe(false);
        expect(wrapper.get('[role=combobox]').text()).toContain('Select One');
        wrapper.unmount();
    });
});
