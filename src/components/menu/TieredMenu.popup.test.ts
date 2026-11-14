import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';
import TieredMenu from './TieredMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = (command = vi.fn()): MenuModelItem[] => [
    { label: 'File', items: [{ label: 'New', command }] },
    { label: 'Quit', command }
];

type Exposed = { toggle: (event: Event) => void; show: (event: Event, isFocus?: boolean) => void; hide: (event?: Event, isFocus?: boolean) => void };

// A trigger button that calls `menu.toggle($event)`, as PrimeVue's popup demos do.
function popup(props: Record<string, unknown> = {}, host: HTMLElement = document.body) {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    host.appendChild(trigger);
    const wrapper = tracked(mount(TieredMenu, { props: { model: model(), popup: true, ...props }, attachTo: host }));
    const menu = wrapper.vm as unknown as Exposed;
    trigger.addEventListener('click', (event) => menu.toggle(event));
    const open = async () => {
        trigger.click();
        await nextTick();
        await nextTick();
    };
    const menubar = () => document.querySelector<HTMLElement>('[role=menubar]');
    const container = () => menubar()?.closest<HTMLElement>('[data-slot=tiered-menu]') ?? null;
    const item = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find((i) => i.textContent?.trim() === label)!;
    const press = async (code: string, init: KeyboardEventInit = {}) => {
        menubar()!.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true, ...init }));
        await nextTick();
        await nextTick();
    };
    return { wrapper, trigger, open, menubar, container, item, press };
}

