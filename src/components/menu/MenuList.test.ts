import { mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { pressSpaceOnFocusedButton } from '@/test/keys';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import MenuList from './MenuList.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

describe('MenuList', () => {
    it('renders groups, items and separators inline and runs commands', async () => {
        const command = vi.fn();
        const model: MenuModelItem[] = [{ label: 'Customers', items: [{ label: 'New', command }, { label: 'Edit' }] }, { separator: true }, { label: 'Quit' }];
        const wrapper = tracked(mount(MenuList, { props: { model } }));
        expect(wrapper.findAll('[data-slot=menu-group-label]').map((g) => g.text())).toEqual(['Customers']);
        expect(wrapper.findAll('[role=menuitem]').map((i) => i.text())).toEqual(['New', 'Edit', 'Quit']);
        expect(wrapper.findAll('[role=separator]')).toHaveLength(1);
        await wrapper.findAll('[role=menuitem]')[0]!.trigger('click');
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: model[0]!.items![0] }));
    });

    // PrimeVue's popup Menu is opened by `menu.toggle(event)` on a ref; the trigger is the consumer's own button.
    async function openPopup(wrapper: VueWrapper) {
        const trigger = document.createElement('button');
        document.body.appendChild(trigger);
        trigger.addEventListener('click', (event) => (wrapper.vm as unknown as { toggle: (event: Event) => void }).toggle(event));
        trigger.click();
        await nextTick();
        await nextTick();
    }

    it('in popup mode renders nothing until toggled, then the items', async () => {
        const wrapper = tracked(mount(MenuList, { props: { model: [{ label: 'Save' }, { label: 'Update' }], popup: true }, attachTo: document.body }));
        expect(document.body.querySelector('[role=menuitem]')).toBeNull();
        await openPopup(wrapper);
        expect(Array.from(document.body.querySelectorAll('[role=menuitem]')).map((i) => i.textContent?.trim())).toEqual(['Save', 'Update']);
        wrapper.unmount();
    });

    it('skips items with visible false and disables disabled ones', () => {
        const wrapper = tracked(mount(MenuList, { props: { model: [{ label: 'Shown' }, { label: 'Hidden', visible: false }, { label: 'Off', disabled: true }] } }));
        expect(wrapper.findAll('[role=menuitem]').map((i) => i.text())).toEqual(['Shown', 'Off']);
        expect(wrapper.findAll('[role=menuitem]')[1]!.attributes('aria-disabled')).toBe('true');
    });

    it('applies an item class to the rendered menuitem alongside its own classes', () => {
        const wrapper = tracked(mount(MenuList, { props: { model: [{ label: 'Delete', class: 'text-destructive' }, { label: 'Keep' }] } }));
        const [remove, keep] = wrapper.findAll('[role=menuitem]');
        expect(remove!.classes()).toContain('text-destructive');
        expect(remove!.classes()).toContain('cursor-pointer');
        expect(keep!.classes()).not.toContain('text-destructive');
    });

    it('renders an inline routed item as the single menuitem element and runs its command once', async () => {
        const command = vi.fn();
        const item: MenuModelItem = { label: 'Router', to: '/x', command };
        const wrapper = tracked(mount(MenuList, { props: { model: [item] }, global: { stubs: { RouterLink: RouterLinkStub } } }));
        const menuitem = wrapper.get('[role=menuitem]');
        expect(menuitem.element.tagName).toBe('A');
        expect(wrapper.find('[role=menuitem] a, [role=menuitem] button, button a, a button').exists()).toBe(false);
        await menuitem.trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item }));
    });

    it('in popup mode a routed item is the menuitem itself and a click runs its command once', async () => {
        const command = vi.fn();
        const item: MenuModelItem = { label: 'Router', to: '/x', command };
        const wrapper = tracked(mount(MenuList, { props: { model: [item], popup: true }, global: { stubs: { RouterLink: RouterLinkStub } }, attachTo: document.body }));
        await openPopup(wrapper);
        const menuitem = document.body.querySelector<HTMLElement>('[role=menuitem]');
        expect(menuitem?.tagName).toBe('A');
        expect(document.body.querySelector('[role=menuitem] a, [role=menuitem] button')).toBeNull();
        menuitem!.click();
        await nextTick();
        expect(command).toHaveBeenCalledTimes(1);
        wrapper.unmount();
    });

    describe('inline keyboard (B31)', () => {
        function setup(command = vi.fn()) {
            const model: MenuModelItem[] = [
                {
                    label: 'Customers',
                    items: [
                        { label: 'New', command },
                        { label: 'Edit', disabled: true }
                    ]
                },
                { separator: true },
                { label: 'Quit', command },
                { label: 'Logout' }
            ];
            const wrapper = tracked(mount(MenuList, { props: { model }, attachTo: document.body }));
            const list = wrapper.get('[data-slot=menu-list]');
            const active = () => {
                const id = list.attributes('aria-activedescendant');
                return id ? wrapper.get(`[id="${id}"]`).text() : undefined;
            };
            const press = (code: string, key = code) => list.trigger('keydown', { code, key });
            return { wrapper, list, active, press, command };
        }

        it('is one tab stop whose active descendant starts on the first item when focused', async () => {
            const { wrapper, list, active } = setup();
            expect(list.attributes('tabindex')).toBe('0');
            expect(wrapper.findAll('[role=menuitem]').every((i) => i.attributes('tabindex') === '-1')).toBe(true);
            expect(list.attributes('aria-activedescendant')).toBeUndefined();
            (list.element as HTMLElement).focus();
            await nextTick();
            expect(active()).toBe('New');
            expect(wrapper.get('[data-focused=true]').text()).toBe('New');
            wrapper.unmount();
        });

        it('moves with ArrowDown, ArrowUp, Home and End without wrapping, skipping disabled items', async () => {
            const { wrapper, list, active, press } = setup();
            (list.element as HTMLElement).focus();
            await press('ArrowDown');
            expect(active()).toBe('Quit');
            await press('ArrowUp');
            expect(active()).toBe('New');
            await press('ArrowUp');
            expect(active()).toBe('New');
            await press('End');
            expect(active()).toBe('Logout');
            await press('ArrowDown');
            expect(active()).toBe('Logout');
            await press('Home');
            expect(active()).toBe('New');
            wrapper.unmount();
        });

        it('runs the focused item with Enter and Space', async () => {
            const { wrapper, list, press, command } = setup();
            (list.element as HTMLElement).focus();
            await press('Enter');
            expect(command).toHaveBeenCalledTimes(1);
            await press('ArrowDown');
            await press('Space', ' ');
            expect(command).toHaveBeenCalledTimes(2);
            expect(command).toHaveBeenLastCalledWith(expect.objectContaining({ item: expect.objectContaining({ label: 'Quit' }) }));
            wrapper.unmount();
        });

        it('follows the pointer while focused and drops the focused item on blur', async () => {
            const { wrapper, list, active } = setup();
            (list.element as HTMLElement).focus();
            await wrapper
                .findAll('[role=menuitem]')
                .find((i) => i.text() === 'Logout')!
                .trigger('mousemove');
            expect(active()).toBe('Logout');
            (list.element as HTMLElement).blur();
            await nextTick();
            expect(list.attributes('aria-activedescendant')).toBeUndefined();
            expect(wrapper.find('[data-focused=true]').exists()).toBe(false);
            wrapper.unmount();
        });

        it('marks a clicked item as focused until a click outside the menu', async () => {
            const { wrapper } = setup();
            await wrapper
                .findAll('[role=menuitem]')
                .find((i) => i.text() === 'Quit')!
                .trigger('click');
            expect(wrapper.get('[data-focused=true]').text()).toBe('Quit');
            document.body.click();
            await nextTick();
            expect(wrapper.find('[data-focused=true]').exists()).toBe(false);
            wrapper.unmount();
        });

        it('runs a clicked item once on Space while its button keeps focus', async () => {
            const { wrapper, command } = setup();
            const quit = wrapper.findAll('[role=menuitem]').find((i) => i.text() === 'Quit')!;
            await quit.trigger('click');
            command.mockClear();
            await pressSpaceOnFocusedButton(quit.element as HTMLElement);
            expect(command).toHaveBeenCalledTimes(1);
        });

        it('leaves no document click listener behind after unmount, removing the capture listener as a capture one', () => {
            const listeners = spyListeners();
            try {
                const { wrapper } = setup();
                wrapper.unmount();
                expect(listeners.added(['click'], [document]).map((l) => l.capture)).toEqual([true]);
                expect(listeners.leaked(['click', 'resize', 'scroll'], [document, window])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });
    });
});

describe('MenuList item slot bundles', () => {
    it('hands the same item a fresh bundle on every render', async () => {
        const seen: Record<string, object>[] = [];
        const items: MenuModelItem[] = [{ label: 'Save' }, { label: 'Quit' }];
        const wrapper = tracked(
            mount(MenuList, {
                props: { model: items },
                attachTo: document.body,
                slots: {
                    item: (slotProps: { item: MenuModelItem; props: Record<string, object> }) => {
                        if (slotProps.item.label === items[0]!.label) seen.push(slotProps.props);
                        return h('span');
                    }
                }
            })
        );
        // Focusing the list moves the focused item, which re-renders every item.
        (wrapper.get('[role=menu]').element as HTMLElement).focus();
        await nextTick();
        expect(seen.length).toBeGreaterThan(1);
        for (const key of ['action', 'icon', 'label']) expect(seen[0]![key]).not.toBe(seen[seen.length - 1]![key]);
    });
});
