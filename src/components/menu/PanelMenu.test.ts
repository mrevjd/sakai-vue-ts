import { mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tracked, unmountTracked } from '@/test/tracked';
import PanelMenu from './PanelMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const model = [
    { label: 'Customers', items: [{ label: 'New', items: [{ label: 'Customer' }] }, { label: 'Edit' }] },
    { label: 'Orders', items: [{ label: 'View' }] }
];

// Panel contents stay mounted and are hidden with v-show, as PrimeVue's are, so "shown" means visible here.
function shownItems(wrapper: VueWrapper): string[] {
    return wrapper
        .findAll('[data-slot=panel-menu-item]')
        .filter((i) => i.isVisible())
        .map((i) => i.text());
}

function header(wrapper: VueWrapper, label: string): DOMWrapper<HTMLElement> {
    const found = wrapper.findAll<HTMLElement>('[data-slot=panel-menu-header]').find((h) => h.text() === label);
    if (!found) throw new Error(`no header ${label}`);
    return found;
}

describe('PanelMenu', () => {
    it('renders root headers collapsed and expands on click, nested levels included', async () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
        expect(wrapper.findAll('[data-slot=panel-menu-header]').map((h) => h.text())).toEqual(['Customers', 'Orders']);
        expect(shownItems(wrapper)).toEqual([]);
        await wrapper.findAll('[data-slot=panel-menu-header]')[0]!.trigger('click');
        expect(shownItems(wrapper)).toEqual(['New', 'Edit']);
        await wrapper.findAll('[data-slot=panel-menu-item]')[0]!.trigger('click');
        expect(shownItems(wrapper)).toEqual(['New', 'Customer', 'Edit']);
    });

    it('hides the panel of a root item whose visible function returns false', () => {
        const items: MenuModelItem[] = [
            { label: 'Shown', items: [{ label: 'A' }] },
            { label: 'Gone', visible: () => false, items: [{ label: 'B' }] },
            { label: 'Leaf gone', visible: () => false }
        ];
        const wrapper = tracked(mount(PanelMenu, { props: { model: items } }));
        expect(wrapper.findAll('[data-slot=panel-menu-panel]')).toHaveLength(1);
        expect(wrapper.findAll('[data-slot=panel-menu-header]').map((h) => h.text())).toEqual(['Shown']);
    });

    it('binds headerClass on a leaf header and on a slotted header', () => {
        const items: MenuModelItem[] = [
            { label: 'Home', headerClass: 'leaf-extra' },
            { label: 'Files', headerClass: 'group-extra', items: [{ label: 'Doc' }] }
        ];
        const plain = tracked(mount(PanelMenu, { props: { model: items } }));
        expect(header(plain, 'Home').classes()).toContain('leaf-extra');
        const slotted = tracked(mount(PanelMenu, { props: { model: items }, slots: { item: '<template #item="{ label }"><span>{{ label }}</span></template>' } }));
        expect(header(slotted, 'Home').classes()).toContain('leaf-extra');
        expect(header(slotted, 'Files').classes()).toContain('group-extra');
    });

    it('collapses again on a second click', async () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
        const orders = wrapper.findAll('[data-slot=panel-menu-header]')[1]!;
        await orders.trigger('click');
        expect(shownItems(wrapper)).toHaveLength(1);
        await orders.trigger('click');
        expect(shownItems(wrapper)).toHaveLength(0);
    });

    it('renders a url leaf as one anchor that runs its command once', async () => {
        const command = vi.fn();
        const leaf = { label: 'Docs', url: 'https://x', command };
        const wrapper = tracked(mount(PanelMenu, { props: { model: [leaf] } }));
        expect(wrapper.find('button a').exists()).toBe(false);
        await wrapper.get('a[href]').trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith(expect.objectContaining({ item: leaf }));
    });

    describe('accordion (B32)', () => {
        it('opening one root panel closes the one that was open', async () => {
            const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
            await header(wrapper, 'Customers').trigger('click');
            await header(wrapper, 'Orders').trigger('click');
            expect(header(wrapper, 'Customers').attributes('aria-expanded')).toBe('false');
            expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('true');
            expect(shownItems(wrapper)).toEqual(['View']);
        });

        it('keeps several root panels open with multiple', async () => {
            const wrapper = tracked(mount(PanelMenu, { props: { model, multiple: true }, attachTo: document.body }));
            await header(wrapper, 'Customers').trigger('click');
            await header(wrapper, 'Orders').trigger('click');
            expect(shownItems(wrapper)).toEqual(['New', 'Edit', 'View']);
        });

        it('keeps one group open per nested level and remembers it while its panel is closed', async () => {
            const nested: MenuModelItem[] = [
                {
                    label: 'Customers',
                    items: [
                        { label: 'New', items: [{ label: 'Customer' }] },
                        { label: 'Archive', items: [{ label: 'Old' }] }
                    ]
                },
                { label: 'Orders', items: [{ label: 'View' }] }
            ];
            const wrapper = tracked(mount(PanelMenu, { props: { model: nested }, attachTo: document.body }));
            const item = (label: string) => wrapper.findAll('[data-slot=panel-menu-item]').find((i) => i.text() === label)!;
            await header(wrapper, 'Customers').trigger('click');
            await item('New').trigger('click');
            await item('Archive').trigger('click');
            expect(shownItems(wrapper)).toEqual(['New', 'Archive', 'Old']);
            await header(wrapper, 'Orders').trigger('click');
            await header(wrapper, 'Customers').trigger('click');
            expect(shownItems(wrapper)).toEqual(['New', 'Archive', 'Old']);
        });
    });

    describe('keyboard (B31)', () => {
        const keyed: MenuModelItem[] = [
            { label: 'Customers', items: [{ label: 'New', items: [{ label: 'Customer' }, { label: 'Duplicate' }] }, { label: 'Edit', disabled: true }, { label: 'Export' }] },
            { label: 'Locked', disabled: true, items: [{ label: 'Hidden' }] },
            { label: 'Orders', items: [{ label: 'View' }, { label: 'Search' }] },
            { label: 'Profile', items: [{ label: 'Settings' }] }
        ];

        function setup(items: MenuModelItem[] = keyed) {
            const wrapper = tracked(mount(PanelMenu, { props: { model: items }, attachTo: document.body }));
            const focusedLabel = () => (document.activeElement as HTMLElement | null)?.textContent?.trim();
            // The tree's active descendant is a treeitem, named by its own label rather than its subtree's text.
            const activeItem = () => {
                const tree = document.activeElement;
                const id = tree?.getAttribute('aria-activedescendant');
                return id ? document.getElementById(id)?.getAttribute('aria-label') : undefined;
            };
            const press = async (code: string, key = code) => {
                document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }));
                await wrapper.vm.$nextTick();
            };
            return { wrapper, focusedLabel, activeItem, press };
        }

        it('moves between headers with ArrowDown, ArrowUp, Home and End, skipping disabled ones and wrapping', async () => {
            const { wrapper, focusedLabel, press } = setup();
            header(wrapper, 'Customers').element.focus();
            await press('ArrowDown');
            expect(focusedLabel()).toBe('Orders');
            await press('End');
            expect(focusedLabel()).toBe('Profile');
            await press('ArrowDown');
            expect(focusedLabel()).toBe('Customers');
            await press('ArrowUp');
            expect(focusedLabel()).toBe('Profile');
            await press('Home');
            expect(focusedLabel()).toBe('Customers');
        });

        it('toggles a header with Enter and Space', async () => {
            const { wrapper, press } = setup();
            header(wrapper, 'Orders').element.focus();
            await press('Enter');
            expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('true');
            await press('Space', ' ');
            expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('false');
        });

        it('enters an expanded panel with ArrowDown and walks its tree through aria-activedescendant', async () => {
            const { wrapper, activeItem, press } = setup();
            await header(wrapper, 'Customers').trigger('click');
            await press('ArrowDown');
            const tree = wrapper.get('[role=tree]');
            expect(document.activeElement).toBe(tree.element);
            expect(tree.attributes('tabindex')).toBe('-1');
            expect(activeItem()).toBe('New');
            await press('ArrowDown');
            expect(activeItem()).toBe('Export');
            await press('ArrowUp');
            expect(activeItem()).toBe('New');
            await press('ArrowRight');
            expect(shownItems(wrapper)).toEqual(['New', 'Customer', 'Duplicate', 'Edit', 'Export']);
            expect(activeItem()).toBe('New');
            await press('ArrowRight');
            expect(activeItem()).toBe('Customer');
            await press('End');
            expect(activeItem()).toBe('Export');
            await press('Home');
            expect(activeItem()).toBe('New');
            await press('ArrowDown');
            await press('ArrowLeft');
            expect(activeItem()).toBe('New');
            await press('ArrowLeft');
            expect(shownItems(wrapper)).toEqual(['New', 'Edit', 'Export']);
        });

        it('leaves the tree for the next header past its last item and for its own header before its first', async () => {
            const { wrapper, focusedLabel, activeItem, press } = setup();
            await header(wrapper, 'Customers').trigger('click');
            await press('ArrowDown');
            await press('End');
            await press('ArrowDown');
            expect(focusedLabel()).toBe('Orders');
            await press('ArrowUp');
            expect(document.activeElement?.getAttribute('role')).toBe('tree');
            expect(activeItem()).toBe('Export');
            await press('Home');
            await press('ArrowUp');
            expect(focusedLabel()).toBe('Customers');
        });

        it('runs a leaf with Enter and finds items by typed characters', async () => {
            const command = vi.fn();
            const items: MenuModelItem[] = [{ label: 'Orders', items: [{ label: 'View' }, { label: 'Search', command }, { label: 'Sort' }] }];
            const { wrapper, activeItem, press } = setup(items);
            await header(wrapper, 'Orders').trigger('click');
            await press('ArrowDown');
            await press('KeyS', 's');
            expect(activeItem()).toBe('Search');
            await press('Enter');
            expect(command).toHaveBeenCalledTimes(1);
            await press('KeyO', 'o');
            expect(activeItem()).toBe('Sort');
        });

        it('drops the active descendant on blur', async () => {
            const { wrapper, press } = setup();
            await header(wrapper, 'Customers').trigger('click');
            await press('ArrowDown');
            const tree = wrapper.get('[role=tree]');
            (tree.element as HTMLElement).blur();
            await wrapper.vm.$nextTick();
            expect(tree.attributes('aria-activedescendant')).toBeUndefined();
        });
    });
});

