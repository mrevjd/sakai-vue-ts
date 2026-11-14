import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tracked, unmountTracked } from '@/test/tracked';
import MenuList from './MenuList.vue';
import PanelMenu from './PanelMenu.vue';
import TieredMenu from './TieredMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

// PrimeVue resolves label, visible and disabled when they are functions (Menu's label()/visible()/disabled(), and
// resolve() through getItemProp in TieredMenu and PanelMenu), and binds an item's style on its li, panel or
// separator and a PanelMenu item's headerClass on its header.
const fields = (command = vi.fn()): MenuModelItem[] => [
    { label: () => 'Computed', style: { color: 'red' }, command },
    { label: 'Hidden', visible: () => false },
    { label: 'Locked', disabled: () => true, command },
    { separator: true, style: { margin: '3px' }, class: 'sep-class' }
];

const labels = (wrapper: VueWrapper, selector: string) => wrapper.findAll(selector).map((i) => i.text());
const liOf = (wrapper: VueWrapper, label: string) =>
    wrapper
        .findAll('[role=menuitem]')
        .find((i) => i.text() === label)!
        .element.closest('li')!;

describe('function-valued label, visible and disabled, and style', () => {
    it('Menu resolves them and binds style on the item li and the separator', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(MenuList, { props: { model: fields(command) }, attachTo: document.body }));
        expect(labels(wrapper, '[role=menuitem]')).toEqual(['Computed', 'Locked']);
        expect(liOf(wrapper, 'Computed').style.color).toBe('red');
        const locked = wrapper.findAll('[role=menuitem]').find((i) => i.text() === 'Locked')!;
        expect(locked.attributes('aria-disabled')).toBe('true');
        expect(locked.attributes('data-disabled')).toBe('true');
        await locked.trigger('click');
        expect(command).not.toHaveBeenCalled();
        const separator = wrapper.get('[role=separator]');
        expect((separator.element as HTMLElement).style.margin).toBe('3px');
        expect(separator.classes()).toContain('sep-class');
    });

    // Menu's label(), visible() and disabled() call the item's own method (`item.label()`), so `this` is the item.
    it('Menu calls function-valued label, visible and disabled bound to the item, in the list, group label and item slot', async () => {
        const command = vi.fn();
        const bound = {
            name: 'Bound',
            locked: true,
            label(this: { name: string }) {
                return this.name;
            },
            visible(this: { name: string }) {
                return this.name === 'Bound';
            },
            disabled(this: { locked: boolean }) {
                return this.locked;
            },
            command
        } as unknown as MenuModelItem;
        const group = {
            title: 'Group',
            label(this: { title: string }) {
                return this.title;
            },
            items: [bound]
        } as unknown as MenuModelItem;
        const wrapper = tracked(mount(MenuList, { props: { model: [group] }, attachTo: document.body }));
        expect(wrapper.get('[data-slot=menu-group-label]').text()).toBe('Group');
        const item = wrapper.get('[role=menuitem]');
        expect(item.text()).toBe('Bound');
        expect(item.attributes('aria-disabled')).toBe('true');
        await item.trigger('click');
        expect(command).not.toHaveBeenCalled();
        const slotted = tracked(mount(MenuList, { props: { model: [bound] }, slots: { item: '<template #item="{ label }"><span data-testid="slot-label">{{ label }}</span></template>' } }));
        expect(slotted.get('[data-testid=slot-label]').text()).toBe('Bound');
        expect(slotted.get('[role=menuitem]').attributes('aria-label')).toBe('Bound');
    });

    it('Menu binds a child separator’s style, and its group’s class, as PrimeVue’s template does', () => {
        const model: MenuModelItem[] = [{ label: 'Group', class: 'group-class', items: [{ label: 'A' }, { separator: true, style: { margin: '5px' }, class: 'child-class' }] }];
        const wrapper = tracked(mount(MenuList, { props: { model } }));
        const separator = wrapper.get('[role=separator]');
        expect((separator.element as HTMLElement).style.margin).toBe('5px');
        expect(separator.classes()).toContain('group-class');
        expect(separator.classes()).not.toContain('child-class');
    });

    it('Menu hides an item whose visible function returns nothing; TieredMenu shows it, each as in PrimeVue', () => {
        const model = [{ label: 'Maybe', visible: (() => undefined) as unknown as () => boolean }];
        expect(tracked(mount(MenuList, { props: { model } })).findAll('[role=menuitem]')).toHaveLength(0);
        expect(tracked(mount(TieredMenu, { props: { model } })).findAll('[role=menuitem]')).toHaveLength(1);
    });

    it('TieredMenu resolves them, skips the disabled item from the keyboard and binds style on the li and separator', async () => {
        const wrapper = tracked(mount(TieredMenu, { props: { model: fields() }, attachTo: document.body }));
        expect(labels(wrapper, '[role=menuitem]')).toEqual(['Computed', 'Locked']);
        expect(liOf(wrapper, 'Computed').style.color).toBe('red');
        expect(wrapper.findAll('[role=menuitem]')[1]!.attributes('aria-disabled')).toBe('true');
        const separator = wrapper.get('[role=separator]');
        expect((separator.element as HTMLElement).style.margin).toBe('3px');
        expect(separator.classes()).toContain('sep-class');
        const menubar = wrapper.get('[role=menubar]');
        (menubar.element as HTMLElement).focus();
        await menubar.trigger('keydown', { code: 'End', key: 'End' });
        expect(document.getElementById(menubar.attributes('aria-activedescendant')!)!.textContent?.trim()).toBe('Computed');
    });

    it('PanelMenu resolves them, binds style on the panel, tree li and separator, and headerClass on the header', async () => {
        const model: MenuModelItem[] = [
            {
                label: () => 'Files',
                style: { color: 'blue' },
                headerClass: 'header-extra',
                items: [
                    { label: () => 'Doc', style: { color: 'green' } },
                    { label: 'Gone', visible: () => false },
                    { separator: true, style: { margin: '4px' }, class: 'tree-sep' }
                ]
            },
            { label: 'Off', disabled: () => true, headerClass: 'leaf-header', items: [{ label: 'X' }] }
        ];
        const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
        const headers = wrapper.findAll('[data-slot=panel-menu-header]');
        expect(headers.map((h) => h.text())).toEqual(['Files', 'Off']);
        expect(headers[0]!.classes()).toContain('header-extra');
        expect(headers[1]!.classes()).toContain('leaf-header');
        expect(headers[1]!.attributes('tabindex')).toBe('-1');
        expect(headers[1]!.attributes('data-disabled')).toBe('true');
        expect((wrapper.findAll('[data-slot=panel-menu-panel]')[0]!.element as HTMLElement).style.color).toBe('blue');
        await headers[0]!.trigger('click');
        const doc = wrapper.findAll('[role=treeitem]').find((t) => t.attributes('aria-label') === 'Doc')!;
        expect((doc.element as HTMLElement).style.color).toBe('green');
        expect(wrapper.findAll('[role=treeitem]').map((t) => t.attributes('aria-label'))).not.toContain('Gone');
        const separator = wrapper.get('[role=separator]');
        expect((separator.element as HTMLElement).style.margin).toBe('4px');
        expect(separator.classes()).toContain('tree-sep');
    });
});
