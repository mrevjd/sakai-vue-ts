import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { mockMatchMedia } from '@/test/media';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';
import AppMenubar from './AppMenubar.vue';
import type { MenuModelItem } from './model';

let media: ReturnType<typeof mockMatchMedia> | undefined;

afterEach(() => {
    unmountTracked();
    media?.restore();
    media = undefined;
    vi.useRealTimers();
    document.body.innerHTML = '';
});

function model(command = vi.fn()): MenuModelItem[] {
    return [
        {
            label: 'Customers',
            items: [
                { label: 'New', items: [{ label: 'Customer', command }, { label: 'Duplicate' }] },
                { label: 'Edit', command }
            ]
        },
        { label: 'Orders', items: [{ label: 'View' }, { label: 'Search' }] },
        { label: 'Locked', disabled: true },
        { label: 'Quit', command }
    ];
}

// Awaits a tick after mounting, as the breakpoint is read on mount and only then re-renders the menu button.
async function setup(options: { items?: MenuModelItem[]; mobile?: boolean; props?: Record<string, unknown>; slots?: Record<string, unknown>; attrs?: Record<string, unknown> } = {}) {
    media = mockMatchMedia(options.mobile ?? false);
    const wrapper = tracked(mount(AppMenubar, { props: { model: options.items ?? model(), ...options.props }, slots: options.slots as never, attrs: options.attrs, attachTo: document.body }));
    const menubar = wrapper.get('[role=menubar]');
    const press = async (code: string, key = code, init: KeyboardEventInit = {}) => {
        await menubar.trigger('keydown', { code, key, ...init });
    };
    const focus = async () => {
        (menubar.element as HTMLElement).focus();
        await nextTick();
    };
    const active = () => {
        const id = menubar.attributes('aria-activedescendant');
        return id ? document.getElementById(id)?.textContent?.trim() : undefined;
    };
    await nextTick();
    return { wrapper, menubar, press, focus, active };
}

function item(wrapper: VueWrapper, label: string) {
    const found = wrapper.findAll('[role=menuitem]').find((i) => i.text() === label);
    if (!found) throw new Error(`no menuitem ${label}`);
    return found;
}

// Every submenu stays in the DOM, shown only while its item is on the open path, as PrimeVue's `display` style does.
const openSubmenus = (wrapper: VueWrapper) =>
    wrapper
        .findAll('[role=menu]')
        .filter((s) => s.isVisible())
        .map((s) => document.getElementById(s.attributes('aria-labelledby')!)?.textContent?.trim());

