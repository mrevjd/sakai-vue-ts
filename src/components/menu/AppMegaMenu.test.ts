import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { mockMatchMedia } from '@/test/media';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';
import AppMegaMenu from './AppMegaMenu.vue';
import type { MegaMenuItem } from './model';

let media: ReturnType<typeof mockMatchMedia> | undefined;

afterEach(() => {
    unmountTracked();
    media?.restore();
    media = undefined;
    vi.useRealTimers();
    document.body.innerHTML = '';
});

function model(command = vi.fn()): MegaMenuItem[] {
    return [
        {
            label: 'Fashion',
            items: [
                [
                    { label: 'Woman', items: [{ label: 'Woman Item', command }, { label: 'Woman Other' }] },
                    { label: 'Men', items: [{ label: 'Men Item' }] }
                ],
                [{ label: 'Kids', items: [{ label: 'Kids Item' }] }]
            ]
        },
        { label: 'Electronics', items: [[{ label: 'Computer', items: [{ label: 'Computer Item' }] }]] },
        { label: 'Docs', url: 'https://example.test/docs', command }
    ];
}

async function setup(options: { items?: MegaMenuItem[]; mobile?: boolean; props?: Record<string, unknown>; slots?: Record<string, unknown>; attrs?: Record<string, unknown> } = {}) {
    media = mockMatchMedia(options.mobile ?? false);
    const wrapper = tracked(mount(AppMegaMenu, { props: { model: options.items ?? model(), ...options.props }, slots: options.slots as never, attrs: options.attrs, attachTo: document.body }));
    await nextTick();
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
    return { wrapper, menubar, press, focus, active };
}

function item(wrapper: VueWrapper, label: string) {
    const found = wrapper.findAll('[role=menuitem]').find((i) => i.text() === label);
    if (!found) throw new Error(`no menuitem ${label}`);
    return found;
}

// Every panel stays rendered and shows only for the active root, as PrimeVue's CSS does.
const openPanels = (wrapper: VueWrapper) =>
    wrapper
        .findAll('[data-slot=app-mega-menu-panel]')
        .filter((p) => p.isVisible())
        .map((p) => p.attributes('data-root'));

