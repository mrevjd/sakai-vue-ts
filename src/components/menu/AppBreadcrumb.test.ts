import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { IconHome } from '@/components/icons';
import { tracked, unmountTracked } from '@/test/tracked';
import AppBreadcrumb from './AppBreadcrumb.vue';
import type { MenuModelItem } from './model';

const startPath = window.location.pathname;

const cancelNavigation = (event: Event) => event.preventDefault();

afterEach(() => {
    unmountTracked();
    document.removeEventListener('click', cancelNavigation);
    window.history.replaceState(null, '', startPath);
});

// Clicking a `#` crumb makes jsdom attempt a navigation it does not implement. A document listener cancels the click
// after the component's own handler has run, so nothing under test changes.
const stopNavigation = () => document.addEventListener('click', cancelNavigation);

// main's MenuDoc breadcrumb, on main's MenuDoc route.
const home: MenuModelItem = { icon: IconHome, to: '/' };
const items = (): MenuModelItem[] => [{ label: 'Computer' }, { label: 'Notebook' }, { label: 'Accessories' }, { label: 'Backpacks' }, { label: 'Item' }];

function setup(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
    window.history.replaceState(null, '', '/uikit/menu');
    // No router plugin: PrimeVue's Breadcrumb renders plain anchors and never navigates through the router.
    // Attached, so a click reaches the document listener stopNavigation adds.
    return tracked(mount(AppBreadcrumb, { props: { home, model: items(), ...props }, slots: slots as never, attachTo: document.body }));
}

const links = (wrapper: ReturnType<typeof setup>) => wrapper.findAll('[data-slot=breadcrumb-link]');

describe('AppBreadcrumb (PrimeVue Breadcrumb, B36)', () => {
    it('renders the home item and every crumb, the last included, as a # anchor that does not leave the page', () => {
        const wrapper = setup();
        const anchors = links(wrapper);
        expect(anchors.map((a) => a.element.tagName)).toEqual(['A', 'A', 'A', 'A', 'A', 'A']);
        expect(anchors.map((a) => a.attributes('href'))).toEqual(['#', '#', '#', '#', '#', '#']);
        expect(anchors.slice(1).map((a) => a.text())).toEqual(['Computer', 'Notebook', 'Accessories', 'Backpacks', 'Item']);
        expect(wrapper.find('[data-slot=breadcrumb-page]').exists()).toBe(false);
        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('links an item with a url to it, with its target, and ignores to for the href', () => {
        const wrapper = setup({
            model: [
                { label: 'Docs', url: 'https://example.test/docs', target: '_blank' },
                { label: 'Routed', to: '/somewhere' }
            ]
        });
        const [homeLink, docs, routed] = links(wrapper);
        expect(homeLink!.attributes('href')).toBe('#');
        expect(docs!.attributes('href')).toBe('https://example.test/docs');
        expect(docs!.attributes('target')).toBe('_blank');
        expect(routed!.attributes('href')).toBe('#');
    });

    it('marks an item current only when its to or url is the current path', () => {
        const wrapper = setup({ model: [{ label: 'Elsewhere', to: '/other' }, { label: 'Here', to: '/uikit/menu' }, { label: 'Item' }] });
        const current = wrapper.findAll('[aria-current=page]');
        expect(current.map((c) => c.text())).toEqual(['Here']);
        window.history.replaceState(null, '', '/');
        const atRoot = tracked(mount(AppBreadcrumb, { props: { home, model: [{ label: 'Item' }] } }));
        expect(links(atRoot)[0]!.attributes('aria-current')).toBe('page');
    });

    it('runs an item command with the click event and the item', async () => {
        stopNavigation();
        const command = vi.fn();
        const crumb = { label: 'Notebook', command };
        const wrapper = setup({ model: [crumb, { label: 'Item' }] });
        await links(wrapper)[1]!.trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
        expect(command).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), item: crumb });
    });

    it('puts a separator before every crumb after home, and none before the first crumb without home', () => {
        expect(setup().findAll('[data-slot=breadcrumb-separator]')).toHaveLength(5);
        expect(setup({ home: undefined }).findAll('[data-slot=breadcrumb-separator]')).toHaveLength(4);
    });

    it('skips hidden items, calling visible and label bound to the item', () => {
        const bound = {
            text: 'Bound',
            label(this: { text: string }) {
                return this.text;
            },
            visible(this: { text: string }) {
                return this.text === 'Bound';
            }
        } as unknown as MenuModelItem;
        const wrapper = setup({ model: [{ label: 'Library' }, { label: 'Data', visible: false }, bound] });
        expect(wrapper.text()).not.toContain('Data');
        expect(links(wrapper).map((a) => a.text())).toEqual(['', 'Library', 'Bound']);
    });

    it('names an icon-only home link Home and keeps a labelled home item as it is', () => {
        expect(links(setup())[0]!.attributes('aria-label')).toBe('Home');
        const labelled = links(setup({ home: { label: 'Start', icon: IconHome, to: '/' } }))[0]!;
        expect(labelled.attributes('aria-label')).toBeUndefined();
        expect(labelled.text()).toBe('Start');
    });

    it('draws the item slot with the item, label and an action bundle carrying the click and aria-current', async () => {
        stopNavigation();
        const command = vi.fn();
        const seen: string[] = [];
        const wrapper = setup(
            { model: [{ label: 'Here', to: '/uikit/menu', command }] },
            {
                item: (p: { item: MenuModelItem; label: string; props: { action: Record<string, unknown>; icon: Record<string, unknown>; label: Record<string, unknown> } }) => {
                    seen.push(Object.keys(p.props).join(','));
                    return h('a', { ...p.props.action, 'data-testid': 'custom' }, [h('span', p.props.label, p.label)]);
                }
            }
        );
        expect(seen).toContain('action,icon,label');
        const custom = wrapper.findAll('[data-testid=custom]');
        expect(custom).toHaveLength(2);
        expect(custom[1]!.attributes('aria-current')).toBe('page');
        await custom[1]!.trigger('click');
        expect(command).toHaveBeenCalledTimes(1);
    });

    it('hands the itemicon slot the item and class, and draws the separator slot', () => {
        const icons: (string | undefined)[] = [];
        const wrapper = setup(
            { model: [{ label: 'Computer' }] },
            {
                itemicon: (p: { item: MenuModelItem; class: string }) => {
                    icons.push(typeof p.class === 'string' ? ((p.item.label as string | undefined) ?? 'home') : undefined);
                    return h('i', { 'data-testid': 'icon' });
                },
                separator: () => h('span', { 'data-testid': 'sep' }, '/')
            }
        );
        expect(icons).toEqual(['home', 'Computer']);
        expect(wrapper.findAll('[data-testid=sep]')).toHaveLength(1);
    });
});

