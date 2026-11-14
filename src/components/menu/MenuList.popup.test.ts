import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';
import MenuList from './MenuList.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = (command = vi.fn()): MenuModelItem[] => [{ label: 'Documents', items: [{ label: 'New', command }, { label: 'Search' }] }, { separator: true }, { label: 'Quit', command }];

type Exposed = { toggle: (event: Event, target?: HTMLElement) => void; show: (event: Event, target?: HTMLElement) => void; hide: () => void };

const flush = async () => {
    await nextTick();
    await nextTick();
};

// A trigger that calls `menu.toggle($event)`, as PrimeVue's popup Menu demos do.
function popup(props: Record<string, unknown> = {}, host: HTMLElement = document.body) {
    const trigger = document.createElement('button');
    trigger.textContent = 'Options';
    host.appendChild(trigger);
    const wrapper = tracked(mount(MenuList, { props: { model: model(), popup: true, ...props }, attachTo: host }));
    const menu = wrapper.vm as unknown as Exposed;
    trigger.addEventListener('click', (event) => menu.toggle(event));
    const open = async () => {
        trigger.click();
        await flush();
    };
    const list = () => document.querySelector<HTMLElement>('[data-slot=menu-list]');
    const container = () => document.querySelector<HTMLElement>('[data-slot=menu]');
    const item = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find((i) => i.textContent?.trim() === label)!;
    const active = () => {
        const id = list()?.getAttribute('aria-activedescendant');
        return id ? document.getElementById(id)?.textContent?.trim() : undefined;
    };
    const press = async (code: string, init: KeyboardEventInit = {}) => {
        list()!.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true, ...init }));
        await flush();
    };
    return { wrapper, menu, trigger, open, list, container, item, active, press };
}

describe('MenuList popup', () => {
    it('is hidden until toggled, then opens in the body under the trigger, stacked, focused and announced', async () => {
        const { wrapper, trigger, open, list, container, active, press } = popup();
        Object.defineProperty(trigger, 'offsetWidth', { configurable: true, value: 300 });
        expect(list()).toBeNull();
        await open();
        expect(container()!.parentElement).toBe(document.body);
        expect(container()!.style.position).toBe('absolute');
        expect(container()!.style.top).toBe('0px');
        expect(container()!.style.insetInlineStart).toBe('0px');
        expect(container()!.style.zIndex).toBe('1001');
        expect(container()!.style.minWidth).toBe('300px');
        expect(document.activeElement).toBe(list());
        expect(wrapper.emitted('show')).toHaveLength(1);
        expect(active()).toBeUndefined();
        await press('ArrowDown');
        expect(active()).toBe('New');
    });

    it('closes on a second toggle and clears its z-index', async () => {
        const { wrapper, open, list, container } = popup();
        await open();
        const element = container()!;
        await open();
        expect(list()).toBeNull();
        expect(wrapper.emitted('hide')).toHaveLength(1);
        expect(element.style.zIndex).toBe('');
    });

    it('closes on a click outside, but not on a click inside', async () => {
        const { open, list } = popup();
        await open();
        list()!.click();
        await flush();
        expect(list()).not.toBeNull();
        document.body.click();
        await flush();
        expect(list()).toBeNull();
    });

    it('runs a clicked item with PrimeVue’s event, including the item id, and closes', async () => {
        const command = vi.fn();
        const { open, list, item } = popup({ model: model(command) });
        await open();
        const quit = item('Quit');
        quit.click();
        await flush();
        expect(command).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), item: expect.objectContaining({ label: 'Quit' }), id: quit.id });
        expect(list()).toBeNull();
    });

    it('closes with Escape and Alt+ArrowUp back to the trigger, and with Tab', async () => {
        const { trigger, open, list, press } = popup();
        await open();
        await press('Escape');
        expect(list()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        await open();
        await press('ArrowUp', { altKey: true });
        expect(list()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        await open();
        await press('Tab');
        expect(list()).toBeNull();
    });

    it('runs the focused item with Enter, focusing the trigger, and closes', async () => {
        const command = vi.fn();
        const { trigger, open, list, press } = popup({ model: model(command) });
        await open();
        await press('ArrowDown');
        await press('Enter');
        expect(command).toHaveBeenCalledTimes(1);
        expect(list()).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });

    it('closes on a scroll of the trigger’s scrollable ancestor and on a resize', async () => {
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const { open, list } = popup({}, scroller);
        await open();
        scroller.dispatchEvent(new Event('scroll'));
        await flush();
        expect(list()).toBeNull();
        await open();
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await flush();
        });
        expect(list()).toBeNull();
    });

    it('stays in place with appendTo self and stacks from baseZIndex, or not at all without autoZIndex', async () => {
        const self = popup({ appendTo: 'self', baseZIndex: 2000 });
        await self.open();
        expect(self.container()!.parentElement).not.toBe(document.body);
        expect(self.container()!.style.zIndex).toBe('2001');
        self.wrapper.unmount();
        const plain = popup({ autoZIndex: false });
        await plain.open();
        expect(plain.container()!.style.zIndex).toBe('');
    });

    it('positions under an explicit toggle target', async () => {
        const { menu, container } = popup();
        const target = document.createElement('div');
        target.getBoundingClientRect = () => ({ top: 40, left: 25, width: 10, height: 20, right: 35, bottom: 60, x: 25, y: 40, toJSON: () => ({}) });
        Object.defineProperty(target, 'offsetHeight', { configurable: true, value: 20 });
        document.body.appendChild(target);
        menu.toggle(new MouseEvent('click'), target);
        await flush();
        expect(container()!.style.top).toBe('60px');
        expect(container()!.style.insetInlineStart).toBe('25px');
    });
});

