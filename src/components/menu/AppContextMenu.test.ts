import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { mockMatchMedia } from '@/test/media';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';
import AppContextMenu from './AppContextMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = (command = vi.fn()): MenuModelItem[] => [{ label: 'Save', command }, { label: 'Share', items: [{ label: 'Mail', command }, { label: 'Link' }] }, { separator: true }, { label: 'Delete', command }];

type Exposed = { show: (event: Event) => void; hide: () => void; toggle: (event: Event) => void };

const flush = async () => {
    await nextTick();
    await nextTick();
};

// A card whose contextmenu handler calls `contextMenu.show($event)`, as main's MenuDoc does.
function setup(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}, attrs: Record<string, unknown> = {}) {
    const card = document.createElement('div');
    card.textContent = 'Right click to display.';
    document.body.appendChild(card);
    const wrapper = tracked(mount(AppContextMenu, { props: { model: model(), ...props }, slots: slots as never, attrs, attachTo: document.body }));
    const menu = wrapper.vm as unknown as Exposed;
    card.addEventListener('contextmenu', (event) => menu.show(event));
    const open = async (x = 120, y = 80, target: Element = card) => {
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 });
        target.dispatchEvent(event);
        await flush();
        return event;
    };
    const list = () => document.querySelector<HTMLElement>('[role=menubar]');
    const container = () => list()?.closest<HTMLElement>('[data-slot=app-context-menu]') ?? null;
    const item = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find((i) => i.textContent?.trim() === label)!;
    const active = () => {
        const id = list()?.getAttribute('aria-activedescendant');
        return id ? document.getElementById(id)?.textContent?.trim() : undefined;
    };
    const press = async (code: string, init: KeyboardEventInit = {}) => {
        list()!.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true, ...init }));
        await flush();
    };
    const submenus = () => Array.from(document.querySelectorAll('[role=menu]')).map((m) => document.getElementById(m.getAttribute('aria-labelledby')!)?.textContent?.trim());
    return { wrapper, menu, card, open, list, container, item, active, press, submenus };
}

