import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { mockMatchMedia } from '@/test/media';
import { tracked, unmountTracked } from '@/test/tracked';
import OrderList from './OrderList.vue';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
}

const items: Item[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: `Item ${id}` }));
const labels = ['Move Up', 'Move Top', 'Move Down', 'Move Bottom'];

function make(modelValue: Item[] | null = items, props: Record<string, unknown> = {}) {
    const wrapper = tracked(
        mount(OrderList<Item>, {
            props: { modelValue, dataKey: 'id', 'onUpdate:modelValue': (value: Item[] | null) => wrapper.setProps({ modelValue: value }), ...props },
            slots: { option: `<template #option="{ option }">{{ option.name }}</template>` },
            attachTo: document.body
        })
    );
    return wrapper;
}

type Wrapper = ReturnType<typeof make>;
const options = (wrapper: Wrapper) => wrapper.findAll('[data-slot=list-item]');
const selectedIds = (wrapper: Wrapper) => options(wrapper).flatMap((option, index) => (option.attributes('aria-selected') === 'true' ? [items[index]!.id] : []));
const order = (wrapper: Wrapper) => (wrapper.props('modelValue') as Item[]).map((item) => item.id);
const button = (wrapper: Wrapper, label: string) => wrapper.get(`[aria-label="${label}"]`);
const disabled = (wrapper: Wrapper) => labels.map((label) => button(wrapper, label).attributes('disabled') !== undefined);

afterEach(unmountTracked);

describe('OrderList selection', () => {
    it('toggles an option on every plain click, modifiers or not, and shift-click selects no range', async () => {
        const wrapper = make();
        await options(wrapper)[0]!.trigger('click');
        await options(wrapper)[2]!.trigger('click');
        expect(selectedIds(wrapper)).toEqual(['a', 'c']);
        await options(wrapper)[4]!.trigger('click', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'c', 'e']);
        await options(wrapper)[0]!.trigger('click', { ctrlKey: true });
        expect(selectedIds(wrapper)).toEqual(['c', 'e']);
        await options(wrapper)[2]!.trigger('click');
        expect(selectedIds(wrapper)).toEqual(['e']);
    });

    it('with metaKeySelection, a plain click replaces the selection and Ctrl or Meta toggles, except after a touch', async () => {
        const wrapper = make(items, { metaKeySelection: true });
        await options(wrapper)[0]!.trigger('click');
        await options(wrapper)[2]!.trigger('click');
        expect(selectedIds(wrapper)).toEqual(['c']);
        await options(wrapper)[3]!.trigger('click', { ctrlKey: true });
        expect(selectedIds(wrapper)).toEqual(['c', 'd']);
        await options(wrapper)[2]!.trigger('click', { metaKey: true });
        expect(selectedIds(wrapper)).toEqual(['d']);
        await options(wrapper)[3]!.trigger('click');
        expect(selectedIds(wrapper)).toEqual(['d']);
        await options(wrapper)[1]!.trigger('touchend');
        await options(wrapper)[1]!.trigger('click');
        expect(selectedIds(wrapper)).toEqual(['b', 'd']);
    });

    it('announces the selection count in a polite status', async () => {
        const wrapper = make();
        const status = () => wrapper.findAll('[role=status]').map((s) => s.text());
        expect(status()).toEqual(['No selected item']);
        await options(wrapper)[1]!.trigger('click');
        await options(wrapper)[3]!.trigger('click');
        expect(status()).toEqual(['2 items selected']);
    });
});