describe('AppMegaMenu (PrimeVue MegaMenu)', () => {
    it('renders root items in a horizontal menubar, each group panel holding its columns, submenu labels and leaves', async () => {
        const { wrapper, menubar } = await setup();
        expect(menubar.attributes('aria-orientation')).toBe('horizontal');
        expect(menubar.findAll(':scope > li > [role=menuitem]').map((i) => i.text())).toEqual(['Fashion', 'Electronics', 'Docs']);
        expect(openPanels(wrapper)).toEqual([]);
        const fashion = wrapper.findAll('[data-slot=app-mega-menu-panel]')[0]!;
        expect(fashion.findAll('[data-slot=app-mega-menu-column]')).toHaveLength(2);
        expect(fashion.findAll('[data-slot=app-mega-menu-submenu-label]').map((l) => l.text())).toEqual(['Woman', 'Men', 'Kids']);
        expect(fashion.findAll('[role=menu]').map((m) => m.attributes('tabindex'))).toEqual(['0', '0', '0']);
        expect(item(wrapper, 'Docs').element.tagName).toBe('A');
    });

    describe('opening (B35)', () => {
        it('opens nothing on hover before the first click, then follows hover between roots', async () => {
            const { wrapper } = await setup();
            for (const label of ['Fashion', 'Electronics']) await item(wrapper, label).trigger('mouseenter');
            expect(openPanels(wrapper)).toEqual([]);
            await item(wrapper, 'Fashion').trigger('click');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
            expect(item(wrapper, 'Fashion').attributes('aria-expanded')).toBe('true');
            await item(wrapper, 'Electronics').trigger('mouseenter');
            expect(openPanels(wrapper)).toEqual(['Electronics']);
        });

        it('closes on a second click of the open root, after which hover opens nothing', async () => {
            const { wrapper } = await setup();
            await item(wrapper, 'Fashion').trigger('click');
            await item(wrapper, 'Fashion').trigger('click');
            expect(openPanels(wrapper)).toEqual([]);
            await item(wrapper, 'Electronics').trigger('mouseenter');
            expect(openPanels(wrapper)).toEqual([]);
        });

        it('runs a leaf command once and closes the panel', async () => {
            const command = vi.fn();
            const { wrapper } = await setup({ items: model(command) });
            await item(wrapper, 'Fashion').trigger('click');
            await item(wrapper, 'Woman Item').trigger('click');
            expect(command).toHaveBeenCalledTimes(1);
            expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'Woman Item' }) }));
            expect(openPanels(wrapper)).toEqual([]);
        });

        it('closes on a click outside and on a window resize on a mouse-only device', async () => {
            const { wrapper } = await setup();
            await item(wrapper, 'Fashion').trigger('click');
            document.body.click();
            await nextTick();
            expect(openPanels(wrapper)).toEqual([]);
            await item(wrapper, 'Fashion').trigger('click');
            await withoutTouch(async () => {
                window.dispatchEvent(new Event('resize'));
                await nextTick();
            });
            expect(openPanels(wrapper)).toEqual([]);
        });
    });

    describe('keyboard, horizontal', () => {
        it('moves between roots with ArrowRight and ArrowLeft, Home and End', async () => {
            const { press, focus, active } = await setup();
            await focus();
            expect(active()).toBe('Fashion');
            await press('ArrowRight');
            expect(active()).toBe('Electronics');
            await press('End');
            expect(active()).toBe('Docs');
            await press('ArrowLeft');
            expect(active()).toBe('Electronics');
            await press('Home');
            expect(active()).toBe('Fashion');
        });

        it('opens a root with ArrowDown, enters its panel with a second ArrowDown and walks every leaf in order', async () => {
            const { wrapper, press, focus, active } = await setup();
            await focus();
            await press('ArrowDown');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
            expect(active()).toBe('Fashion');
            await press('ArrowDown');
            expect(active()).toBe('Woman Item');
            await press('ArrowDown');
            expect(active()).toBe('Woman Other');
            await press('ArrowDown');
            expect(active()).toBe('Men Item');
            await press('ArrowDown');
            expect(active()).toBe('Kids Item');
            await press('ArrowUp');
            expect(active()).toBe('Men Item');
        });

        it('jumps between columns with ArrowRight and ArrowLeft inside the panel', async () => {
            const { press, focus, active } = await setup();
            await focus();
            await press('ArrowDown');
            await press('ArrowDown');
            await press('ArrowRight');
            expect(active()).toBe('Kids Item');
            await press('ArrowLeft');
            expect(active()).toBe('Woman Item');
        });

        it('closes the panel back onto its root with Escape, and with Alt+ArrowUp from the first leaf', async () => {
            const { wrapper, press, focus, active } = await setup();
            await focus();
            await press('ArrowDown');
            await press('ArrowDown');
            await press('Escape');
            expect(openPanels(wrapper)).toEqual([]);
            expect(active()).toBe('Fashion');
            await press('ArrowDown');
            await press('ArrowDown');
            await press('ArrowUp', 'ArrowUp', { altKey: true });
            expect(openPanels(wrapper)).toEqual([]);
            expect(active()).toBe('Fashion');
        });

        it('runs a leaf with Enter and Space and closes the panel on Tab', async () => {
            const command = vi.fn();
            const { wrapper, press, focus } = await setup({ items: model(command) });
            await focus();
            await press('ArrowDown');
            await press('ArrowDown');
            await press('Enter');
            expect(command).toHaveBeenCalledTimes(1);
            expect(openPanels(wrapper)).toEqual([]);
            await press('ArrowDown');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
            await press('Tab');
            expect(openPanels(wrapper)).toEqual([]);
        });
    });

    describe('keyboard, vertical', () => {
        it('moves between roots with ArrowDown, opens with ArrowRight, enters with a second and leaves column 0 with ArrowLeft', async () => {
            const { wrapper, menubar, press, focus, active } = await setup({ props: { orientation: 'vertical' } });
            expect(menubar.attributes('aria-orientation')).toBe('vertical');
            await focus();
            await press('ArrowDown');
            expect(active()).toBe('Electronics');
            await press('ArrowUp');
            await press('ArrowRight');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
            expect(active()).toBe('Fashion');
            await press('ArrowRight');
            expect(active()).toBe('Woman Item');
            await press('ArrowLeft');
            expect(openPanels(wrapper)).toEqual([]);
            expect(active()).toBe('Fashion');
        });
    });

    describe('below the breakpoint (B33)', () => {
        const button = (wrapper: VueWrapper) => wrapper.get('[role=button][aria-haspopup]');

        it('collapses behind a menu button that opens the list and focuses it, and ignores hover while open', async () => {
            vi.useFakeTimers();
            const { wrapper, menubar } = await setup({ mobile: true });
            const toggle = button(wrapper);
            expect(toggle.isVisible()).toBe(true);
            expect(toggle.attributes('aria-label')).toBe('Navigation');
            expect(menubar.isVisible()).toBe(false);
            await toggle.trigger('click');
            vi.advanceTimersByTime(1);
            expect(toggle.attributes('aria-expanded')).toBe('true');
            expect(menubar.isVisible()).toBe(true);
            expect(document.activeElement).toBe(menubar.element);
            await item(wrapper, 'Fashion').trigger('click');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
            await item(wrapper, 'Electronics').trigger('mouseenter');
            expect(openPanels(wrapper)).toEqual(['Fashion']);
        });

        it('shows no menu button above the breakpoint, and closes the stack when the breakpoint stops matching', async () => {
            const { wrapper } = await setup({ mobile: true });
            const toggle = button(wrapper);
            await toggle.trigger('click');
            media!.set(false);
            await nextTick();
            expect(toggle.attributes('aria-expanded')).toBe('false');
            expect(toggle.isVisible()).toBe(false);
        });

        it('closes the stack and returns focus to the menu button when a leaf runs', async () => {
            vi.useFakeTimers();
            const { wrapper, menubar } = await setup({ mobile: true });
            const toggle = button(wrapper);
            await toggle.trigger('click');
            vi.advanceTimersByTime(1);
            await item(wrapper, 'Fashion').trigger('click');
            await item(wrapper, 'Men Item').trigger('click');
            expect(menubar.isVisible()).toBe(false);
            vi.advanceTimersByTime(1);
            expect(document.activeElement).toBe(toggle.element);
        });
    });

    describe('props, events and slots', () => {
        it('builds ids from an id attribute and takes aria-label, aria-labelledby, tabindex and scrollHeight', async () => {
            const { wrapper, menubar } = await setup({ attrs: { id: 'mega' }, props: { ariaLabel: 'Shop', ariaLabelledby: 'heading', tabindex: 3, scrollHeight: '10rem' } });
            expect(menubar.attributes('id')).toBe('mega_list');
            expect(item(wrapper, 'Fashion').attributes('id')).toBe('mega_0');
            expect(item(wrapper, 'Kids Item').attributes('id')).toBe('mega_0_1_0_0');
            expect(menubar.attributes('aria-label')).toBe('Shop');
            expect(menubar.attributes('aria-labelledby')).toBe('heading');
            expect(menubar.attributes('tabindex')).toBe('3');
            expect((menubar.element as HTMLElement).style.maxHeight).toBe('10rem');
        });

        it('when disabled is out of the tab order and ignores keys', async () => {
            const { wrapper, menubar, press, focus } = await setup({ props: { disabled: true } });
            expect(menubar.attributes('tabindex')).toBe('-1');
            expect(menubar.attributes('aria-disabled')).toBe('true');
            await focus();
            await press('ArrowDown');
            expect(openPanels(wrapper)).toEqual([]);
        });

        it('emits focus and blur and renders start and end slots', async () => {
            const { wrapper, menubar, focus } = await setup({ slots: { start: () => h('span', { 'data-testid': 'start' }), end: () => h('span', { 'data-testid': 'end' }) } });
            await focus();
            (menubar.element as HTMLElement).blur();
            await nextTick();
            expect(wrapper.emitted('focus')).toHaveLength(1);
            expect(wrapper.emitted('blur')).toHaveLength(1);
            expect(wrapper.find('[data-testid=start]').exists()).toBe(true);
            expect(wrapper.find('[data-testid=end]').exists()).toBe(true);
        });

        it('hands the item slot hasSubmenu, label and bundles', async () => {
            const seen: { label: string; hasSubmenu: boolean; keys: string }[] = [];
            const { wrapper } = await setup({
                slots: {
                    item: (p: { label: string; hasSubmenu: boolean; props: Record<string, Record<string, unknown>> }) => {
                        seen.push({ label: p.label, hasSubmenu: p.hasSubmenu, keys: Object.keys(p.props).join(',') });
                        return h('a', p.props.action, p.label);
                    }
                }
            });
            expect(seen.find((s) => s.label === 'Fashion')).toEqual({ label: 'Fashion', hasSubmenu: true, keys: 'action,icon,label,submenuicon' });
            expect(seen.find((s) => s.label === 'Kids Item')).toMatchObject({ hasSubmenu: false });
            await item(wrapper, 'Fashion').trigger('click');
            expect(item(wrapper, 'Fashion').attributes('aria-expanded')).toBe('true');
        });

        it('hands submenuicon whether its root is the open one', async () => {
            const { wrapper } = await setup({ slots: { submenuicon: (p: { active: boolean }) => h('i', { 'data-testid': 'submenu-icon', 'data-active': String(p.active) }) } });
            expect(wrapper.findAll('[data-testid=submenu-icon]').map((i) => i.attributes('data-active'))).toEqual(['false', 'false']);
            await item(wrapper, 'Fashion').trigger('click');
            expect(wrapper.findAll('[data-testid=submenu-icon]').map((i) => i.attributes('data-active'))).toEqual(['true', 'false']);
        });

        it('leaves no document click, window resize or media query listener behind after unmount', async () => {
            const listeners = spyListeners();
            try {
                const { wrapper } = await setup();
                await item(wrapper, 'Fashion').trigger('click');
                wrapper.unmount();
                expect(listeners.added(['click'], [document]).every((l) => l.capture)).toBe(true);
                expect(listeners.added(['click'], [document]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['click', 'resize'], [document, window])).toEqual([]);
                expect(media!.listenerCount()).toBe(0);
            } finally {
                listeners.restore();
            }
        });
    });
});

