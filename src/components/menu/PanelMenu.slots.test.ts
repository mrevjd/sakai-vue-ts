import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import PanelMenu from './PanelMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = (command = vi.fn()): MenuModelItem[] => [
    {
        label: 'Files',
        command,
        items: [
            { label: 'Docs', items: [{ label: 'Report', command }] },
            { label: 'Notes', command }
        ]
    },
    { label: 'Home', command }
];

function setup(slots: Record<string, string>, command = vi.fn(), attrs: Record<string, unknown> = {}) {
    return tracked(mount(PanelMenu, { props: { model: model(command) }, slots, attrs, attachTo: document.body }));
}

const ITEM_SLOT = `<template #item="{ item, root, active, hasSubmenu, label, props }">
    <a v-if="!root" v-bind="props.action" data-testid="sub"><span v-bind="props.label">{{ label }}</span><i v-if="hasSubmenu" v-bind="props.submenuicon" /></a>
    <span v-else data-testid="root" :data-active="String(!!active)" :data-has-submenu="hasSubmenu" :data-keys="Object.keys(props).join(',')"><i v-bind="props.icon" /><span v-bind="props.label">{{ label }}</span></span>
</template>`;

const press = async (element: Element, code: string, key = code) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }));
    await nextTick();
};
const roots = (wrapper: VueWrapper) => wrapper.findAll('[data-testid=root]');
const subs = (wrapper: VueWrapper) =>
    wrapper
        .findAll('[data-testid=sub]')
        .filter((s) => s.isVisible())
        .map((s) => s.text());

describe('PanelMenu item slot', () => {
    it('draws root headers with root, active, hasSubmenu, label and the icon and label bundles', async () => {
        const wrapper = setup({ item: ITEM_SLOT });
        expect(roots(wrapper).map((r) => [r.text(), r.attributes('data-has-submenu'), r.attributes('data-keys')])).toEqual([
            ['Files', 'true', 'icon,label'],
            ['Home', 'false', 'icon,label']
        ]);
        const header = roots(wrapper)[0]!.element.closest<HTMLElement>('[data-slot=panel-menu-header]')!;
        expect(header.getAttribute('role')).toBe('button');
        expect(header.getAttribute('tabindex')).toBe('0');
        await roots(wrapper)[0]!.trigger('click');
        expect(header.getAttribute('aria-expanded')).toBe('true');
        expect(roots(wrapper)[0]!.attributes('data-active')).toBe('true');
    });

    it('toggles a slotted header with Enter, handing the command the keyboard event', async () => {
        const command = vi.fn();
        const wrapper = setup({ item: ITEM_SLOT }, command);
        const header = roots(wrapper)[0]!.element.closest<HTMLElement>('[data-slot=panel-menu-header]')!;
        header.focus();
        await press(header, 'Enter');
        expect(header.getAttribute('aria-expanded')).toBe('true');
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ originalEvent: expect.any(KeyboardEvent) }));
    });

    it('draws tree items with the action bundle, which keeps click and Enter', async () => {
        const command = vi.fn();
        const wrapper = setup({ item: ITEM_SLOT }, command);
        await roots(wrapper)[0]!.trigger('click');
        expect(subs(wrapper)).toEqual(['Docs', 'Notes']);
        const docs = wrapper.findAll('[data-testid=sub]').find((s) => s.text() === 'Docs')!;
        expect(docs.attributes('tabindex')).toBe('-1');
        expect(docs.attributes('data-slot')).toBe('menu-item-link');
        expect(docs.get('i').attributes('data-slot')).toBe('menu-item-submenu-icon');
        await docs.trigger('click');
        expect(subs(wrapper)).toEqual(['Docs', 'Report', 'Notes']);
        command.mockClear();
        const tree = wrapper.get('[role=tree]').element;
        expect(document.activeElement).toBe(tree);
        await press(tree, 'ArrowDown');
        await press(tree, 'Enter');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'Report' }) }));
    });
});

