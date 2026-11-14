import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import type { MenuModelItem } from '@/components/menu';
import { tracked, unmountTracked } from '@/test/tracked';
import SplitButton from './SplitButton.vue';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const flush = async () => {
    await nextTick();
    await nextTick();
};

const model = (command = vi.fn()): MenuModelItem[] => [{ label: 'Update', command }, { label: 'More', items: [{ label: 'Archive', command }] }, { separator: true }, { label: 'Home' }];

function setup(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}, attrs: Record<string, unknown> = {}) {
    const wrapper = tracked(mount(SplitButton, { props: { label: 'Save', model: model(), ...props }, slots: slots as never, attrs, attachTo: document.body }));
    const root = () => wrapper.get('[data-slot=split-button]');
    const main = () => wrapper.get('[data-slot=split-button-main]');
    const dropdown = () => wrapper.get('[data-slot=split-button-dropdown]');
    const menubar = () => document.querySelector<HTMLElement>('[role=menubar]');
    const container = () => menubar()?.closest<HTMLElement>('[data-slot=tiered-menu]') ?? null;
    const item = (label: string) => Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]')).find((i) => i.textContent?.trim() === label)!;
    return { wrapper, root, main, dropdown, menubar, container, item };
}

describe('SplitButton', () => {
    it('emits click from the main button and runs a model command from the menu', async () => {
        const command = vi.fn();
        const { wrapper, main, dropdown, item } = setup({ model: model(command) });
        await main().trigger('click');
        expect(wrapper.emitted('click')).toHaveLength(1);
        await dropdown().trigger('click');
        await flush();
        expect(Array.from(document.querySelectorAll('[role=menubar] > li > [role=menuitem]')).map((i) => i.textContent?.trim())).toEqual(['Update', 'More', 'Home']);
        item('Update').click();
        await flush();
        expect(command).toHaveBeenCalledTimes(1);
    });

    it('maps severity to the button variant', () => {
        const { root } = setup({ severity: 'danger', model: [] });
        expect(root().attributes('data-variant')).toBe('destructive');
    });

    describe('menu placement (B40)', () => {
        it('opens left-aligned under the whole split button, at least as wide as it, stacked in the body', async () => {
            const { root, dropdown, container } = setup();
            const element = root().element as HTMLElement;
            Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 180 });
            Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 32 });
            element.getBoundingClientRect = () => ({ top: 100, left: 40, width: 180, height: 32, right: 220, bottom: 132, x: 40, y: 100, toJSON: () => ({}) });
            await dropdown().trigger('click');
            await flush();
            expect(container()!.parentElement).toBe(document.body);
            expect(container()!.style.insetInlineStart).toBe('40px');
            expect(container()!.style.top).toBe('132px');
            expect(container()!.style.minWidth).toBe('180px');
            expect(container()!.style.zIndex).not.toBe('');
        });
    });

    describe('keyboard and state (B41)', () => {
        it('opens the menu with ArrowDown and with ArrowUp on the dropdown button, focusing it', async () => {
            for (const code of ['ArrowDown', 'ArrowUp']) {
                const { dropdown, menubar, wrapper } = setup();
                (dropdown().element as HTMLElement).focus();
                const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
                dropdown().element.dispatchEvent(event);
                await flush();
                expect(event.defaultPrevented).toBe(true);
                expect(menubar()).not.toBeNull();
                expect(document.activeElement).toBe(menubar());
                wrapper.unmount();
            }
        });

        it('announces the menu on the dropdown button and gives it focus back when toggled shut', async () => {
            const { dropdown, menubar } = setup({}, {}, { id: 'save' });
            expect(dropdown().attributes('aria-haspopup')).toBe('true');
            expect(dropdown().attributes('aria-expanded')).toBe('false');
            expect(dropdown().attributes('aria-controls')).toBeUndefined();
            await dropdown().trigger('click');
            await flush();
            expect(dropdown().attributes('aria-expanded')).toBe('true');
            expect(dropdown().attributes('aria-controls')).toBe('save_overlay');
            expect(menubar()!.closest('[data-slot=tiered-menu]')!.id).toBe('save_overlay');
            await dropdown().trigger('click');
            await flush();
            expect(menubar()).toBeNull();
            expect(dropdown().attributes('aria-expanded')).toBe('false');
            expect(document.activeElement).toBe(dropdown().element);
        });

        it('drops aria-expanded when the menu closes on Escape or on an outside click', async () => {
            const { dropdown, menubar } = setup();
            await dropdown().trigger('click');
            await flush();
            menubar()!.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            expect(menubar()).toBeNull();
            expect(dropdown().attributes('aria-expanded')).toBe('false');
            await dropdown().trigger('click');
            await flush();
            expect(dropdown().attributes('aria-expanded')).toBe('true');
            document.body.click();
            await flush();
            expect(menubar()).toBeNull();
            expect(dropdown().attributes('aria-expanded')).toBe('false');
        });

        it('closes an open menu when the main button is clicked, still emitting click', async () => {
            const { wrapper, main, dropdown, menubar } = setup();
            await dropdown().trigger('click');
            await flush();
            await main().trigger('click');
            await flush();
            expect(menubar()).toBeNull();
            expect(wrapper.emitted('click')).toHaveLength(1);
        });
    });

    describe('props and slots (B42)', () => {
        it('opens nested items as submenus', async () => {
            const command = vi.fn();
            const { dropdown, item } = setup({ model: model(command) });
            await dropdown().trigger('click');
            await flush();
            item('More').click();
            await flush();
            expect(item('More').getAttribute('aria-expanded')).toBe('true');
            item('Archive').click();
            await flush();
            expect(command).toHaveBeenCalledTimes(1);
        });

        it('draws text and outlined buttons, passes size to both and disables both', () => {
            const text = setup({ text: true, severity: 'success' });
            expect(text.main().attributes('data-variant')).toBe('ghost');
            expect(text.dropdown().attributes('data-variant')).toBe('ghost');
            const outlined = setup({ outlined: true });
            expect(outlined.main().attributes('data-variant')).toBe('outline');
            expect(outlined.dropdown().attributes('data-variant')).toBe('outline');
            const small = setup({ size: 'small', disabled: true });
            expect(small.main().attributes('data-size')).toBe('sm');
            expect(small.dropdown().attributes('data-size')).toBe('icon-sm');
            expect(small.main().attributes('disabled')).toBeDefined();
            expect(small.dropdown().attributes('disabled')).toBeDefined();
        });

        it('marks the root raised, rounded and fluid, and spreads a fluid main button', () => {
            const { root, main } = setup({ raised: true, rounded: true, fluid: true });
            expect(root().attributes('data-raised')).toBe('true');
            expect(root().attributes('data-rounded')).toBe('true');
            expect(root().attributes('data-fluid')).toBe('true');
            expect(main().attributes('data-fluid')).toBe('true');
        });

        it('binds buttonProps and menuButtonProps on the two buttons and the main button is named by its label', () => {
            const { main, dropdown } = setup({ buttonProps: { 'data-extra': 'main' }, menuButtonProps: { 'aria-label': 'Save options', 'data-extra': 'menu' } });
            expect(main().attributes('aria-label')).toBe('Save');
            expect(main().attributes('data-extra')).toBe('main');
            expect(dropdown().attributes('data-extra')).toBe('menu');
            expect(dropdown().attributes('aria-label')).toBe('Save options');
        });

        it('draws menuButtonIcon or dropdownIcon on the dropdown button, and the icon prop on the main one', () => {
            const Glyph = defineComponent({ setup: () => () => h('i', { 'data-testid': 'glyph' }) });
            const MainGlyph = defineComponent({ setup: () => () => h('i', { 'data-testid': 'main-glyph' }) });
            const withIcons = setup({ icon: MainGlyph, menuButtonIcon: Glyph });
            expect(withIcons.main().find('[data-testid=main-glyph]').exists()).toBe(true);
            expect(withIcons.dropdown().find('[data-testid=glyph]').exists()).toBe(true);
            const viaDropdownIcon = setup({ dropdownIcon: Glyph });
            expect(viaDropdownIcon.dropdown().find('[data-testid=glyph]').exists()).toBe(true);
        });

        it('replaces the main button content with the default slot, and takes icon and dropdownicon slots', () => {
            const content = setup({}, { default: () => h('b', { 'data-testid': 'content' }, 'Custom') });
            expect(content.main().find('[data-testid=content]').exists()).toBe(true);
            expect(content.main().text()).toBe('Custom');
            const icons = setup({}, { icon: (p: { class: string }) => h('i', { 'data-testid': 'icon', class: p.class }), dropdownicon: (p: { class: string }) => h('i', { 'data-testid': 'dropdown-icon', class: p.class }) });
            expect(icons.main().find('[data-testid=icon]').exists()).toBe(true);
            expect(icons.main().text()).toContain('Save');
            expect(icons.dropdown().find('[data-testid=dropdown-icon]').exists()).toBe(true);
        });

        it('forwards the item and menuitemicon slots to its menu', async () => {
            const { dropdown } = setup({}, { item: (p: { label: string }) => h('span', { 'data-testid': 'menu-item' }, p.label), menuitemicon: () => h('i', { 'data-testid': 'menu-item-icon' }) });
            await dropdown().trigger('click');
            await flush();
            expect(Array.from(document.querySelectorAll('[data-testid=menu-item]')).map((i) => i.textContent)).toEqual(['Update', 'More', 'Home']);
            const plain = setup({}, { menuitemicon: () => h('i', { 'data-testid': 'menu-item-icon' }) });
            await plain.dropdown().trigger('click');
            await flush();
            expect(document.querySelectorAll('[data-testid=menu-item-icon]').length).toBeGreaterThan(0);
        });

        it('passes appendTo, baseZIndex and autoZIndex to its menu', async () => {
            const { dropdown, container } = setup({ appendTo: 'self', baseZIndex: 3000 });
            await dropdown().trigger('click');
            await flush();
            expect(container()!.parentElement).not.toBe(document.body);
            expect(container()!.style.zIndex).toBe('3001');
        });
    });
});