describe('AppMegaMenu fix round 1', () => {
    const button = (wrapper: VueWrapper) => wrapper.get('[role=button][aria-haspopup]');

    it('keeps focus where an outside click put it when that click closes the stack (a ruled departure)', async () => {
        vi.useFakeTimers();
        const { wrapper } = await setup({ mobile: true });
        const input = document.createElement('input');
        document.body.appendChild(input);
        await button(wrapper).trigger('click');
        vi.advanceTimersByTime(1);
        input.focus();
        input.click();
        await nextTick();
        vi.advanceTimersByTime(5);
        expect(button(wrapper).attributes('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(input);
    });

    it('still returns focus to the menu button when a leaf closes the stack', async () => {
        vi.useFakeTimers();
        const { wrapper } = await setup({ mobile: true });
        await button(wrapper).trigger('click');
        vi.advanceTimersByTime(1);
        await item(wrapper, 'Fashion').trigger('click');
        await item(wrapper, 'Kids Item').trigger('click');
        vi.advanceTimersByTime(1);
        expect(document.activeElement).toBe(button(wrapper).element);
    });

    it('hides a custom menu button slot above the breakpoint, as PrimeVue hides .p-megamenu-button', async () => {
        const classes: string[] = [];
        const slot = { button: (p: { class: string }) => (classes.push(p.class), h('button', { class: p.class })) };
        await setup({ slots: slot });
        expect(classes.at(-1)!.split(' ')).toContain('hidden');
        await setup({ mobile: true, slots: slot });
        expect(classes.at(-1)!.split(' ')).not.toContain('hidden');
    });

    it('renders a root group with a url as an anchor with its href and target', async () => {
        const items = model();
        items[0] = { ...items[0]!, url: 'https://example.test/fashion', target: '_blank' };
        const { wrapper } = await setup({ items });
        const fashion = item(wrapper, 'Fashion');
        expect(fashion.element.tagName).toBe('A');
        expect(fashion.attributes('href')).toBe('https://example.test/fashion');
        expect(fashion.attributes('target')).toBe('_blank');
        await fashion.trigger('click');
        expect(openPanels(wrapper)).toEqual(['Fashion']);
    });

    it('opens from the menu button with Enter and Space', async () => {
        const { wrapper } = await setup({ mobile: true });
        await button(wrapper).trigger('keydown', { code: 'Enter', key: 'Enter' });
        expect(button(wrapper).attributes('aria-expanded')).toBe('true');
        await button(wrapper).trigger('keydown', { code: 'Space', key: ' ' });
        expect(button(wrapper).attributes('aria-expanded')).toBe('false');
    });

    it('closes the stack on a resize while a root is open, on a mouse-only device', async () => {
        const { wrapper } = await setup({ mobile: true });
        await button(wrapper).trigger('click');
        await item(wrapper, 'Fashion').trigger('click');
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await nextTick();
        });
        expect(button(wrapper).attributes('aria-expanded')).toBe('false');
    });

    it('reads a custom breakpoint and defaults scrollHeight to 20rem', async () => {
        const { menubar } = await setup({ props: { breakpoint: '600px' } });
        expect(media!.queries).toContain('(max-width: 600px)');
        expect((menubar.element as HTMLElement).style.maxHeight).toBe('20rem');
    });

    it('jumps by typed characters among roots and inside a panel', async () => {
        vi.useFakeTimers();
        const { press, focus, active } = await setup();
        await focus();
        await press('KeyE', 'e');
        expect(active()).toBe('Electronics');
        vi.advanceTimersByTime(500);
        await press('Home');
        await press('ArrowDown');
        await press('ArrowDown');
        await press('KeyK', 'k');
        expect(active()).toBe('Kids Item');
    });

    it('goes to the first and last leaf of an open panel with Home and End', async () => {
        const { press, focus, active } = await setup();
        await focus();
        await press('ArrowDown');
        await press('ArrowDown');
        await press('End');
        expect(active()).toBe('Kids Item');
        await press('Home');
        expect(active()).toBe('Woman Item');
    });

    it('jumps to the next column with ArrowRight in a vertical panel', async () => {
        const { press, focus, active } = await setup({ props: { orientation: 'vertical' } });
        await focus();
        await press('ArrowRight');
        await press('ArrowRight');
        expect(active()).toBe('Woman Item');
        await press('ArrowRight');
        expect(active()).toBe('Kids Item');
    });

    it('skips disabled roots and leaves with the arrows', async () => {
        const items: MegaMenuItem[] = [
            { label: 'Fashion', items: [[{ label: 'Woman', items: [{ label: 'Woman Item' }, { label: 'Locked', disabled: true }, { label: 'Woman Other' }] }]] },
            { label: 'Closed', disabled: true, items: [[{ label: 'X', items: [{ label: 'Y' }] }]] },
            { label: 'Docs' }
        ];
        const { press, focus, active } = await setup({ items });
        await focus();
        await press('ArrowRight');
        expect(active()).toBe('Docs');
        await press('Home');
        await press('ArrowDown');
        await press('ArrowDown');
        await press('ArrowDown');
        expect(active()).toBe('Woman Other');
    });

    it('hands itemicon the item and class, and draws the button and buttonicon slots', async () => {
        const icons: string[] = [];
        const { wrapper } = await setup({
            mobile: true,
            slots: {
                itemicon: (p: { item: { label?: string }; class: string }) => (icons.push(`${p.item.label}:${typeof p.class}`), h('i')),
                buttonicon: () => h('i', { 'data-testid': 'button-icon' })
            }
        });
        expect(icons).toContain('Fashion:string');
        expect(icons).toContain('Kids Item:string');
        expect(button(wrapper).find('[data-testid=button-icon]').exists()).toBe(true);
        const custom = await setup({ mobile: true, slots: { button: () => h('button', { 'data-testid': 'custom-button' }) } });
        expect(custom.wrapper.find('[data-testid=custom-button]').exists()).toBe(true);
        expect(custom.wrapper.find('[role=button][aria-haspopup]').exists()).toBe(false);
    });
});
