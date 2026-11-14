import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import AppBreadcrumb from './AppBreadcrumb.vue';
import AppContextMenu from './AppContextMenu.vue';
import AppMegaMenu from './AppMegaMenu.vue';
import AppMenubar from './AppMenubar.vue';
import MenuList from './MenuList.vue';
import PanelMenu from './PanelMenu.vue';
import TieredMenu from './TieredMenu.vue';
import type { MegaMenuItem, MenuModelItem } from './model';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

// Assistive technology activates a link by dispatching click on it whatever its pointer-events, so a disabled url
// item has to cancel the click itself or the browser follows its href. PrimeVue leaves this to `.p-disabled`
// (pointer-events: none) and runs no check in its item click handlers; the port runs no command and cancels the click.
function activate(element: Element): boolean {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
}

const anchor = (root: ParentNode, label: string) => {
    const found = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).find((a) => a.textContent?.trim() === label);
    if (!found) throw new Error(`no link ${label}`);
    return found;
};

const disabledModel = (command: () => void): MenuModelItem[] => [
    { label: 'Locked group', url: 'https://example.test/group', disabled: true, command, items: [{ label: 'Inside' }] },
    { label: 'Open', items: [{ label: 'Locked leaf', url: 'https://example.test/leaf', disabled: true, command }] }
];

async function expectInert(wrapper: VueWrapper, root: ParentNode, labels: string[], command: ReturnType<typeof vi.fn>): Promise<void> {
    for (const label of labels) expect(activate(anchor(root, label))).toBe(true);
    await nextTick();
    expect(command).not.toHaveBeenCalled();
    expect(wrapper.exists()).toBe(true);
}

describe('disabled url items cancel the click and run no command (fix round 3)', () => {
    it('Menubar: a disabled url group and leaf', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(AppMenubar, { props: { model: disabledModel(command) }, attachTo: document.body }));
        await expectInert(wrapper, wrapper.element, ['Locked group', 'Locked leaf'], command);
        expect(wrapper.find('[aria-expanded=true]').exists()).toBe(false);
    });

    it('TieredMenu: a disabled url group and leaf', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(TieredMenu, { props: { model: disabledModel(command) }, attachTo: document.body }));
        await wrapper
            .findAll('[role=menuitem]')
            .find((i) => i.text() === 'Open')!
            .trigger('click');
        await expectInert(wrapper, wrapper.element, ['Locked group', 'Locked leaf'], command);
    });

    it('ContextMenu: a disabled url group and leaf', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(AppContextMenu, { props: { model: disabledModel(command) }, attachTo: document.body }));
        (wrapper.vm as unknown as { show: (event: Event) => void }).show(new MouseEvent('contextmenu', { cancelable: true }));
        await nextTick();
        await nextTick();
        Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]'))
            .find((i) => i.textContent?.trim() === 'Open')!
            .click();
        await nextTick();
        await expectInert(wrapper, document, ['Locked group', 'Locked leaf'], command);
    });

    it('MegaMenu: a disabled url root and leaf', async () => {
        const command = vi.fn();
        const model: MegaMenuItem[] = [
            { label: 'Locked group', url: 'https://example.test/group', disabled: true, command, items: [[{ label: 'G', items: [{ label: 'Inside' }] }]] },
            { label: 'Open', items: [[{ label: 'Sub', items: [{ label: 'Locked leaf', url: 'https://example.test/leaf', disabled: true, command }] }]] }
        ];
        const wrapper = tracked(mount(AppMegaMenu, { props: { model }, attachTo: document.body }));
        await expectInert(wrapper, wrapper.element, ['Locked group', 'Locked leaf'], command);
    });

    it('Menu: a disabled url item', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(MenuList, { props: { model: [{ label: 'Locked leaf', url: 'https://example.test/leaf', disabled: true, command }] }, attachTo: document.body }));
        await expectInert(wrapper, wrapper.element, ['Locked leaf'], command);
    });

    it('PanelMenu: a disabled url header and tree group and leaf', async () => {
        const command = vi.fn();
        const model: MenuModelItem[] = [
            { label: 'Locked header', url: 'https://example.test/header', disabled: true, command, items: [{ label: 'X' }] },
            {
                label: 'Open',
                items: [
                    { label: 'Locked group', url: 'https://example.test/group', disabled: true, command, items: [{ label: 'Inside' }] },
                    { label: 'Locked leaf', url: 'https://example.test/leaf', disabled: true, command }
                ]
            }
        ];
        const wrapper = tracked(mount(PanelMenu, { props: { model }, attachTo: document.body }));
        await wrapper
            .findAll('[data-slot=panel-menu-header]')
            .find((h) => h.text() === 'Open')!
            .trigger('click');
        await expectInert(wrapper, wrapper.element, ['Locked header', 'Locked group', 'Locked leaf'], command);
        expect(
            wrapper
                .findAll('[data-slot=panel-menu-header]')
                .find((h) => h.text() === 'Locked header')!
                .attributes('aria-expanded')
        ).toBe('false');
    });

    it('Breadcrumb: a disabled url crumb', async () => {
        const command = vi.fn();
        const wrapper = tracked(mount(AppBreadcrumb, { props: { model: [{ label: 'Locked leaf', url: 'https://example.test/leaf', disabled: true, command }] }, attachTo: document.body }));
        await expectInert(wrapper, wrapper.element, ['Locked leaf'], command);
    });
});