describe('AppBreadcrumb fix round 1', () => {
    // A ruled departure: PrimeVue's BreadcrumbItem defines disabled() and never reads it.
    it('leaves a disabled crumb inert: no command, out of the tab order and announced disabled', async () => {
        const command = vi.fn();
        const locked = {
            label: 'Locked',
            command,
            closed: true,
            disabled(this: { closed: boolean }) {
                return this.closed;
            }
        } as unknown as MenuModelItem;
        const wrapper = setup({ model: [locked, { label: 'Item' }] });
        const link = links(wrapper)[1]!;
        expect(link.attributes('aria-disabled')).toBe('true');
        expect(link.attributes('tabindex')).toBe('-1');
        await link.trigger('click');
        expect(command).not.toHaveBeenCalled();
        const slotted = setup({ model: [locked] }, { item: (p: { props: { action: Record<string, unknown> } }) => h('a', { ...p.props.action, 'data-testid': 'custom' }) });
        const custom = slotted.findAll('[data-testid=custom]')[1]!;
        expect(custom.attributes('aria-disabled')).toBe('true');
        await custom.trigger('click');
        expect(command).not.toHaveBeenCalled();
    });

    // PrimeVue's BreadcrumbItem is `v-if="visible()"`, while the separator before the first crumb is `v-if="home || i !== 0"`.
    it('hides a home item whose visible is false and keeps the separator before the first crumb, as PrimeVue', () => {
        const wrapper = setup({ home: { icon: IconHome, to: '/', visible: () => false }, model: [{ label: 'Computer' }, { label: 'Item' }] });
        expect(wrapper.find('[data-testid=breadcrumb-home]').exists()).toBe(false);
        expect(links(wrapper).map((a) => a.text())).toEqual(['Computer', 'Item']);
        const list = wrapper.get('[data-slot=breadcrumb-list]').element;
        expect(Array.from(list.children).map((c) => c.getAttribute('data-slot'))).toEqual(['breadcrumb-separator', 'breadcrumb-item', 'breadcrumb-separator', 'breadcrumb-item']);
    });
});
