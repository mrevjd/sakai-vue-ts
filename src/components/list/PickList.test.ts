import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { mockMatchMedia } from '@/test/media';
import { tracked, unmountTracked } from '@/test/tracked';
import PickList from './PickList.vue';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
}

type Model = [Item[], Item[]];
const items: Item[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: `Item ${id}` }));

function make(modelValue: Model | null = [items, []], props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
    const wrapper = tracked(
        mount(PickList<Item>, {
            props: { modelValue, dataKey: 'id', 'onUpdate:modelValue': (value: Model | null) => wrapper.setProps({ modelValue: value }), ...props },
            slots: { option: `<template #option="{ option }">{{ option.name }}</template>`, ...slots },
            attachTo: document.body
        })
    );
    return wrapper;
}

type Wrapper = ReturnType<typeof make>;
const list = (wrapper: Wrapper, side: 0 | 1) => wrapper.findAll('[data-slot=list-items]')[side]!;
const options = (wrapper: Wrapper, side: 0 | 1) => list(wrapper, side).findAll('[data-slot=list-item]');
const selected = (wrapper: Wrapper, side: 0 | 1) =>
    list(wrapper, side)
        .findAll('[data-slot=list-item][aria-selected=true]')
        .map((o) => o.text());
const ids = (wrapper: Wrapper) => (wrapper.props('modelValue') as Model).map((side) => side.map((item) => item.id));
const controls = (wrapper: Wrapper, slot: string) => wrapper.get(`[data-slot=${slot}]`);
const button = (wrapper: Wrapper, slot: string, label: string) => controls(wrapper, slot).get(`[aria-label="${label}"]`);
const disabledIn = (wrapper: Wrapper, slot: string) =>
    controls(wrapper, slot)
        .findAll('button')
        .map((b) => `${b.attributes('aria-label')}:${b.attributes('disabled') !== undefined}`);

async function doubleClick(option: ReturnType<typeof options>[number]): Promise<void> {
    // A browser's double-click: two clicks, then dblclick.
    await option.trigger('click');
    await option.trigger('click');
    await option.trigger('dblclick');
}

afterEach(unmountTracked);

describe('PickList transfers', () => {
    it('moves the source selection to the target and back', async () => {
        const wrapper = make();
        await options(wrapper, 0)[1]!.trigger('click');
        await button(wrapper, 'pick-list-transfer-controls', 'Move to Target').trigger('click');
        expect(ids(wrapper)).toEqual([['a', 'c', 'd', 'e'], ['b']]);
        await options(wrapper, 1)[0]!.trigger('click');
        await button(wrapper, 'pick-list-transfer-controls', 'Move to Source').trigger('click');
        expect(ids(wrapper)).toEqual([['a', 'c', 'd', 'e', 'b'], []]);
    });

    it('appends the moved items to the other list in click order', async () => {
        const wrapper = make();
        await options(wrapper, 0)[4]!.trigger('click');
        await options(wrapper, 0)[0]!.trigger('click');
        await button(wrapper, 'pick-list-transfer-controls', 'Move to Target').trigger('click');
        expect(ids(wrapper)).toEqual([
            ['b', 'c', 'd'],
            ['e', 'a']
        ]);
    });

    it('moves everything with the double arrows and clears both selections', async () => {
        const wrapper = make([items.slice(0, 3), items.slice(3)]);
        await options(wrapper, 0)[0]!.trigger('click');
        await options(wrapper, 1)[1]!.trigger('click');
        await button(wrapper, 'pick-list-transfer-controls', 'Move All to Target').trigger('click');
        expect(ids(wrapper)).toEqual([[], ['d', 'e', 'a', 'b', 'c']]);
        expect(selected(wrapper, 1)).toEqual([]);
        await options(wrapper, 1)[0]!.trigger('click');
        await button(wrapper, 'pick-list-transfer-controls', 'Move All to Source').trigger('click');
        expect(ids(wrapper)).toEqual([['d', 'e', 'a', 'b', 'c'], []]);
        expect(selected(wrapper, 0)).toEqual([]);
    });

    it('a double-click on an unselected item toggles it on and off, so nothing moves', async () => {
        const wrapper = make();
        await doubleClick(options(wrapper, 0)[1]!);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(selected(wrapper, 0)).toEqual([]);
    });

    it('a double-click on a selected item moves the whole selection, in click order', async () => {
        const wrapper = make();
        await options(wrapper, 0)[3]!.trigger('click');
        await options(wrapper, 0)[1]!.trigger('click');
        await doubleClick(options(wrapper, 0)[1]!);
        expect(ids(wrapper)).toEqual([
            ['a', 'c', 'e'],
            ['d', 'b']
        ]);
        await options(wrapper, 1)[0]!.trigger('click');
        await doubleClick(options(wrapper, 1)[0]!);
        expect(ids(wrapper)).toEqual([['a', 'c', 'e', 'd'], ['b']]);
    });
});

