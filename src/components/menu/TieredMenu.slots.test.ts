import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import TieredMenu from './TieredMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = (command = vi.fn()): MenuModelItem[] => [
    { label: 'File', items: [{ label: 'New', command }, { label: 'Open' }] },
    { label: 'Quit', command }
];

function setup(slots: Record<string, string>, command = vi.fn(), attrs: Record<string, unknown> = {}) {
    return tracked(mount(TieredMenu, { props: { model: model(command) }, slots, attrs, attachTo: document.body }));
}

const ITEM_SLOT = `<template #item="{ item, label, hasSubmenu, props }"><a v-bind="props.action" data-testid="custom" :data-has-submenu="hasSubmenu"><span v-bind="props.label">{{ label }}*</span><i v-if="hasSubmenu" v-bind="props.submenuicon" /></a></template>`;

describe('TieredMenu slots', () => {
    it('renders an item slot with item, label, hasSubmenu and the port’s attribute bundles', () => {
        const wrapper = setup({ item: ITEM_SLOT });
        const custom = wrapper.findAll('[data-testid=custom]');
        expect(custom.map((c) => c.text())).toEqual(['File*', 'Quit*']);
        expect(custom.map((c) => c.attributes('data-has-submenu'))).toEqual(['true', 'false']);
        expect(custom[0]!.attributes('tabindex')).toBe('-1');
        expect(custom[0]!.attributes('data-slot')).toBe('menu-item-link');
        expect(custom[0]!.get('span').attributes('data-slot')).toBe('menu-item-label');
        expect(custom[0]!.get('i').attributes('data-slot')).toBe('menu-item-submenu-icon');
        const menuitem = custom[0]!.element.closest('[role=menuitem]')!;
        expect(menuitem.getAttribute('aria-haspopup')).toBe('menu');
        expect(menuitem.getAttribute('aria-expanded')).toBe('false');
    });

    it('keeps click, hover and keyboard behaviour through props.action', async () => {
        const command = vi.fn();
        const wrapper = setup({ item: ITEM_SLOT }, command);
        const file = () => wrapper.findAll('[data-testid=custom]').find((c) => c.text() === 'File*')!;
        await file().trigger('click');
        expect(file().element.closest('[role=menuitem]')!.getAttribute('aria-expanded')).toBe('true');
        // mouseenter does not bubble; a pointer over the slot's element also enters the wrapper around it.
        const quitItem = wrapper.findAll('[role=menuitem]').find((i) => i.text() === 'Quit*')!;
        await quitItem.trigger('mouseenter');
        expect(wrapper.find('[data-slot=tiered-menu-submenu]').exists()).toBe(false);
        await file().trigger('click');
        await wrapper
            .findAll('[data-testid=custom]')
            .find((c) => c.text() === 'New*')!
            .trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(wrapper.find('[data-slot=tiered-menu-submenu]').exists()).toBe(false);
        const menubar = wrapper.get('[role=menubar]');
        (menubar.element as HTMLElement).focus();
        await menubar.trigger('keydown', { code: 'ArrowRight', key: 'ArrowRight' });
        await menubar.trigger('keydown', { code: 'Enter', key: 'Enter' });
        expect(command).toHaveBeenCalledTimes(2);
    });

    it('renders an itemicon slot with the item and the icon class', async () => {
        const wrapper = setup({ itemicon: `<template #itemicon="{ item, class: cls }"><b data-testid="icon" :class="cls">{{ item.label[0] }}</b></template>` });
        expect(wrapper.findAll('[data-testid=icon]').map((i) => i.text())).toEqual(['F', 'Q']);
        expect(wrapper.get('[data-testid=icon]').classes()).toContain('size-4');
    });

    it('renders a submenuicon slot with the icon class and whether the group is open', async () => {
        const wrapper = setup({ submenuicon: `<template #submenuicon="{ active, class: cls }"><b data-testid="arrow" :class="cls">{{ active ? 'open' : 'shut' }}</b></template>` });
        expect(wrapper.get('[data-testid=arrow]').text()).toBe('shut');
        expect(wrapper.get('[data-testid=arrow]').classes()).toContain('size-4');
        await wrapper.get('[aria-haspopup=menu]').trigger('click');
        expect(wrapper.get('[data-testid=arrow]').text()).toBe('open');
    });

    it('builds its ids from an id attribute, as PrimeVue’s $id does', () => {
        const wrapper = setup({}, vi.fn(), { id: 'actions' });
        expect(wrapper.get('[data-slot=tiered-menu]').attributes('id')).toBe('actions');
        expect(wrapper.get('[role=menubar]').attributes('id')).toBe('actions_list');
        expect(wrapper.findAll('[role=menuitem]').map((i) => i.attributes('id'))).toEqual(['actions_0', 'actions_1']);
    });

    it('hands every item slot its own attribute bundles', async () => {
        const seen: Record<string, object>[] = [];
        const wrapper = tracked(
            mount(TieredMenu, {
                props: {
                    model: [
                        { label: 'A', items: [{ label: 'A1' }] },
                        { label: 'B', items: [{ label: 'B1' }] }
                    ]
                },
                slots: {
                    item: (slotProps: { props: Record<string, object> }) => {
                        seen.push(slotProps.props);
                        return h('span');
                    }
                }
            })
        );
        expect(wrapper.exists()).toBe(true);
        expect(seen.length).toBeGreaterThan(1);
        for (const key of ['action', 'icon', 'label', 'submenuicon']) expect(seen[0]![key]).not.toBe(seen[1]![key]);
    });

    it('hands the same item a fresh bundle on every render', async () => {
        const seen: Record<string, object>[] = [];
        const items: MenuModelItem[] = [{ label: 'A', items: [{ label: 'A1' }] }];
        const wrapper = tracked(
            mount(TieredMenu, {
                props: { model: items },
                slots: {
                    item: (slotProps: { item: MenuModelItem; props: Record<string, object> }) => {
                        if (slotProps.item.label === items[0]!.label) seen.push(slotProps.props);
                        return h('span');
                    }
                }
            })
        );
        await wrapper.setProps({ model: [...items] });
        expect(seen.length).toBeGreaterThan(1);
        for (const key of ['action', 'icon', 'label', 'submenuicon']) expect(seen[0]![key]).not.toBe(seen[seen.length - 1]![key]);
    });
});