describe('OrderList buttons', () => {
    it('disables the four buttons until something is selected, and again once it is deselected', async () => {
        const wrapper = make();
        expect(disabled(wrapper)).toEqual([true, true, true, true]);
        await options(wrapper)[1]!.trigger('click');
        expect(disabled(wrapper)).toEqual([false, false, false, false]);
        await options(wrapper)[1]!.trigger('click');
        expect(disabled(wrapper)).toEqual([true, true, true, true]);
    });

    it('moves one item with each of the four buttons', async () => {
        const wrapper = make();
        await options(wrapper)[1]!.trigger('click');
        await button(wrapper, 'Move Up').trigger('click');
        expect(order(wrapper)).toEqual(['b', 'a', 'c', 'd', 'e']);
        await button(wrapper, 'Move Bottom').trigger('click');
        expect(order(wrapper)).toEqual(['a', 'c', 'd', 'e', 'b']);
        await button(wrapper, 'Move Top').trigger('click');
        expect(order(wrapper)).toEqual(['b', 'a', 'c', 'd', 'e']);
        await button(wrapper, 'Move Down').trigger('click');
        expect(order(wrapper)).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    it('walks a multi-item selection in click order, as PrimeVue does', async () => {
        const wrapper = make();
        await options(wrapper)[3]!.trigger('click');
        await options(wrapper)[2]!.trigger('click');
        await button(wrapper, 'Move Up').trigger('click');
        // d moves above c, then c moves back above d: the order is unchanged and no update is emitted.
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        await options(wrapper)[3]!.trigger('click');
        await options(wrapper)[2]!.trigger('click');
        await options(wrapper)[1]!.trigger('click');
        await options(wrapper)[3]!.trigger('click');
        await button(wrapper, 'Move Top').trigger('click');
        expect(order(wrapper)).toEqual(['d', 'b', 'a', 'c', 'e']);
    });
});

describe('OrderList empty and loading states', () => {
    it('starts from a null model as PrimeVue does: an empty list with every button disabled', async () => {
        const wrapper = make(null);
        expect(options(wrapper)).toHaveLength(0);
        expect(wrapper.get('[data-slot=list-empty]').text()).toBe('No available options');
        expect(disabled(wrapper)).toEqual([true, true, true, true]);
        await wrapper.setProps({ modelValue: items });
        expect(options(wrapper).map((o) => o.text())).toEqual(items.map((i) => i.name));
    });

    it('shows "No available options" as an option and in a status when the list is empty', () => {
        const wrapper = make([]);
        const empty = wrapper.get('[data-slot=list-empty]');
        expect(empty.text()).toBe('No available options');
        expect(empty.attributes('role')).toBe('option');
        expect(wrapper.findAll('[role=status]').map((s) => s.text())).toEqual(['No available options', 'No selected item']);
    });
});

describe('OrderList layout', () => {
    it('caps the list at scrollHeight, 14rem by default', () => {
        expect((make().get('[data-slot=list-container]').element as HTMLElement).style.maxHeight).toBe('14rem');
        expect((make(items, { scrollHeight: '20rem' }).get('[data-slot=list-container]').element as HTMLElement).style.maxHeight).toBe('20rem');
    });

    it('stacks at the breakpoint and below with the controls in a centred row above the list', async () => {
        const media = mockMatchMedia(true);
        try {
            const wrapper = make(items, { breakpoint: '1400px' });
            // The query is read on mount, as PrimeVue reads it in mounted(), so the stacked layout lands on the next render.
            await wrapper.vm.$nextTick();
            expect(media.queries).toContain('(max-width: 1400px)');
            const root = wrapper.get('[data-slot=order-list]');
            const controls = wrapper.get('[data-slot=order-list-controls]');
            expect(root.classes()).toContain('flex-col');
            expect(controls.classes()).toEqual(expect.arrayContaining(['flex-row', 'justify-center']));
            expect(root.element.firstElementChild).toBe(controls.element);
            media.set(false);
            await wrapper.vm.$nextTick();
            expect(root.classes()).toContain('flex-row');
            expect(controls.classes()).toEqual(expect.arrayContaining(['flex-col', 'justify-center']));
        } finally {
            media.restore();
        }
    });

    it('defaults the breakpoint to 960px and never stacks when responsive is false', async () => {
        const media = mockMatchMedia(true);
        try {
            make();
            expect(media.queries).toContain('(max-width: 960px)');
            const wrapper = make(items, { responsive: false });
            await wrapper.vm.$nextTick();
            expect(wrapper.get('[data-slot=order-list]').classes()).toContain('flex-row');
        } finally {
            media.restore();
        }
    });

    it('renders the header slot inside the list box only when given', () => {
        expect(make().find('[data-slot=list-header]').exists()).toBe(false);
        const wrapper = tracked(mount(OrderList<Item>, { props: { modelValue: items, dataKey: 'id' }, slots: { header: 'Products' } }));
        expect(wrapper.get('[data-slot=list-items] [data-slot=list-header]').text()).toBe('Products');
    });
});