describe('AppMenubar (PrimeVue Menubar)', () => {
    it('renders the root items in one menubar list, groups first-level dropdowns and nested submenus', async () => {
        const { wrapper } = await setup();
        expect(
            wrapper
                .get('[role=menubar]')
                .findAll(':scope > li > [role=menuitem]')
                .map((i) => i.text())
        ).toEqual(['Customers', 'Orders', 'Locked', 'Quit']);
        expect(openSubmenus(wrapper)).toEqual([]);
        await item(wrapper, 'Customers').trigger('click');
        expect(openSubmenus(wrapper)).toEqual(['Customers']);
        await item(wrapper, 'New').trigger('click');
        expect(openSubmenus(wrapper)).toEqual(['Customers', 'New']);
    });

    it('opens on click, then follows hover between root items, and closes on a second click', async () => {
        const { wrapper } = await setup();
        await item(wrapper, 'Orders').trigger('mouseenter');
        expect(openSubmenus(wrapper)).toEqual([]);
        await item(wrapper, 'Customers').trigger('click');
        await item(wrapper, 'Orders').trigger('mouseenter');
        expect(openSubmenus(wrapper)).toEqual(['Orders']);
        await item(wrapper, 'Orders').trigger('click');
        expect(openSubmenus(wrapper)).toEqual([]);
        await item(wrapper, 'Customers').trigger('mouseenter');
        expect(openSubmenus(wrapper)).toEqual([]);
    });

    it('runs a leaf command once, closes the path and leaves the root item focused', async () => {
        const command = vi.fn();
        const { wrapper, menubar } = await setup({ items: model(command) });
        await item(wrapper, 'Customers').trigger('click');
        await item(wrapper, 'Edit').trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'Edit' }) }));
        expect(openSubmenus(wrapper)).toEqual([]);
        expect(document.activeElement).toBe(menubar.element);
        await item(wrapper, 'Quit').trigger('click');
        expect(command).toHaveBeenCalledTimes(2);
    });

    it('closes on a click outside, on Tab and on a window resize on a mouse-only device', async () => {
        const { wrapper, press, focus } = await setup();
        await item(wrapper, 'Customers').trigger('click');
        document.body.click();
        await nextTick();
        expect(openSubmenus(wrapper)).toEqual([]);
        // The item click focused the menubar; a fresh focus puts the active descendant back on the first item.
        (wrapper.get('[role=menubar]').element as HTMLElement).blur();
        await focus();
        await press('ArrowDown');
        expect(openSubmenus(wrapper)).toEqual(['Customers']);
        await press('Tab');
        expect(openSubmenus(wrapper)).toEqual([]);
        await item(wrapper, 'Orders').trigger('click');
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await nextTick();
        });
        expect(openSubmenus(wrapper)).toEqual([]);
    });

    describe('keyboard: one roving list (B34)', () => {
        it('is one tab stop; every root item, Quit included, is tabindex -1 and reached with the arrows', async () => {
            const { wrapper, menubar, press, focus, active } = await setup();
            expect(menubar.attributes('tabindex')).toBe('0');
            expect(wrapper.findAll('[role=menuitem]').every((i) => i.attributes('tabindex') === '-1')).toBe(true);
            await focus();
            expect(active()).toBe('Customers');
            await press('ArrowRight');
            expect(active()).toBe('Orders');
            await press('ArrowRight');
            expect(active()).toBe('Quit');
            await press('ArrowRight');
            expect(active()).toBe('Quit');
            await press('ArrowLeft');
            expect(active()).toBe('Orders');
            await press('Home');
            expect(active()).toBe('Customers');
            await press('End');
            expect(active()).toBe('Quit');
        });

        it('opens a root group with ArrowDown onto its first item and with ArrowUp onto its last', async () => {
            const { wrapper, press, focus, active } = await setup();
            await focus();
            await press('ArrowDown');
            expect(openSubmenus(wrapper)).toEqual(['Customers']);
            expect(active()).toBe('New');
            await press('ArrowDown');
            expect(active()).toBe('Edit');
            await press('Escape');
            expect(openSubmenus(wrapper)).toEqual([]);
            expect(active()).toBe('Customers');
            await press('ArrowRight');
            await press('ArrowUp');
            expect(openSubmenus(wrapper)).toEqual(['Orders']);
            expect(active()).toBe('Search');
        });

        it('walks nested submenus with ArrowRight and ArrowLeft, and ArrowUp on a first item closes its submenu', async () => {
            const { wrapper, press, focus, active } = await setup();
            await focus();
            await press('ArrowDown');
            await press('ArrowRight');
            expect(openSubmenus(wrapper)).toEqual(['Customers', 'New']);
            expect(active()).toBe('Customer');
            await press('ArrowLeft');
            expect(openSubmenus(wrapper)).toEqual(['Customers']);
            expect(active()).toBe('New');
            await press('ArrowUp');
            expect(openSubmenus(wrapper)).toEqual([]);
            expect(active()).toBe('Customers');
        });

        it('runs a leaf with Enter and Space and goes back to the first root item', async () => {
            const command = vi.fn();
            const { wrapper, press, focus, active } = await setup({ items: model(command) });
            await focus();
            await press('End');
            await press('Enter');
            expect(command).toHaveBeenCalledTimes(1);
            expect(active()).toBe('Customers');
            await press('ArrowDown');
            await press('ArrowDown');
            await press('Space', ' ');
            expect(command).toHaveBeenCalledTimes(2);
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('jumps to the item whose label starts with the typed characters', async () => {
            vi.useFakeTimers();
            const { press, focus, active } = await setup();
            await focus();
            await press('KeyQ', 'q');
            expect(active()).toBe('Quit');
            vi.advanceTimersByTime(500);
            await press('KeyO', 'o');
            expect(active()).toBe('Orders');
        });
    });

    describe('below the breakpoint (B33)', () => {
        const button = (wrapper: VueWrapper) => wrapper.get('[role=button][aria-haspopup]');

        it('shows no menu button above 960px and keeps the root list showing', async () => {
            const { wrapper, menubar } = await setup();
            expect(media!.queries).toContain('(max-width: 960px)');
            expect(button(wrapper).isVisible()).toBe(false);
            expect(menubar.isVisible()).toBe(true);
        });

        it('collapses behind a menu button at 960px and narrower, which opens the list as a stack and focuses it', async () => {
            vi.useFakeTimers();
            const { wrapper, menubar } = await setup({ mobile: true });
            const toggle = button(wrapper);
            expect(toggle.isVisible()).toBe(true);
            expect(toggle.attributes('aria-expanded')).toBe('false');
            expect(toggle.attributes('aria-label')).toBe('Navigation');
            expect(toggle.attributes('tabindex')).toBe('0');
            expect(menubar.isVisible()).toBe(false);
            await toggle.trigger('click');
            expect(toggle.attributes('aria-expanded')).toBe('true');
            expect(menubar.isVisible()).toBe(true);
            expect(wrapper.get('[data-slot=app-menubar]').attributes('data-mobile-active')).toBe('true');
            vi.advanceTimersByTime(1);
            expect(document.activeElement).toBe(menubar.element);
            await toggle.trigger('click');
            expect(toggle.attributes('aria-expanded')).toBe('false');
            expect(menubar.isVisible()).toBe(false);
        });

        it('opens from the menu button with Enter and Space', async () => {
            const { wrapper } = await setup({ mobile: true });
            const toggle = button(wrapper);
            await toggle.trigger('keydown', { code: 'Enter', key: 'Enter' });
            expect(toggle.attributes('aria-expanded')).toBe('true');
            await toggle.trigger('keydown', { code: 'Space', key: ' ' });
            expect(toggle.attributes('aria-expanded')).toBe('false');
        });

        it('expands groups in place on click and ignores hover, closing the stack when a leaf runs', async () => {
            vi.useFakeTimers();
            const command = vi.fn();
            const { wrapper, menubar } = await setup({ mobile: true, items: model(command) });
            const toggle = button(wrapper);
            await toggle.trigger('click');
            vi.advanceTimersByTime(1);
            await item(wrapper, 'Customers').trigger('click');
            await item(wrapper, 'Orders').trigger('mouseenter');
            expect(openSubmenus(wrapper)).toEqual(['Customers']);
            await item(wrapper, 'Edit').trigger('click');
            expect(command).toHaveBeenCalledTimes(1);
            expect(toggle.attributes('aria-expanded')).toBe('false');
            expect(menubar.isVisible()).toBe(false);
            vi.advanceTimersByTime(1);
            expect(document.activeElement).toBe(toggle.element);
        });

        it('closes the stack on a click outside and when the breakpoint stops matching', async () => {
            vi.useFakeTimers();
            const { wrapper } = await setup({ mobile: true });
            const toggle = button(wrapper);
            const input = document.createElement('input');
            document.body.appendChild(input);
            await toggle.trigger('click');
            vi.advanceTimersByTime(1);
            input.focus();
            input.click();
            await nextTick();
            vi.advanceTimersByTime(5);
            expect(toggle.attributes('aria-expanded')).toBe('false');
            // A ruled departure: PrimeVue's hide() would pull focus off the clicked input onto the menu button.
            expect(document.activeElement).toBe(input);
            await toggle.trigger('click');
            media!.set(false);
            await nextTick();
            expect(toggle.attributes('aria-expanded')).toBe('false');
            expect(toggle.isVisible()).toBe(false);
        });

        it('hands a button slot the id, class and a toggle callback in place of the default button', async () => {
            const { wrapper, menubar } = await setup({
                mobile: true,
                attrs: { id: 'nav' },
                slots: { button: (p: { id: string; toggleCallback: (e: Event) => void }) => h('button', { 'data-testid': 'custom', 'data-id': p.id, onClick: (e: Event) => p.toggleCallback(e) }, 'Menu') }
            });
            expect(wrapper.find('[role=button][aria-haspopup]').exists()).toBe(false);
            const custom = wrapper.get('[data-testid=custom]');
            expect(custom.attributes('data-id')).toBe('nav');
            await custom.trigger('click');
            expect(menubar.isVisible()).toBe(true);
        });

        it('binds buttonProps on the default menu button', async () => {
            const { wrapper } = await setup({ mobile: true, props: { buttonProps: { 'aria-label': 'Open navigation', 'data-extra': 'x' } } });
            expect(button(wrapper).attributes('aria-label')).toBe('Open navigation');
            expect(button(wrapper).attributes('data-extra')).toBe('x');
        });
    });

    describe('props, events and slots', () => {
        it('takes aria-label and aria-labelledby and builds its ids from an id attribute', async () => {
            const { wrapper, menubar } = await setup({ props: { ariaLabel: 'Main', ariaLabelledby: 'heading' }, attrs: { id: 'main' } });
            expect(menubar.attributes('aria-label')).toBe('Main');
            expect(menubar.attributes('aria-labelledby')).toBe('heading');
            expect(menubar.attributes('id')).toBe('main_list');
            expect(item(wrapper, 'Customers').attributes('id')).toBe('main_0');
        });

        it('emits focus and blur', async () => {
            const { wrapper, menubar, focus } = await setup();
            await focus();
            (menubar.element as HTMLElement).blur();
            await nextTick();
            expect(wrapper.emitted('focus')).toHaveLength(1);
            expect(wrapper.emitted('blur')).toHaveLength(1);
        });

        it('renders start and end slots around the list', async () => {
            const { wrapper } = await setup({ slots: { start: () => h('span', { 'data-testid': 'start' }), end: () => h('span', { 'data-testid': 'end' }) } });
            const root = wrapper.get('[data-slot=app-menubar]').element;
            const children = Array.from(root.children);
            const start = children.findIndex((c) => c.querySelector('[data-testid=start]'));
            const list = children.findIndex((c) => c.getAttribute('role') === 'menubar');
            const end = children.findIndex((c) => c.querySelector('[data-testid=end]'));
            expect(start).toBeGreaterThan(-1);
            expect(start).toBeLessThan(list);
            expect(end).toBeGreaterThan(list);
        });

        it('hands the item slot root, hasSubmenu, label and fresh bundles, and submenuicon root and active', async () => {
            const seen: { label: string; root: boolean; hasSubmenu: boolean }[] = [];
            const icons: { root: boolean; active: boolean }[] = [];
            const { wrapper } = await setup({
                slots: {
                    item: (p: { label: string; root: boolean; hasSubmenu: boolean; props: { action: Record<string, unknown> } }) => {
                        seen.push({ label: p.label, root: p.root, hasSubmenu: p.hasSubmenu });
                        return h('a', p.props.action, p.label);
                    }
                }
            });
            expect(seen.find((s) => s.label === 'Customers')).toEqual({ label: 'Customers', root: true, hasSubmenu: true });
            expect(seen.find((s) => s.label === 'Quit')).toEqual({ label: 'Quit', root: true, hasSubmenu: false });
            expect(seen.find((s) => s.label === 'New')).toEqual({ label: 'New', root: false, hasSubmenu: true });
            await item(wrapper, 'Customers').trigger('click');
            expect(item(wrapper, 'Customers').attributes('aria-expanded')).toBe('true');
            const withIcons = await setup({
                slots: {
                    submenuicon: (p: { root: boolean; active: boolean }) => {
                        icons.push({ root: p.root, active: p.active });
                        return h('i');
                    }
                }
            });
            expect(icons).toContainEqual({ root: true, active: false });
            expect(icons).toContainEqual({ root: false, active: false });
            await item(withIcons.wrapper, 'Customers').trigger('click');
            expect(icons).toContainEqual({ root: true, active: true });
        });

        it('leaves no document click, window resize or media query listener behind after unmount', async () => {
            const listeners = spyListeners();
            try {
                const { wrapper } = await setup();
                await item(wrapper, 'Customers').trigger('click');
                expect(media!.listenerCount()).toBe(1);
                wrapper.unmount();
                expect(listeners.added(['click'], [document]).every((l) => l.capture)).toBe(true);
                expect(listeners.added(['resize'], [window]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['click', 'resize'], [document, window])).toEqual([]);
                expect(media!.listenerCount()).toBe(0);
            } finally {
                listeners.restore();
            }
        });
    });
});