describe('PickList reordering', () => {
    it('reorders inside the target list', async () => {
        const wrapper = make([[], items.slice(0, 2)]);
        await options(wrapper, 1)[1]!.trigger('click');
        await button(wrapper, 'pick-list-target-controls', 'Move Up').trigger('click');
        expect(ids(wrapper)[1]).toEqual(['b', 'a']);
    });

    it('moves up in list order whatever the click order, and to the top one item at a time', async () => {
        const wrapper = make();
        await options(wrapper, 0)[3]!.trigger('click');
        await options(wrapper, 0)[2]!.trigger('click');
        await button(wrapper, 'pick-list-source-controls', 'Move Up').trigger('click');
        expect(ids(wrapper)[0]).toEqual(['a', 'c', 'd', 'b', 'e']);
        await button(wrapper, 'pick-list-source-controls', 'Move Top').trigger('click');
        expect(ids(wrapper)[0]).toEqual(['c', 'd', 'a', 'b', 'e']);
    });
});

describe('PickList buttons', () => {
    it('disables moves for a list with no selection and move-all for an empty list', async () => {
        const wrapper = make();
        expect(disabledIn(wrapper, 'pick-list-source-controls')).toEqual(['Move Up:true', 'Move Top:true', 'Move Down:true', 'Move Bottom:true']);
        expect(disabledIn(wrapper, 'pick-list-transfer-controls')).toEqual(['Move to Target:true', 'Move All to Target:false', 'Move to Source:true', 'Move All to Source:true']);
        expect(disabledIn(wrapper, 'pick-list-target-controls')).toEqual(['Move Up:true', 'Move Top:true', 'Move Down:true', 'Move Bottom:true']);
        await options(wrapper, 0)[2]!.trigger('click');
        expect(disabledIn(wrapper, 'pick-list-source-controls')).toEqual(['Move Up:false', 'Move Top:false', 'Move Down:false', 'Move Bottom:false']);
        expect(disabledIn(wrapper, 'pick-list-transfer-controls')).toEqual(['Move to Target:false', 'Move All to Target:false', 'Move to Source:true', 'Move All to Source:true']);
        await button(wrapper, 'pick-list-transfer-controls', 'Move to Target').trigger('click');
        expect(disabledIn(wrapper, 'pick-list-transfer-controls')).toEqual(['Move to Target:true', 'Move All to Target:false', 'Move to Source:true', 'Move All to Source:false']);
    });

    it('starts from a null model as PrimeVue does: two empty lists and every button disabled', async () => {
        const wrapper = make(null);
        expect(wrapper.findAll('[data-slot=list-empty]').map((e) => e.text())).toEqual(['No available options', 'No available options']);
        expect(wrapper.findAll('button').every((b) => b.attributes('disabled') !== undefined)).toBe(true);
        await wrapper.setProps({ modelValue: [items, []] });
        expect(options(wrapper, 0)).toHaveLength(5);
    });
});

describe('PickList layout', () => {
    it('prints no heading above the lists unless a header slot is given, and puts that one inside the list box', () => {
        const plain = make();
        expect(plain.text()).not.toContain('Available');
        expect(plain.find('[data-slot=list-header]').exists()).toBe(false);
        const withHeaders = make([items, []], {}, { sourceheader: 'From', targetheader: 'To' });
        expect(withHeaders.findAll('[data-slot=list-items] [data-slot=list-header]').map((h) => h.text())).toEqual(['From', 'To']);
    });

    it('shows "No available options" in the empty target list', () => {
        expect(list(make(), 1).get('[data-slot=list-empty]').text()).toBe('No available options');
    });

    it('caps both lists at scrollHeight, 14rem by default', () => {
        const heights = make()
            .findAll('[data-slot=list-container]')
            .map((c) => (c.element as HTMLElement).style.maxHeight);
        expect(heights).toEqual(['14rem', '14rem']);
    });

    it('centres each control column, and at the breakpoint stacks with centred control rows and down and up transfer icons', async () => {
        const media = mockMatchMedia(false);
        try {
            const wrapper = make([items, []], { breakpoint: '1400px' });
            expect(media.queries).toContain('(max-width: 1400px)');
            const slots = ['pick-list-source-controls', 'pick-list-transfer-controls', 'pick-list-target-controls'];
            const icon = (slot: string, label: string) => button(wrapper, slot, label).get('svg').html();
            for (const slot of slots) expect(controls(wrapper, slot).classes()).toEqual(expect.arrayContaining(['flex-col', 'justify-center']));
            expect(wrapper.get('[data-slot=pick-list]').classes()).toContain('flex-row');
            const wide = icon('pick-list-transfer-controls', 'Move to Target');
            media.set(true);
            await wrapper.vm.$nextTick();
            expect(wrapper.get('[data-slot=pick-list]').classes()).toContain('flex-col');
            for (const slot of slots) expect(controls(wrapper, slot).classes()).toEqual(expect.arrayContaining(['flex-row', 'justify-center']));
            expect(icon('pick-list-transfer-controls', 'Move to Target')).not.toBe(wide);
            expect(icon('pick-list-transfer-controls', 'Move to Target')).toBe(icon('pick-list-source-controls', 'Move Down'));
            expect(icon('pick-list-transfer-controls', 'Move All to Target')).toBe(icon('pick-list-source-controls', 'Move Bottom'));
            expect(icon('pick-list-transfer-controls', 'Move to Source')).toBe(icon('pick-list-source-controls', 'Move Up'));
            expect(icon('pick-list-transfer-controls', 'Move All to Source')).toBe(icon('pick-list-source-controls', 'Move Top'));
        } finally {
            media.restore();
        }
    });
});