describe('MenuList popup teardown and appendTo', () => {
    it('clears its z-index entry and its click, scroll and resize listeners, each with its capture flag, when unmounted while open', async () => {
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const listeners = spyListeners();
        try {
            const first = popup({}, scroller);
            await first.open();
            expect(first.container()!.style.zIndex).toBe('1001');
            first.wrapper.unmount();
            expect(listeners.added(['click'], [document]).map((l) => l.capture)).toEqual([true]);
            expect(listeners.added(['scroll'], [scroller])).toHaveLength(1);
            expect(listeners.added(['resize'], [window]).length).toBeGreaterThan(0);
            expect(listeners.leaked(['click', 'scroll', 'resize'], [document, window, scroller])).toEqual([]);
            // A leaked entry would stack the next popup at 1002.
            const second = popup();
            await second.open();
            expect(second.container()!.style.zIndex).toBe('1001');
        } finally {
            listeners.restore();
        }
    });

    it('teleports to an appendTo selector or element', async () => {
        const host = document.createElement('section');
        host.id = 'overlay-host';
        document.body.appendChild(host);
        const bySelector = popup({ appendTo: '#overlay-host' });
        await bySelector.open();
        expect(bySelector.container()!.parentElement).toBe(host);
        bySelector.wrapper.unmount();
        const element = document.createElement('aside');
        document.body.appendChild(element);
        const byElement = popup({ appendTo: element });
        await byElement.open();
        expect(byElement.container()!.parentElement).toBe(element);
    });

    it('hands every item slot its own attribute bundles', () => {
        const seen: { action: object; icon: object; label: object }[] = [];
        const wrapper = tracked(
            mount(MenuList, {
                props: { model: model() },
                slots: {
                    item: (slotProps: { props: { action: object; icon: object; label: object } }) => {
                        seen.push(slotProps.props);
                        return h('span');
                    }
                }
            })
        );
        expect(wrapper.exists()).toBe(true);
        expect(seen.length).toBeGreaterThan(1);
        expect(seen[0]!.icon).not.toBe(seen[1]!.icon);
        expect(seen[0]!.label).not.toBe(seen[1]!.label);
        expect(seen[0]!.action).not.toBe(seen[1]!.action);
    });
});