// PrimeVue renders every unslotted header as `div role=button` holding `<a :href="url" tabindex="-1">` (no target),
// and every tree item as `<a :href="url" :target tabindex="-1">`.
describe('PanelMenu url links (fix round 2)', () => {
    const urlModel = (command = vi.fn()): MenuModelItem[] => [
        {
            label: 'Files',
            url: 'https://example.test/files',
            target: '_blank',
            command,
            items: [
                { label: 'Docs', url: 'https://example.test/docs', target: '_blank', items: [{ label: 'Doc' }] },
                { label: 'Notes', url: 'https://example.test/notes', target: '_self' }
            ]
        },
        { label: 'Home', url: 'https://example.test/home', target: '_blank' },
        { label: 'Off', url: 'https://example.test/off', disabled: true, items: [{ label: 'X' }] }
    ];

    it('draws a header with a url as a role=button tab stop holding the url link, with no target, out of the tab order', () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model: urlModel() } }));
        for (const [label, url] of [
            ['Files', 'https://example.test/files'],
            ['Home', 'https://example.test/home']
        ]) {
            const h = header(wrapper, label!);
            expect(h.attributes('role')).toBe('button');
            expect(h.attributes('tabindex')).toBe('0');
            const link = h.get('a');
            expect(link.attributes('href')).toBe(url);
            expect(link.attributes('tabindex')).toBe('-1');
            expect(link.attributes('target')).toBeUndefined();
        }
        expect(header(wrapper, 'Off').attributes('tabindex')).toBe('-1');
        expect(header(wrapper, 'Off').attributes('aria-disabled')).toBe('true');
    });

    // The listener on the inner link counts its clicks and cancels them, so jsdom does not try to navigate.
    const countClicks = (element: Element) => {
        const clicks = vi.fn((event: Event) => event.preventDefault());
        element.addEventListener('click', clicks);
        return clicks;
    };

    it('toggles a url group header once on click, on Enter and on Space, each key clicking the inner link once', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(PanelMenu, { props: { model: urlModel(command) }, attachTo: document.body }));
        const files = header(wrapper, 'Files');
        const linkClicks = countClicks(files.get('a').element);
        await files.get('a').trigger('click');
        expect(files.attributes('aria-expanded')).toBe('true');
        expect(command).toHaveBeenCalledTimes(1);
        expect(linkClicks).toHaveBeenCalledTimes(1);
        (files.element as HTMLElement).focus();
        await files.trigger('keydown', { code: 'Enter', key: 'Enter' });
        expect(linkClicks).toHaveBeenCalledTimes(2);
        expect(files.attributes('aria-expanded')).toBe('false');
        await files.trigger('keydown', { code: 'Space', key: ' ' });
        expect(linkClicks).toHaveBeenCalledTimes(3);
        expect(files.attributes('aria-expanded')).toBe('true');
        expect(command).toHaveBeenCalledTimes(3);
    });

    it('leaves a disabled url header shut on a click of its link, running no command', async () => {
        const command = vi.fn();
        const model = urlModel(command);
        model[2] = { ...model[2]!, command };
        const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
        const off = header(wrapper, 'Off');
        const event = new MouseEvent('click', { bubbles: true, cancelable: true });
        off.get('a').element.dispatchEvent(event);
        await wrapper.vm.$nextTick();
        expect(event.defaultPrevented).toBe(true);
        expect(command).not.toHaveBeenCalled();
        expect(off.attributes('aria-expanded')).toBe('false');
    });

    it('opens a url tree group with Enter, clicking its link once', async () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model: urlModel() }, attachTo: document.body }));
        const files = header(wrapper, 'Files');
        files.get('a').element.addEventListener('click', (event) => event.preventDefault());
        await files.get('a').trigger('click');
        const docs = wrapper.findAll<HTMLElement>('[data-slot=panel-menu-item]').find((i) => i.text() === 'Docs')!;
        const docsClicks = countClicks(docs.element);
        const tree = wrapper.get('[role=tree]');
        (tree.element as HTMLElement).focus();
        await wrapper.vm.$nextTick();
        expect(document.getElementById(tree.attributes('aria-activedescendant')!)?.getAttribute('aria-label')).toBe('Docs');
        await tree.trigger('keydown', { code: 'Enter', key: 'Enter' });
        expect(docsClicks).toHaveBeenCalledTimes(1);
        expect(shownItems(wrapper)).toContain('Doc');
    });

    it('draws tree groups and leaves with a url as links with their href and target, tabindex -1', async () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model: urlModel() }, attachTo: document.body }));
        header(wrapper, 'Files')
            .get('a')
            .element.addEventListener('click', (event) => event.preventDefault());
        await header(wrapper, 'Files').trigger('click');
        const link = (label: string) => wrapper.findAll<HTMLElement>('[data-slot=panel-menu-item]').find((i) => i.text() === label)!;
        for (const [label, url, target] of [
            ['Docs', 'https://example.test/docs', '_blank'],
            ['Notes', 'https://example.test/notes', '_self']
        ]) {
            const element = link(label!);
            expect(element.element.tagName).toBe('A');
            expect(element.attributes('href')).toBe(url);
            expect(element.attributes('target')).toBe(target);
            expect(element.attributes('tabindex')).toBe('-1');
        }
        await link('Docs').trigger('click');
        expect(shownItems(wrapper)).toContain('Doc');
    });

    it('keeps a slotted header as it was: the role=button header with the slot inside and no link of its own', () => {
        const wrapper = tracked(mount(PanelMenu, { props: { model: urlModel() }, slots: { item: '<template #item="{ label }"><span>{{ label }}</span></template>' } }));
        const files = header(wrapper, 'Files');
        expect(files.attributes('role')).toBe('button');
        expect(files.find('a').exists()).toBe(false);
    });
});
