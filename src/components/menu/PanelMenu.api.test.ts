import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { pressSpaceOnFocusedButton } from '@/test/keys';
import { tracked, unmountTracked } from '@/test/tracked';
import PanelMenu from './PanelMenu.vue';
import type { MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

const keyed = (): MenuModelItem[] => [
    {
        key: 'customers',
        label: 'Customers',
        items: [
            { key: 'new', label: 'New', items: [{ key: 'customer', label: 'Customer' }] },
            { key: 'edit', label: 'Edit' }
        ]
    },
    { key: 'orders', label: 'Orders', items: [{ key: 'view', label: 'View' }] },
    { key: 'locked', label: 'Locked', disabled: true, items: [{ label: 'Hidden' }] }
];

function setup(props: Record<string, unknown> = {}) {
    return tracked(mount(PanelMenu, { props: { model: keyed(), ...props }, attachTo: document.body }));
}

const header = (wrapper: VueWrapper, label: string) => wrapper.findAll<HTMLElement>('[data-slot=panel-menu-header]').find((h) => h.text() === label)!;
const treeItem = (wrapper: VueWrapper, label: string) => wrapper.findAll<HTMLElement>('[data-slot=panel-menu-item]').find((i) => i.text() === label)!;
const shown = (wrapper: VueWrapper) =>
    wrapper
        .findAll('[data-slot=panel-menu-item]')
        .filter((i) => i.isVisible())
        .map((i) => i.text());

describe('PanelMenu expandedKeys', () => {
    it('asks for a header key through update:expandedKeys and opens only when the keys say so', async () => {
        const wrapper = setup({ expandedKeys: {} });
        await header(wrapper, 'Customers').trigger('click');
        expect(wrapper.emitted('update:expandedKeys')).toEqual([[{ customers: true }]]);
        expect(shown(wrapper)).toEqual([]);
        await wrapper.setProps({ expandedKeys: { customers: true } });
        expect(shown(wrapper)).toEqual(['New', 'Edit']);
        await header(wrapper, 'Customers').trigger('click');
        expect(wrapper.emitted('update:expandedKeys')![1]).toEqual([{}]);
    });

    it('asks for a nested key through update:expandedKeys and opens nested groups from the keys', async () => {
        const wrapper = setup({ expandedKeys: { customers: true } });
        await treeItem(wrapper, 'New').trigger('click');
        expect(wrapper.emitted('update:expandedKeys')).toEqual([[{ customers: true, new: true }]]);
        expect(shown(wrapper)).toEqual(['New', 'Edit']);
        await wrapper.setProps({ expandedKeys: { customers: true, new: true } });
        expect(shown(wrapper)).toEqual(['New', 'Customer', 'Edit']);
    });

    // A ruled departure (PanelMenu.vue changeExpandedKeys): PrimeVue would store keys['undefined'] for an item with no key.
    it('never writes an undefined key for a keyless header or tree item', async () => {
        const model: MenuModelItem[] = [{ label: 'Files', items: [{ label: 'Docs', items: [{ label: 'Doc' }] }] }];
        const wrapper = tracked(mount(PanelMenu, { props: { model, expandedKeys: {} }, attachTo: document.body }));
        await header(wrapper, 'Files').trigger('click');
        const emitted = () => wrapper.emitted<[Record<string, boolean>]>('update:expandedKeys')!.map(([keys]) => keys);
        expect(emitted()).toEqual([{}]);
        // With a keyed header open, a click on its keyless tree item writes no key either.
        await wrapper.setProps({ model: [{ key: 'files', label: 'Files', items: [{ label: 'Docs', items: [{ label: 'Doc' }] }] }], expandedKeys: { files: true } });
        await treeItem(wrapper, 'Docs').trigger('click');
        expect(emitted()[1]).toEqual({ files: true });
        for (const keys of emitted()) expect(Object.keys(keys)).not.toContain('undefined');
    });
});

describe('PanelMenu item comparison', () => {
    // PrimeVue compares items with @primeuix/utils equals (deep), so a model rebuilt with equal content keeps state.
    it('keeps the open panel when the model is rebuilt with equal content', async () => {
        const wrapper = setup();
        await header(wrapper, 'Orders').trigger('click');
        await wrapper.setProps({ model: keyed() });
        expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('true');
        expect(shown(wrapper)).toEqual(['View']);
        await header(wrapper, 'Orders').trigger('click');
        expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('false');
    });

    it('keeps several open panels across a rebuilt model with multiple', async () => {
        const wrapper = setup({ multiple: true });
        await header(wrapper, 'Customers').trigger('click');
        await header(wrapper, 'Orders').trigger('click');
        await wrapper.setProps({ model: keyed() });
        expect(shown(wrapper)).toEqual(['New', 'Edit', 'View']);
        await header(wrapper, 'Customers').trigger('click');
        expect(shown(wrapper)).toEqual(['View']);
    });
});

describe('PanelMenu events and tabindex', () => {
    it('emits panel-open and panel-close with the event and the item', async () => {
        const wrapper = setup();
        const customers = header(wrapper, 'Customers');
        await customers.trigger('click');
        await customers.trigger('click');
        const [open] = wrapper.emitted('panel-open')![0] as [{ originalEvent: Event; item: MenuModelItem }];
        const [close] = wrapper.emitted('panel-close')![0] as [{ originalEvent: Event; item: MenuModelItem }];
        expect(open.originalEvent).toBeInstanceOf(MouseEvent);
        expect(open.item.label).toBe('Customers');
        expect(close.item.label).toBe('Customers');
        expect(wrapper.emitted('panel-open')).toHaveLength(1);
    });

    it('puts tabindex on enabled headers and -1 on disabled ones', () => {
        const wrapper = setup({ tabindex: 3 });
        expect(header(wrapper, 'Customers').attributes('tabindex')).toBe('3');
        expect(header(wrapper, 'Locked').attributes('tabindex')).toBe('-1');
    });

    it('renders tabindex -1 on the tree and on nested groups, as PrimeVue PanelMenuSub defaults it', () => {
        const wrapper = setup();
        expect(wrapper.findAll('[role=tree]').every((t) => t.attributes('tabindex') === '-1')).toBe(true);
        const groups = wrapper.findAll('[role=group]');
        expect(groups.length).toBeGreaterThan(0);
        expect(groups.every((g) => g.attributes('tabindex') === '-1')).toBe(true);
    });
});

describe('PanelMenu Space activation', () => {
    it('toggles a header once for a keydown and keyup Space pair', async () => {
        const wrapper = setup();
        await pressSpaceOnFocusedButton(header(wrapper, 'Orders').element);
        expect(header(wrapper, 'Orders').attributes('aria-expanded')).toBe('true');
    });

    it('toggles a tree item once for a keydown and keyup Space pair and cancels the keyup', async () => {
        const wrapper = setup();
        await header(wrapper, 'Customers').trigger('click');
        header(wrapper, 'Customers').element.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true, cancelable: true }));
        await nextTick();
        const tree = wrapper.get('[role=tree]').element as HTMLElement;
        expect(document.activeElement).toBe(tree);
        tree.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
        const keyup = new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
        tree.dispatchEvent(keyup);
        await nextTick();
        expect(keyup.defaultPrevented).toBe(true);
        expect(shown(wrapper)).toEqual(['New', 'Customer', 'Edit']);
    });
});