describe('PanelMenu icon slots', () => {
    it('hands submenuicon only active on a header and class and active in the tree', async () => {
        const wrapper = setup({ submenuicon: `<template #submenuicon="slotProps"><b data-testid="arrow">{{ JSON.stringify(slotProps) }}</b></template>` });
        expect(JSON.parse(wrapper.get('[data-testid=arrow]').text())).toEqual({ active: false });
        await wrapper.get('[data-slot=panel-menu-header]').trigger('click');
        const arrows = wrapper.findAll('[data-testid=arrow]').map((a) => JSON.parse(a.text()));
        expect(arrows[0]).toEqual({ active: true });
        expect(arrows[1]).toEqual({ class: 'size-4 shrink-0', active: false });
    });

    it('hands headericon the item and class on headers, and itemicon the same in the tree', async () => {
        const wrapper = setup({
            headericon: `<template #headericon="{ item, class: cls }"><b data-testid="header-icon" :class="cls">{{ item.label }}</b></template>`,
            itemicon: `<template #itemicon="{ item, class: cls }"><b data-testid="item-icon" :class="cls">{{ item.label }}</b></template>`
        });
        expect(wrapper.findAll('[data-testid=header-icon]').map((i) => i.text())).toEqual(['Files', 'Home']);
        expect(wrapper.get('[data-testid=header-icon]').classes()).toContain('size-4');
        await wrapper.get('[data-slot=panel-menu-header]').trigger('click');
        expect(
            wrapper
                .findAll('[data-testid=item-icon]')
                .filter((i) => i.isVisible())
                .map((i) => i.text())
        ).toEqual(['Docs', 'Notes']);
    });

    it('builds its ids from an id attribute, as PrimeVue’s $id does', () => {
        const wrapper = setup({}, vi.fn(), { id: 'nav' });
        expect(wrapper.get('[data-slot=panel-menu]').attributes('id')).toBe('nav');
        expect(wrapper.findAll('[data-slot=panel-menu-header]').map((h) => h.attributes('id'))).toEqual(['nav_0_header', 'nav_1_header']);
        expect(wrapper.get('[role=tree]').attributes('id')).toBe('nav_0_list');
    });

    it('hands every header and tree item slot its own attribute bundles', () => {
        const seen: { root: boolean; props: Record<string, object> }[] = [];
        const wrapper = setup({
            item: ((slotProps: { root: boolean; props: Record<string, object> }) => {
                seen.push(slotProps);
                return h('span');
            }) as unknown as string
        });
        expect(wrapper.exists()).toBe(true);
        const headers = seen.filter((s) => s.root).map((s) => s.props);
        const items = seen.filter((s) => !s.root).map((s) => s.props);
        expect(headers.length).toBeGreaterThan(1);
        expect(items.length).toBeGreaterThan(1);
        expect(headers[0]).not.toBe(headers[1]);
        for (const key of ['icon', 'label']) expect(headers[0]![key]).not.toBe(headers[1]![key]);
        for (const key of ['action', 'icon', 'label', 'submenuicon']) expect(items[0]![key]).not.toBe(items[1]![key]);
    });

    it('hands the same header and tree item a fresh bundle on every render', async () => {
        const seen: { label: string; props: Record<string, object> }[] = [];
        const wrapper = setup({
            // Copied at render time: a tree item draws the slot as a functional component, whose props object Vue
            // updates in place on the next render.
            item: ((slotProps: { label: string; props: Record<string, object> }) => {
                seen.push({ label: slotProps.label, props: slotProps.props });
                return h('span', slotProps.label);
            }) as unknown as string
        });
        await wrapper.get('[data-slot=panel-menu-header]').trigger('click');
        const tree = wrapper.find('[role=tree]');
        (tree.element as HTMLElement).focus();
        await tree.trigger('keydown', { code: 'ArrowDown', key: 'ArrowDown' });
        const byLabel = (label: string) => seen.filter((s) => s.label === label).map((s) => s.props);
        const firstHeader = byLabel(seen[0]!.label);
        expect(firstHeader.length).toBeGreaterThan(1);
        for (const key of ['icon', 'label']) expect(firstHeader[0]![key]).not.toBe(firstHeader[firstHeader.length - 1]![key]);
        const treeLabels = [...new Set(seen.map((s) => s.label))].filter((label) => byLabel(label).length > 1 && byLabel(label)[0]!.action);
        expect(treeLabels.length).toBeGreaterThan(0);
        const treeItem = byLabel(treeLabels[0]!);
        for (const key of ['action', 'icon', 'label']) expect(treeItem[0]![key]).not.toBe(treeItem[treeItem.length - 1]![key]);
    });
});
