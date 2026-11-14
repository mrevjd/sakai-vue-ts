import { mount, type VueWrapper } from '@vue/test-utils';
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
        { label: 'Shipments', items: [{ label: 'Tracker' }] },
        { separator: true },
        { label: 'Locked', disabled: true },
        { label: 'Quit', command }
    ];
}

function setup(items: MenuModelItem[] = model()) {
    return tracked(mount(TieredMenu, { props: { model: items }, attachTo: document.body }));
}

function item(wrapper: VueWrapper, label: string) {
    const found = wrapper.findAll('[role=menuitem]').find((i) => i.text() === label);
    if (!found) throw new Error(`no menuitem ${label}`);
    return found;
}

// The submenus PrimeVue renders: only the levels on the active path (`level === 0 ? true : visible`).
function openSubmenus(wrapper: VueWrapper): string[] {
    return wrapper.findAll('[data-slot=tiered-menu-submenu]').map((s) => s.attributes('aria-labelledby') ?? '');
}

function labelOf(wrapper: VueWrapper, id: string | undefined): string | undefined {
    return id ? wrapper.find(`[id="${id}"]`).text() : undefined;
}

describe('TieredMenu', () => {
    it('renders every level with submenu markers and separators once each group is walked', async () => {
        const wrapper = setup([{ label: 'Customers', items: [{ label: 'New', items: [{ label: 'Customer' }] }, { label: 'Edit' }] }, { separator: true }, { label: 'Quit' }]);
        await item(wrapper, 'Customers').trigger('click');
        await item(wrapper, 'New').trigger('mouseenter');
        expect(wrapper.findAll('[role=menuitem]').map((i) => i.text())).toEqual(['Customers', 'New', 'Customer', 'Edit', 'Quit']);
        expect(wrapper.findAll('[data-slot=tiered-menu-submenu]')).toHaveLength(2);
        expect(wrapper.findAll('[aria-haspopup=menu]')).toHaveLength(2);
        expect(wrapper.findAll('[role=separator]')).toHaveLength(1);
    });

    it('runs a parent command once per click and opens its submenu', async () => {
        const command = vi.fn();
        const parent = { label: 'Customers', command, items: [{ label: 'New' }] };
        const wrapper = setup([parent]);
        const button = wrapper.get('[role=menuitem][aria-haspopup]');
        await button.trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), item: parent });
        expect(button.attributes('aria-expanded')).toBe('true');
    });

    describe('opening (B28, B29)', () => {
        it('opens nothing on bare hover or on focus before the first click', async () => {
            const wrapper = setup();
            for (const label of ['Customers', 'Orders', 'Shipments']) await item(wrapper, label).trigger('mouseenter');
            await wrapper.get('[role=menubar]').trigger('focus');
            expect(openSubmenus(wrapper)).toEqual([]);
            expect(wrapper.findAll('[aria-expanded=true]')).toHaveLength(0);
        });

        it('after a click, hover moves the open submenu between groups', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            expect(item(wrapper, 'Customers').attributes('aria-expanded')).toBe('true');
            await item(wrapper, 'Orders').trigger('mouseenter');
            expect(item(wrapper, 'Orders').attributes('aria-expanded')).toBe('true');
            expect(item(wrapper, 'Customers').attributes('aria-expanded')).toBe('false');
            expect(openSubmenus(wrapper)).toEqual([item(wrapper, 'Orders').attributes('id')]);
        });

        it('shows only the level walked to, not every nested level under a hovered group', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            expect(openSubmenus(wrapper)).toEqual([item(wrapper, 'Customers').attributes('id')]);
            await item(wrapper, 'New').trigger('mouseenter');
            expect(openSubmenus(wrapper)).toEqual([item(wrapper, 'Customers').attributes('id'), item(wrapper, 'New').attributes('id')]);
            await item(wrapper, 'Edit').trigger('mouseenter');
            expect(openSubmenus(wrapper)).toEqual([item(wrapper, 'Customers').attributes('id')]);
        });

        it('closes a group on a second click and stops hover from opening others', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            await item(wrapper, 'Customers').trigger('click');
            expect(openSubmenus(wrapper)).toEqual([]);
            await item(wrapper, 'Orders').trigger('mouseenter');
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('does not open on hover below the 960px breakpoint, as PrimeVue does on narrow screens', async () => {
            const original = window.matchMedia;
            window.matchMedia = ((query: string) => ({ ...original(query), matches: query === '(max-width: 960px)' })) as typeof window.matchMedia;
            try {
                const wrapper = setup();
                await item(wrapper, 'Customers').trigger('click');
                await item(wrapper, 'Orders').trigger('mouseenter');
                expect(item(wrapper, 'Customers').attributes('aria-expanded')).toBe('true');
                expect(item(wrapper, 'Orders').attributes('aria-expanded')).toBe('false');
            } finally {
                window.matchMedia = original;
            }
        });
    });

    describe('closing (B30)', () => {
        it('closes the whole path when a leaf is clicked, after running its command', async () => {
            const command = vi.fn();
            const wrapper = setup(model(command));
            await item(wrapper, 'Customers').trigger('click');
            await item(wrapper, 'New').trigger('mouseenter');
            await item(wrapper, 'Customer').trigger('click');
            expect(command).toHaveBeenCalledTimes(1);
            expect(openSubmenus(wrapper)).toEqual([]);
            await item(wrapper, 'Orders').trigger('mouseenter');
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('closes on a click outside the menu', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            document.body.click();
            await wrapper.vm.$nextTick();
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('keeps one path open when another root group is clicked', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            await item(wrapper, 'Orders').trigger('click');
            expect(openSubmenus(wrapper)).toEqual([item(wrapper, 'Orders').attributes('id')]);
        });

        it('closes on a window resize on a mouse-only device, but not on a touch device', async () => {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            window.dispatchEvent(new Event('resize'));
            await wrapper.vm.$nextTick();
            expect(openSubmenus(wrapper)).toHaveLength(1);
            await withoutTouch(async () => {
                window.dispatchEvent(new Event('resize'));
                await wrapper.vm.$nextTick();
            });
            expect(openSubmenus(wrapper)).toEqual([]);
        });
    });

    describe('keyboard (B31)', () => {
        async function focused() {
            const wrapper = setup();
            const menubar = wrapper.get('[role=menubar]');
            (menubar.element as HTMLElement).focus();
            await wrapper.vm.$nextTick();
            return { wrapper, menubar, press: (code: string, key = code, init: KeyboardEventInit = {}) => menubar.trigger('keydown', { code, key, ...init }) };
        }

        it('is one tab stop whose active descendant starts on the first item', async () => {
            const { wrapper, menubar } = await focused();
            expect(menubar.attributes('role')).toBe('menubar');
            expect(menubar.attributes('tabindex')).toBe('0');
            expect(wrapper.findAll('[role=menuitem]').every((i) => i.attributes('tabindex') === '-1')).toBe(true);
            expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('Customers');
            expect(item(wrapper, 'Customers').attributes('data-focused')).toBe('true');
        });

        it('moves with ArrowDown, ArrowUp, Home and End, skipping separators and disabled items', async () => {
            const { wrapper, menubar, press } = await focused();
            const active = () => labelOf(wrapper, menubar.attributes('aria-activedescendant'));
            await press('ArrowDown');
            expect(active()).toBe('Orders');
            await press('End');
            expect(active()).toBe('Quit');
            await press('ArrowUp');
            expect(active()).toBe('Shipments');
            await press('ArrowDown');
            await press('ArrowDown');
            expect(active()).toBe('Quit');
            await press('Home');
            expect(active()).toBe('Customers');
            await press('ArrowUp');
            expect(active()).toBe('Customers');
        });

        it('opens a submenu with ArrowRight onto its first item and closes it with ArrowLeft back to the parent', async () => {
            const { wrapper, menubar, press } = await focused();
            const active = () => labelOf(wrapper, menubar.attributes('aria-activedescendant'));
            await press('ArrowRight');
            expect(active()).toBe('New');
            await press('ArrowRight');
            expect(active()).toBe('Customer');
            expect(openSubmenus(wrapper)).toHaveLength(2);
            await press('ArrowLeft');
            expect(active()).toBe('New');
            expect(openSubmenus(wrapper)).toHaveLength(1);
            await press('ArrowLeft');
            expect(active()).toBe('Customers');
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('opens a group with Enter and Space, and runs a leaf with Enter, closing the path', async () => {
            const command = vi.fn();
            const wrapper = setup(model(command));
            const menubar = wrapper.get('[role=menubar]');
            (menubar.element as HTMLElement).focus();
            await menubar.trigger('keydown', { code: 'Enter', key: 'Enter' });
            expect(item(wrapper, 'Customers').attributes('aria-expanded')).toBe('true');
            await menubar.trigger('keydown', { code: 'ArrowRight', key: 'ArrowRight' });
            await menubar.trigger('keydown', { code: 'ArrowDown', key: 'ArrowDown' });
            expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('Edit');
            await menubar.trigger('keydown', { code: 'Space', key: ' ' });
            expect(command).toHaveBeenCalledTimes(1);
            expect(openSubmenus(wrapper)).toEqual([]);
            expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('Customers');
        });

        it('closes a submenu with Escape and returns to its root item', async () => {
            const { wrapper, menubar, press } = await focused();
            await press('ArrowDown');
            await press('ArrowRight');
            expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('View');
            await press('Escape');
            expect(openSubmenus(wrapper)).toEqual([]);
            expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('Orders');
        });

        it('closes the path on Tab', async () => {
            const { wrapper, press } = await focused();
            await press('ArrowRight');
            await press('Tab');
            expect(openSubmenus(wrapper)).toEqual([]);
        });

        it('jumps to the next item whose label starts with the typed characters', async () => {
            vi.useFakeTimers();
            try {
                const { wrapper, menubar, press } = await focused();
                const active = () => labelOf(wrapper, menubar.attributes('aria-activedescendant'));
                await press('KeyS', 's');
                expect(active()).toBe('Shipments');
                vi.advanceTimersByTime(500);
                await press('KeyQ', 'q');
                expect(active()).toBe('Quit');
                vi.advanceTimersByTime(500);
                await press('KeyO', 'o');
                expect(active()).toBe('Orders');
            } finally {
                vi.useRealTimers();
            }
        });

        it('drops the focused item on blur', async () => {
            const { wrapper, menubar } = await focused();
            (menubar.element as HTMLElement).blur();
            await wrapper.vm.$nextTick();
            expect(menubar.attributes('aria-activedescendant')).toBeUndefined();
            expect(wrapper.find('[data-focused=true]').exists()).toBe(false);
        });
    });
});

describe('TieredMenu focus, listeners and nested lists (fix round 1)', () => {
    it('focuses the menubar on its first item when a resize closes the path, as hide(event, true) does', async () => {
        const wrapper = setup();
        await item(wrapper, 'Orders').trigger('click');
        const menubar = wrapper.get('[role=menubar]');
        (menubar.element as HTMLElement).blur();
        await nextTick();
        expect(openSubmenus(wrapper)).toHaveLength(1);
        await withoutTouch(async () => {
            window.dispatchEvent(new Event('resize'));
            await nextTick();
        });
        expect(openSubmenus(wrapper)).toEqual([]);
        expect(document.activeElement).toBe(menubar.element);
        expect(labelOf(wrapper, menubar.attributes('aria-activedescendant'))).toBe('Customers');
    });

    it('leaves no document click, window resize or media query listener behind after unmount, each removed with its capture flag', async () => {
        const query = { matches: false, media: '', addEventListener: vi.fn(), removeEventListener: vi.fn() };
        const original = window.matchMedia;
        window.matchMedia = (() => query) as unknown as typeof window.matchMedia;
        const listeners = spyListeners();
        try {
            const wrapper = setup();
            await item(wrapper, 'Customers').trigger('click');
            wrapper.unmount();
            expect(listeners.added(['click'], [document]).map((l) => l.capture)).toEqual([true]);
            expect(listeners.added(['resize'], [window]).length).toBeGreaterThan(0);
            expect(listeners.leaked(['click', 'resize', 'scroll'], [document, window])).toEqual([]);
            expect(query.addEventListener).toHaveBeenCalledTimes(1);
            const [type, listener, options] = query.addEventListener.mock.calls[0]!;
            expect(query.removeEventListener).toHaveBeenCalledWith(type, listener, ...(options === undefined ? [] : [options]));
            expect(type).toBe('change');
        } finally {
            window.matchMedia = original;
            listeners.restore();
        }
    });

    it('renders tabindex 0 on a nested list, as PrimeVue TieredMenuSub defaults it', async () => {
        const wrapper = setup();
        await item(wrapper, 'Customers').trigger('click');
        expect(wrapper.get('[data-slot=tiered-menu-submenu]').attributes('tabindex')).toBe('0');
    });
});

describe('TieredMenu fix round 1', () => {
    it('draws a group with a url as an anchor with its href and target, which still opens its submenu', async () => {
        const wrapper = setup([{ label: 'Docs', url: 'https://example.test/docs', target: '_blank', items: [{ label: 'Guide' }] }]);
        const docs = item(wrapper, 'Docs');
        expect(docs.element.tagName).toBe('A');
        expect(docs.attributes('href')).toBe('https://example.test/docs');
        expect(docs.attributes('target')).toBe('_blank');
        await docs.trigger('click');
        expect(openSubmenus(wrapper)).toHaveLength(1);
    });
});