describe('TieredMenu popup', () => {
    it('is hidden until toggled, then opens in the body under the trigger, stacked and focused', async () => {
        const { wrapper, trigger, open, menubar, container } = popup();
        Object.defineProperty(trigger, 'offsetWidth', { configurable: true, value: 300 });
        expect(menubar()).toBeNull();
        await open();
        expect(container()!.parentElement).toBe(document.body);
        expect(container()!.style.position).toBe('absolute');
        expect(container()!.style.top).toBe('0px');
        expect(container()!.style.insetInlineStart).toBe('0px');
        expect(container()!.style.zIndex).toBe('1001');
        expect(container()!.style.minWidth).toBe('300px');
        expect(document.activeElement).toBe(menubar());
        expect(wrapper.emitted('before-show')).toHaveLength(1);
        expect(wrapper.emitted('show')).toHaveLength(1);
        // A popup does not preselect an item on focus; the first ArrowDown does.
        expect(menubar()!.getAttribute('aria-activedescendant')).toBeNull();
    });

    it('closes on a second toggle, returning focus to the trigger', async () => {
        const { wrapper, trigger, open, menubar, container } = popup();
        await open();
        const element = container()!;
        await open();
        expect(menubar()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        expect(wrapper.emitted('before-hide')).toHaveLength(1);
        expect(wrapper.emitted('hide')).toHaveLength(1);
        expect(element.style.zIndex).toBe('');
    });

    it('closes on a click outside, but not on a click inside', async () => {
        const { open, menubar } = popup();
        await open();
        menubar()!.click();
        await nextTick();
        expect(menubar()).not.toBeNull();
        document.body.click();
        await nextTick();
        expect(menubar()).toBeNull();
    });

    it('closes when a leaf is clicked, after running its command', async () => {
        const command = vi.fn();
        const { open, menubar, item } = popup({ model: model(command) });
        await open();
        item('Quit').click();
        await nextTick();
        expect(command).toHaveBeenCalledTimes(1);
        expect(menubar()).toBeNull();
    });

    it('closes with Alt+ArrowUp back to the trigger, and with Escape and Tab', async () => {
        const { trigger, open, menubar, press } = popup();
        await open();
        await press('ArrowUp', { altKey: true });
        expect(menubar()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        await open();
        await press('Escape');
        expect(menubar()).toBeNull();
        // A ruled departure from PrimeVue, whose Escape drops focus on the body: the port returns it to the trigger.
        expect(document.activeElement).toBe(trigger);
        await open();
        await press('Tab');
        expect(menubar()).toBeNull();
    });

    // SplitButton opens it with `toggle({ currentTarget: splitButton, relatedTarget: dropdownButton })`: positioned
    // under the anchor, and focus goes back to the related target, the anchor itself being no focusable control.
    it('takes an anchor and a related target, returning focus to the related target on toggle and on Escape', async () => {
        const anchor = document.createElement('div');
        const button = document.createElement('button');
        anchor.appendChild(button);
        document.body.appendChild(anchor);
        Object.defineProperty(anchor, 'offsetWidth', { configurable: true, value: 260 });
        const wrapper = tracked(mount(TieredMenu, { props: { model: model(), popup: true }, attachTo: document.body }));
        const menu = wrapper.vm as unknown as { toggle: (event: { currentTarget: Element; relatedTarget: Element }) => void; visible: boolean };
        const container = () => document.querySelector<HTMLElement>('[data-slot=tiered-menu]');
        const flush = async () => {
            await nextTick();
            await nextTick();
        };
        expect(menu.visible).toBe(false);
        menu.toggle({ currentTarget: anchor, relatedTarget: button });
        await flush();
        expect(menu.visible).toBe(true);
        expect(container()!.style.minWidth).toBe('260px');
        menu.toggle({ currentTarget: anchor, relatedTarget: button });
        await flush();
        expect(menu.visible).toBe(false);
        expect(document.activeElement).toBe(button);
        menu.toggle({ currentTarget: anchor, relatedTarget: button });
        await flush();
        container()!
            .querySelector('[role=menubar]')!
            .dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
        await flush();
        expect(container()).toBeNull();
        expect(document.activeElement).toBe(button);
    });

    it('walks its items from the first ArrowDown', async () => {
        const { open, menubar, press } = popup();
        await open();
        await press('ArrowDown');
        expect(document.getElementById(menubar()!.getAttribute('aria-activedescendant')!)?.textContent?.trim()).toBe('File');
    });

    it('closes on a scroll of the trigger’s scrollable ancestor and on a resize, focusing the trigger', async () => {
        const scroller = document.createElement('div');
        scroller.style.overflow = 'auto';
        document.body.appendChild(scroller);
        const { trigger, open, menubar } = popup({}, scroller);
        await open();
        scroller.dispatchEvent(new Event('scroll'));
        await nextTick();
        expect(menubar()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        await open();
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await nextTick();
        });
        expect(menubar()).toBeNull();
        expect(document.activeElement).toBe(trigger);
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
});

describe('TieredMenu popup teardown and appendTo', () => {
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
});

describe('TieredMenu props, events and slots', () => {
    function inline(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
        return tracked(mount(TieredMenu, { props: { model: model(), ...props }, slots, attachTo: document.body }));
    }

    it('takes tabindex, aria-label and aria-labelledby onto the menubar', () => {
        const wrapper = inline({ tabindex: 3, ariaLabel: 'Actions', ariaLabelledby: 'heading' });
        const menubar = wrapper.get('[role=menubar]');
        expect(menubar.attributes('tabindex')).toBe('3');
        expect(menubar.attributes('aria-label')).toBe('Actions');
        expect(menubar.attributes('aria-labelledby')).toBe('heading');
    });

    it('when disabled is out of the tab order and ignores keys', async () => {
        const wrapper = inline({ disabled: true });
        const menubar = wrapper.get('[role=menubar]');
        expect(menubar.attributes('tabindex')).toBe('-1');
        expect(menubar.attributes('aria-disabled')).toBe('true');
        (menubar.element as HTMLElement).focus();
        const event = new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true, cancelable: true });
        menubar.element.dispatchEvent(event);
        await nextTick();
        expect(event.defaultPrevented).toBe(true);
        expect(document.getElementById(menubar.attributes('aria-activedescendant')!)?.textContent?.trim()).toBe('File');
    });

    it('emits focus and blur with the focus event', async () => {
        const wrapper = inline();
        const menubar = wrapper.get('[role=menubar]').element as HTMLElement;
        menubar.focus();
        menubar.blur();
        expect(wrapper.emitted('focus')![0]![0]).toBeInstanceOf(FocusEvent);
        expect(wrapper.emitted('blur')![0]![0]).toBeInstanceOf(FocusEvent);
    });

    it('renders the start and end slots around the list', () => {
        const wrapper = inline({}, { start: '<span data-testid="start">S</span>', end: '<span data-testid="end">E</span>' });
        const children = Array.from(wrapper.get('[data-slot=tiered-menu]').element.children).map((c) => c.getAttribute('role') ?? c.getAttribute('data-slot'));
        expect(children).toEqual(['tiered-menu-start', 'menubar', 'tiered-menu-end']);
        expect(wrapper.get('[data-testid=start]').text()).toBe('S');
    });
});