describe('AppContextMenu (PrimeVue ContextMenu)', () => {
    it('is hidden until shown from a contextmenu event, then opens in the body at the pointer, stacked and focused', async () => {
        const { wrapper, open, list, container } = setup();
        expect(list()).toBeNull();
        const event = await open(120, 80);
        expect([event.pageX, event.pageY]).toEqual([120, 80]);
        expect(event.defaultPrevented).toBe(true);
        expect(container()!.parentElement).toBe(document.body);
        expect(container()!.style.position).toBe('absolute');
        expect(container()!.style.left).toBe(`${event.pageX + 1}px`);
        expect(container()!.style.top).toBe(`${event.pageY + 1}px`);
        expect(container()!.style.zIndex).toBe('1001');
        expect(document.activeElement).toBe(list());
        expect(wrapper.emitted('before-show')).toHaveLength(1);
        expect(wrapper.emitted('show')).toHaveLength(1);
        // Nothing is preselected on open; the first ArrowDown picks the first item.
        expect(list()!.getAttribute('aria-activedescendant')).toBeNull();
    });

    it('stops the contextmenu event, so an outer handler does not also open', async () => {
        const outer = vi.fn();
        document.body.addEventListener('contextmenu', outer);
        const { open } = setup();
        await open();
        document.body.removeEventListener('contextmenu', outer);
        expect(outer).not.toHaveBeenCalled();
    });

    it('moves to the new pointer when shown again while open', async () => {
        const { open, container } = setup();
        await open(120, 80);
        const event = await open(300, 200);
        expect(container()!.style.left).toBe(`${event.pageX + 1}px`);
        expect(container()!.style.top).toBe(`${event.pageY + 1}px`);
    });

    it('opens a submenu on hover with no click first, and runs a leaf once, closing', async () => {
        const command = vi.fn();
        const { wrapper, open, item, submenus, list } = setup({ model: model(command) });
        await open();
        item('Share').dispatchEvent(new MouseEvent('mouseenter'));
        await flush();
        expect(submenus()).toEqual(['Share']);
        item('Mail').click();
        await flush();
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'Mail' }) }));
        expect(list()).toBeNull();
        expect(wrapper.emitted('before-hide')).toHaveLength(1);
        expect(wrapper.emitted('hide')).toHaveLength(1);
    });

    describe('non-modal (B38)', () => {
        it('closes on an outside click that still reaches the clicked control', async () => {
            const { open, list } = setup();
            const other = document.createElement('button');
            const clicked = vi.fn();
            other.addEventListener('click', clicked);
            document.body.appendChild(other);
            await open();
            other.click();
            await flush();
            expect(list()).toBeNull();
            expect(clicked).toHaveBeenCalledTimes(1);
        });

        it('leaves the page live and scrollable while open', async () => {
            const { open, list } = setup();
            await open();
            expect(list()).not.toBeNull();
            expect(document.body.style.pointerEvents).not.toBe('none');
            expect(document.body.style.overflow).not.toBe('hidden');
            expect(document.body.hasAttribute('data-scroll-locked')).toBe(false);
            expect(document.querySelector('[aria-hidden=true] [role=menubar], [data-aria-hidden]')).toBeNull();
        });

        it('closes on a window resize on a mouse-only device', async () => {
            const { open, list } = setup();
            await open();
            await withoutTouch(async () => {
                window.dispatchEvent(new Event('resize'));
                await flush();
            });
            expect(list()).toBeNull();
        });
    });

    describe('keyboard', () => {
        it('walks items with the arrows, opens a submenu with ArrowRight and closes it with ArrowLeft', async () => {
            const { open, press, active, submenus } = setup();
            await open();
            await press('ArrowDown');
            expect(active()).toBe('Save');
            await press('ArrowDown');
            expect(active()).toBe('Share');
            await press('ArrowRight');
            expect(submenus()).toEqual(['Share']);
            expect(active()).toBe('Mail');
            await press('ArrowLeft');
            expect(submenus()).toEqual([]);
            expect(active()).toBe('Share');
            await press('End');
            expect(active()).toBe('Delete');
            await press('Home');
            expect(active()).toBe('Save');
        });

        it('runs a leaf with Enter and closes on Escape and on Tab', async () => {
            const command = vi.fn();
            const { open, press, list } = setup({ model: model(command) });
            await open();
            await press('ArrowDown');
            await press('Enter');
            expect(command).toHaveBeenCalledTimes(1);
            expect(list()).toBeNull();
            await open();
            await press('Escape');
            expect(list()).toBeNull();
            await open();
            await press('Tab');
            expect(list()).toBeNull();
        });
    });

    describe('props and API', () => {
        it('with global opens on a right click anywhere in the document', async () => {
            const { list } = setup({ global: true });
            const elsewhere = document.createElement('p');
            document.body.appendChild(elsewhere);
            elsewhere.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
            await flush();
            expect(list()).not.toBeNull();
        });

        it('toggle opens and closes; hide closes', async () => {
            const { menu, list } = setup();
            menu.toggle(new MouseEvent('contextmenu', { cancelable: true }));
            await flush();
            expect(list()).not.toBeNull();
            menu.toggle(new MouseEvent('contextmenu', { cancelable: true }));
            await flush();
            expect(list()).toBeNull();
            menu.show(new MouseEvent('contextmenu', { cancelable: true }));
            await flush();
            menu.hide();
            await flush();
            expect(list()).toBeNull();
        });

        it('stays in place with appendTo self, stacks from baseZIndex, or not at all without autoZIndex', async () => {
            const self = setup({ appendTo: 'self', baseZIndex: 2000 });
            await self.open();
            expect(self.container()!.parentElement).not.toBe(document.body);
            expect(self.container()!.style.zIndex).toBe('2001');
            self.wrapper.unmount();
            const plain = setup({ autoZIndex: false });
            await plain.open();
            expect(plain.container()!.style.zIndex).toBe('');
        });

        it('takes tabindex, aria-label and aria-labelledby and builds ids from an id attribute', async () => {
            const { open, list, item } = setup({ tabindex: 2, ariaLabel: 'Actions', ariaLabelledby: 'title' }, {}, { id: 'ctx' });
            await open();
            expect(list()!.getAttribute('tabindex')).toBe('2');
            expect(list()!.getAttribute('aria-label')).toBe('Actions');
            expect(list()!.getAttribute('aria-labelledby')).toBe('title');
            expect(list()!.getAttribute('id')).toBe('ctx_list');
            expect(item('Save').id).toBe('ctx_0');
        });

        it('draws the item slot with hasSubmenu, label and bundles, and hands submenuicon active', async () => {
            const seen: { label: string; hasSubmenu: boolean }[] = [];
            const icons: boolean[] = [];
            const { open, item } = setup(
                {},
                {
                    item: (p: { label: string; hasSubmenu: boolean; props: { action: Record<string, unknown> } }) => {
                        seen.push({ label: p.label, hasSubmenu: p.hasSubmenu });
                        return h('a', p.props.action, p.label);
                    }
                }
            );
            await open();
            expect(seen).toContainEqual({ label: 'Share', hasSubmenu: true });
            expect(seen).toContainEqual({ label: 'Save', hasSubmenu: false });
            item('Share').dispatchEvent(new MouseEvent('mouseenter'));
            await flush();
            expect(item('Share').getAttribute('aria-expanded')).toBe('true');
            const withIcon = setup({}, { submenuicon: (p: { active: boolean }) => (icons.push(p.active), h('i')) });
            await withIcon.open();
            expect(icons).toContain(false);
        });

        it('leaves no click, resize or contextmenu listener behind after unmount, each with its capture flag', async () => {
            const listeners = spyListeners();
            try {
                const { wrapper, open } = setup({ global: true });
                await open();
                wrapper.unmount();
                expect(listeners.added(['click'], [document]).map((l) => l.capture)).toContain(true);
                expect(listeners.added(['contextmenu'], [document]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['click', 'resize', 'contextmenu'], [document, window])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });
    });
});