describe('MenuList props, events and slots', () => {
    function inline(props: Record<string, unknown> = {}, slots: Record<string, string> = {}, attrs: Record<string, unknown> = {}) {
        return tracked(mount(MenuList, { props: { model: model(), ...props }, slots, attrs, attachTo: document.body }));
    }

    it('takes tabindex, aria-label and aria-labelledby onto the list', () => {
        const list = inline({ tabindex: 2, ariaLabel: 'Actions', ariaLabelledby: 'heading' }).get('[data-slot=menu-list]');
        expect(list.attributes('tabindex')).toBe('2');
        expect(list.attributes('aria-label')).toBe('Actions');
        expect(list.attributes('aria-labelledby')).toBe('heading');
    });

    it('emits focus and blur with the focus event', () => {
        const wrapper = inline();
        const list = wrapper.get('[data-slot=menu-list]').element as HTMLElement;
        list.focus();
        list.blur();
        expect(wrapper.emitted('focus')![0]![0]).toBeInstanceOf(FocusEvent);
        expect(wrapper.emitted('blur')![0]![0]).toBeInstanceOf(FocusEvent);
    });

    it('builds the root and item ids from an id attribute, as PrimeVue’s $id does', () => {
        const wrapper = inline({}, {}, { id: 'config_menu' });
        expect(wrapper.get('[data-slot=menu]').attributes('id')).toBe('config_menu');
        expect(wrapper.get('[data-slot=menu-list]').attributes('id')).toBe('config_menu_list');
        expect(wrapper.findAll('[role=menuitem]').map((i) => i.attributes('id'))).toEqual(['config_menu_0_0', 'config_menu_0_1', 'config_menu_2']);
    });

    it('renders the start and end slots around the list', () => {
        const wrapper = inline({}, { start: '<span>S</span>', end: '<span>E</span>' });
        const children = Array.from(wrapper.get('[data-slot=menu]').element.children).map((c) => c.getAttribute('data-slot'));
        expect(children).toEqual(['menu-start', 'menu-list', 'menu-end']);
    });

    it('renders an item slot with item, label and props, and props.action keeps click and Enter', async () => {
        const command = vi.fn();
        const wrapper = inline({ model: model(command) }, { item: `<template #item="{ item, label, props }"><a v-bind="props.action" data-testid="custom"><span v-bind="props.label">{{ label }}!</span><i v-bind="props.icon" /></a></template>` });
        const custom = wrapper.findAll('[data-testid=custom]');
        expect(custom.map((c) => c.text())).toEqual(['New!', 'Search!', 'Quit!']);
        expect(custom[0]!.attributes('tabindex')).toBe('-1');
        expect(custom[0]!.attributes('data-slot')).toBe('menu-item-link');
        expect(custom[0]!.get('i').attributes('data-slot')).toBe('menu-item-icon');
        expect(custom[0]!.element.closest('[role=menuitem]')).not.toBeNull();
        await custom[2]!.trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        const list = wrapper.get('[data-slot=menu-list]');
        (list.element as HTMLElement).focus();
        await list.trigger('keydown', { code: 'Enter', key: 'Enter' });
        expect(command).toHaveBeenCalledTimes(2);
        expect(command).toHaveBeenLastCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'New' }) }));
    });

    it('renders an itemicon slot with the item and the icon class for every item', () => {
        const wrapper = inline({}, { itemicon: `<template #itemicon="{ item, class: cls }"><b data-testid="icon" :class="cls">{{ item.label[0] }}</b></template>` });
        const icons = wrapper.findAll('[data-testid=icon]');
        expect(icons.map((i) => i.text())).toEqual(['N', 'S', 'Q']);
        expect(icons[0]!.classes()).toContain('size-4');
    });

    it('renders submenulabel, or submenuheader when there is no submenulabel, with the group item', () => {
        const label = inline({}, { submenulabel: `<template #submenulabel="{ item }">[{{ item.label }}]</template>` });
        expect(label.get('[data-slot=menu-group-label]').text()).toBe('[Documents]');
        const header = inline({}, { submenuheader: `<template #submenuheader="{ item }">({{ item.label }})</template>` });
        expect(header.get('[data-slot=menu-group-label]').text()).toBe('(Documents)');
    });
});