describe('AppMenubar fix round 1', () => {
    const button = (wrapper: VueWrapper) => wrapper.get('[role=button][aria-haspopup]');

    it('hides a custom menu button slot above the breakpoint, as PrimeVue hides .p-menubar-button', async () => {
        const classes: string[] = [];
        const slot = { button: (p: { class: string }) => (classes.push(p.class), h('button', { class: p.class })) };
        await setup({ slots: slot });
        expect(classes.at(-1)!.split(' ')).toContain('hidden');
        await setup({ mobile: true, slots: slot });
        expect(classes.at(-1)!.split(' ')).not.toContain('hidden');
    });

    it('renders a group with a url as an anchor with its href and target, which still opens the group', async () => {
        const items = model();
        items[1] = { ...items[1]!, url: 'https://example.test/orders', target: '_blank' };
        const { wrapper } = await setup({ items });
        const orders = item(wrapper, 'Orders');
        expect(orders.element.tagName).toBe('A');
        expect(orders.attributes('href')).toBe('https://example.test/orders');
        expect(orders.attributes('target')).toBe('_blank');
        await orders.trigger('click');
        expect(openSubmenus(wrapper)).toEqual(['Orders']);
    });

    it('moves the active descendant with the pointer only while focused', async () => {
        const { wrapper, focus, active } = await setup();
        await item(wrapper, 'Orders').trigger('mousemove');
        expect(active()).toBeUndefined();
        await focus();
        await item(wrapper, 'Quit').trigger('mousemove');
        expect(active()).toBe('Quit');
    });

    it('on blur drops the focused item and stops hover from moving the open group', async () => {
        const { wrapper, menubar, active } = await setup();
        await item(wrapper, 'Customers').trigger('click');
        expect(active()).toBe('Customers');
        (menubar.element as HTMLElement).blur();
        await nextTick();
        expect(active()).toBeUndefined();
        await item(wrapper, 'Orders').trigger('mouseenter');
        expect(openSubmenus(wrapper)).toEqual(['Customers']);
    });

    it('sets aria-setsize and aria-posinset, counting separators before an item as PrimeVue does', async () => {
        const { wrapper } = await setup({ items: [{ label: 'A' }, { separator: true }, { label: 'B' }, { label: 'C' }] });
        const pairs = ['A', 'B', 'C'].map((label) => [item(wrapper, label).attributes('aria-setsize'), item(wrapper, label).attributes('aria-posinset')]);
        expect(pairs).toEqual([
            ['3', '1'],
            ['3', '2'],
            ['3', '3']
        ]);
    });

    it('stacks the open menu list with a z-index and clears it when the stack closes', async () => {
        const { wrapper, menubar } = await setup({ mobile: true });
        await button(wrapper).trigger('click');
        expect((menubar.element as HTMLElement).style.zIndex).not.toBe('');
        await button(wrapper).trigger('click');
        expect((menubar.element as HTMLElement).style.zIndex).toBe('');
    });

    it('hands itemicon the item and class and draws the buttonicon slot', async () => {
        const icons: string[] = [];
        const { wrapper } = await setup({
            mobile: true,
            slots: {
                itemicon: (p: { item: { label?: string }; class: string }) => (icons.push(`${p.item.label}:${typeof p.class}`), h('i')),
                buttonicon: () => h('i', { 'data-testid': 'button-icon' })
            }
        });
        expect(icons).toContain('Customers:string');
        expect(icons).toContain('Quit:string');
        expect(button(wrapper).find('[data-testid=button-icon]').exists()).toBe(true);
    });

    it('reads a custom breakpoint', async () => {
        await setup({ props: { breakpoint: '600px' } });
        expect(media!.queries).toContain('(max-width: 600px)');
    });

    it('closes the stack on a resize while a group is open, on a mouse-only device', async () => {
        const { wrapper } = await setup({ mobile: true });
        await button(wrapper).trigger('click');
        await item(wrapper, 'Customers').trigger('click');
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await nextTick();
        });
        expect(button(wrapper).attributes('aria-expanded')).toBe('false');
    });
});