describe('AppContextMenu fix round 1', () => {
    it('draws a group with a url as an anchor with its href and target, which still opens its submenu', async () => {
        const items: MenuModelItem[] = [{ label: 'Share', url: 'https://example.test/share', target: '_blank', items: [{ label: 'Mail' }] }];
        const { open, item, submenus } = setup({ model: items });
        await open();
        const share = item('Share');
        expect(share.tagName).toBe('A');
        expect(share.getAttribute('href')).toBe('https://example.test/share');
        expect(share.getAttribute('target')).toBe('_blank');
        share.click();
        await flush();
        expect(submenus()).toEqual(['Share']);
    });

    it('moves focus onto a leaf with Alt+ArrowUp without closing, as PrimeVue (whose hide there needs a popup prop)', async () => {
        const { open, press, active, list } = setup();
        await open();
        await press('ArrowUp', { altKey: true });
        expect(list()).not.toBeNull();
        await press('ArrowDown');
        await press('ArrowUp', { altKey: true });
        expect(list()).not.toBeNull();
        expect(active()).toBe('Save');
    });

    it('leaves the menu as it is on Alt+ArrowUp and Tab with nothing focused', async () => {
        const { open, press, list, submenus } = setup();
        await open();
        await press('ArrowUp', { altKey: true });
        expect(list()).not.toBeNull();
        expect(submenus()).toEqual([]);
        await press('Tab');
        expect(list()).toBeNull();
    });

    it('jumps to the item whose label starts with the typed characters', async () => {
        vi.useFakeTimers();
        try {
            const { open, press, active } = setup();
            await open();
            await press('KeyD', { key: 'd' });
            expect(active()).toBe('Delete');
            vi.advanceTimersByTime(500);
            await press('KeyS', { key: 's' });
            expect(active()).toBe('Save');
        } finally {
            vi.useRealTimers();
        }
    });

    it('emits focus and blur', async () => {
        const { wrapper, open, list } = setup();
        await open();
        expect(wrapper.emitted('focus')).toHaveLength(1);
        list()!.blur();
        await flush();
        expect(wrapper.emitted('blur')).toHaveLength(1);
    });

    it('stays open on a resize on a touch device and on a click inside it', async () => {
        const { open, list } = setup();
        await open();
        window.dispatchEvent(new Event('resize'));
        await flush();
        expect(list()).not.toBeNull();
        list()!.click();
        await flush();
        expect(list()).not.toBeNull();
    });

    it('below the breakpoint opens nothing on hover, only on a click', async () => {
        const media = mockMatchMedia(true);
        try {
            const { open, item, submenus } = setup();
            await open();
            item('Share').dispatchEvent(new MouseEvent('mouseenter'));
            await flush();
            expect(submenus()).toEqual([]);
            item('Share').click();
            await flush();
            expect(submenus()).toEqual(['Share']);
        } finally {
            media.restore();
        }
    });

    it('with global ignores a contextmenu event from any button but the right one', async () => {
        const { list } = setup({ global: true });
        document.body.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 0 }));
        await flush();
        expect(list()).toBeNull();
    });
});
