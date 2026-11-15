import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { NodeService } from '@/service/NodeService';
import { tracked, unmountTracked } from '@/test/tracked';
import Tree from './Tree.vue';
import type { TreeNodeLike, TreeSelectionKeys } from './model';

const value: TreeNodeLike[] = [
    {
        key: '0',
        label: 'Documents',
        icon: 'pi pi-fw pi-inbox',
        children: [
            {
                key: '0-0',
                label: 'Work',
                children: [
                    { key: '0-0-0', label: 'Expenses.doc' },
                    { key: '0-0-1', label: 'Resume.doc' }
                ]
            },
            { key: '0-1', label: 'Home', children: [{ key: '0-1-0', label: 'Invoices.txt' }] }
        ]
    },
    { key: '1', label: 'Events', children: [{ key: '1-0', label: 'Meeting' }] }
];

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

function make(props: Record<string, unknown>) {
    return tracked(mount(Tree, { props: { value, ...props }, attachTo: document.body }));
}

function items(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=treeitem]'));
}

// A treeitem's own label: PrimeVue names each item with aria-label, and its text holds its children's too.
function labelOf(item: HTMLElement): string {
    return item.getAttribute('aria-label') ?? item.textContent!.trim();
}

function labels(): string[] {
    return items().map(labelOf);
}

function node(label: string): HTMLElement {
    const found = items().find((item) => labelOf(item) === label);
    expect(found, `no tree node ${label}`).toBeTruthy();
    return found!;
}

// The row a pointer clicks: the node's content, not the item that also wraps its children.
function row(label: string): HTMLElement {
    return node(label).querySelector<HTMLElement>(':scope > [data-slot=tree-node-content]') ?? node(label);
}

function checkbox(label: string): HTMLElement | null {
    return row(label).querySelector<HTMLElement>('[data-slot=tree-checkbox]');
}

function lastSelection(wrapper: ReturnType<typeof make>): TreeSelectionKeys {
    const emitted = wrapper.emitted('update:selectionKeys')!;
    return emitted[emitted.length - 1]![0] as TreeSelectionKeys;
}

async function click(element: HTMLElement): Promise<void> {
    element.click();
    await nextTick();
}

describe('Tree', () => {
    it('renders only root nodes until a toggle is clicked, and reports the expansion', async () => {
        const wrapper = make({});
        expect(labels()).toEqual(['Documents', 'Events']);
        await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Documents"]')!);
        expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Events']);
        const emitted = wrapper.emitted('update:expandedKeys')!;
        expect(emitted[emitted.length - 1]![0]).toEqual({ '0': true });
        expect(wrapper.emitted('node-expand')![0]![0]).toEqual(value[0]);
        await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Documents"]')!);
        expect(wrapper.emitted('node-collapse')![0]![0]).toEqual(value[0]);
        expect(labels()).toEqual(['Documents', 'Events']);
    });

    it('expands from the expandedKeys prop', () => {
        make({ expandedKeys: { '0': true, '0-0': true } });
        expect(labels()).toEqual(['Documents', 'Work', 'Expenses.doc', 'Resume.doc', 'Home', 'Events']);
    });

    it('shows the icon of every NodeService node, the pi-star-fill ones included (B83)', () => {
        const nodes = NodeService.getTreeNodesData() as TreeNodeLike[];
        const keys = (list: TreeNodeLike[]): string[] => list.flatMap((item) => [item.key, ...keys(item.children ?? [])]);
        make({ value: nodes, expandedKeys: Object.fromEntries(keys(nodes).map((key) => [key, true])) });
        expect(items()).toHaveLength(keys(nodes).length);
        for (const label of ['Movies', 'Al Pacino', 'Robert De Niro', 'Documents', 'Scarface']) expect(row(label).querySelector('[data-slot=tree-node-icon]'), label).not.toBeNull();
    });

    // PrimeVue's toggle buttons and node checkboxes carry tabindex -1: Tab moves between trees, the arrows within one.
    it('keeps the toggles and the checkboxes out of the tab order', () => {
        make({ selectionMode: 'checkbox' });
        const controls = Array.from(document.body.querySelectorAll<HTMLElement>('[data-slot=tree-node-toggle], [data-slot=tree-checkbox]'));
        expect(controls).toHaveLength(4);
        expect(controls.map((control) => control.tabIndex)).toEqual([-1, -1, -1, -1]);
    });

    it('shows the empty message when there are no nodes, as PrimeVue does outside a TreeSelect', () => {
        make({ value: [] });
        expect(document.body.querySelector('[data-slot=tree-empty]')?.textContent?.trim()).toBe('No available options');
        expect(document.body.querySelector('[role=tree]')).toBeNull();
    });

    describe('single and multiple selection', () => {
        it('selects a node on click and reports it as selectionKeys', async () => {
            const wrapper = make({ selectionMode: 'single' });
            await click(row('Events'));
            expect(lastSelection(wrapper)).toEqual({ '1': true });
            expect(wrapper.emitted('node-select')![0]![0]).toEqual(value[1]);
        });

        // PrimeVue's metaKeySelection defaults to false: a second click on the selected node deselects it.
        it('deselects the selected node on a second click, emitting an empty record', async () => {
            const wrapper = make({ selectionMode: 'single', selectionKeys: { '1': true } });
            await click(row('Events'));
            expect(lastSelection(wrapper)).toEqual({});
            expect(wrapper.emitted('node-unselect')![0]![0]).toEqual(value[1]);
        });

        it('adds and removes nodes one click at a time in multiple mode', async () => {
            const wrapper = make({ selectionMode: 'multiple', selectionKeys: { '0': true } });
            await click(row('Events'));
            expect(lastSelection(wrapper)).toEqual({ '0': true, '1': true });
            await wrapper.setProps({ selectionKeys: lastSelection(wrapper) });
            await click(row('Documents'));
            expect(lastSelection(wrapper)).toEqual({ '1': true });
        });

        it('ignores a click on a node marked selectable false', async () => {
            const locked: TreeNodeLike[] = [
                { key: 'a', label: 'Locked', selectable: false },
                { key: 'b', label: 'Open' }
            ];
            const wrapper = make({ value: locked, selectionMode: 'single' });
            await click(row('Locked'));
            expect(wrapper.emitted('update:selectionKeys')).toBeUndefined();
            expect(wrapper.emitted('node-select')).toBeUndefined();
            await click(row('Open'));
            expect(lastSelection(wrapper)).toEqual({ b: true });
        });

        it('toggles a parent from its toggle without selecting it', async () => {
            const wrapper = make({ selectionMode: 'single' });
            await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Documents"]')!);
            expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Events']);
            expect(wrapper.emitted('update:selectionKeys')).toBeUndefined();
            expect(wrapper.emitted('node-select')).toBeUndefined();
            // The flag the toggle set is spent on its own click, so the next row click selects.
            await click(row('Documents'));
            expect(lastSelection(wrapper)).toEqual({ '0': true });
        });

        it('selects a parent from its row body without toggling it', async () => {
            const wrapper = make({ selectionMode: 'single' });
            await click(row('Documents'));
            expect(lastSelection(wrapper)).toEqual({ '0': true });
            expect(wrapper.emitted('update:expandedKeys')).toBeUndefined();
            expect(labels()).toEqual(['Documents', 'Events']);
        });

        it('marks the selected row as selected and highlighted', () => {
            make({ selectionMode: 'single', selectionKeys: { '1': true } });
            expect(node('Events').getAttribute('aria-selected')).toBe('true');
            expect(node('Documents').getAttribute('aria-selected')).toBe('false');
            expect(document.body.querySelectorAll('[data-highlighted]')).toHaveLength(1);
            expect(row('Events').hasAttribute('data-highlighted')).toBe(true);
        });
    });

    describe('checkbox selection', () => {
        it('propagates to descendants and reports partial parents', async () => {
            const wrapper = make({ selectionMode: 'checkbox', expandedKeys: { '0': true, '0-0': true } });
            await click(checkbox('Expenses.doc')!);
            expect(lastSelection(wrapper)).toEqual({
                '0': { checked: false, partialChecked: true },
                '0-0': { checked: false, partialChecked: true },
                '0-0-0': { checked: true, partialChecked: false }
            });
            await wrapper.setProps({ selectionKeys: lastSelection(wrapper) });
            await click(checkbox('Documents')!);
            const all = lastSelection(wrapper);
            expect(all['0']).toEqual({ checked: true, partialChecked: false });
            expect(all['0-1-0']).toEqual({ checked: true, partialChecked: false });
            expect(all['1']).toBeUndefined();
            expect(wrapper.emitted('node-select')!.map(([selected]) => (selected as TreeNodeLike).key)).toEqual(['0-0-0', '0']);
        });

        it('turns a checked parent partial when one child is unchecked, and drops it when no child is left', async () => {
            const checked = { checked: true, partialChecked: false };
            const partial = { checked: false, partialChecked: true };
            const wrapper = make({ selectionMode: 'checkbox', expandedKeys: { '0': true, '0-0': true, '1': true } });
            await click(checkbox('Work')!);
            await wrapper.setProps({ selectionKeys: lastSelection(wrapper) });
            await click(checkbox('Expenses.doc')!);
            expect(lastSelection(wrapper)).toEqual({ '0': partial, '0-0': partial, '0-0-1': checked });
            await wrapper.setProps({ selectionKeys: { '1': checked, '1-0': checked } });
            await click(checkbox('Meeting')!);
            expect(lastSelection(wrapper)).toEqual({});
            expect(wrapper.emitted('node-unselect')!.map(([node]) => (node as TreeNodeLike).key)).toEqual(['0-0-0', '1-0']);
        });

        it('toggles the checkbox from a click anywhere on the row', async () => {
            const wrapper = make({ selectionMode: 'checkbox' });
            await click(row('Events').querySelector<HTMLElement>('[data-slot=tree-node-label]')!);
            expect(lastSelection(wrapper)).toEqual({ '1': { checked: true, partialChecked: false }, '1-0': { checked: true, partialChecked: false } });
        });

        it('shows checked and partial states on the checkboxes', () => {
            make({ selectionMode: 'checkbox', expandedKeys: { '0': true }, selectionKeys: { '0': { checked: false, partialChecked: true }, '0-1': { checked: true, partialChecked: false } } });
            expect(checkbox('Documents')!.getAttribute('data-state')).toBe('indeterminate');
            expect(checkbox('Home')!.getAttribute('data-state')).toBe('checked');
            expect(checkbox('Work')!.getAttribute('data-state')).toBe('unchecked');
            expect(node('Home').getAttribute('aria-checked')).toBe('true');
        });

        // PrimeVue highlights a row only when it is selected; checkbox mode stores objects, so no row ever is.
        it('does not highlight checked rows (B124)', async () => {
            const wrapper = make({ selectionMode: 'checkbox', expandedKeys: { '1': true } });
            await click(checkbox('Events')!);
            await wrapper.setProps({ selectionKeys: lastSelection(wrapper) });
            expect(checkbox('Events')!.getAttribute('data-state')).toBe('checked');
            expect(document.body.querySelectorAll('[data-selected], [data-highlighted]')).toHaveLength(0);
        });

        it('renders no checkbox on a node marked selectable false, and its row click changes nothing', async () => {
            const locked: TreeNodeLike[] = [
                { key: 'a', label: 'Locked', selectable: false },
                { key: 'b', label: 'Open' }
            ];
            const wrapper = make({ value: locked, selectionMode: 'checkbox' });
            expect(checkbox('Locked')).toBeNull();
            await click(row('Locked'));
            expect(wrapper.emitted('update:selectionKeys')).toBeUndefined();
            await click(checkbox('Open')!);
            expect(lastSelection(wrapper)).toEqual({ b: { checked: true, partialChecked: false } });
        });
    });

    describe('filter', () => {
        async function type(text: string): Promise<void> {
            const input = document.body.querySelector<HTMLInputElement>('[data-slot=tree-filter]')!;
            input.value = text;
            input.dispatchEvent(new Event('input'));
            await nextTick();
        }

        // PrimeVue's lenient filterMode keeps the ancestors of a match, and does not expand anything itself.
        it('keeps the path to a matching node, collapsed until the user expands it', async () => {
            make({ filter: true });
            await type('invoices');
            expect(labels()).toEqual(['Documents']);
            await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Documents"]')!);
            expect(labels()).toEqual(['Documents', 'Home']);
            await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Home"]')!);
            expect(labels()).toEqual(['Documents', 'Home', 'Invoices.txt']);
            await type('');
            expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Invoices.txt', 'Events']);
        });

        it('keeps every child of a node whose own label matches', async () => {
            make({ filter: true, expandedKeys: { '0': true, '0-0': true } });
            await type('WORK');
            expect(labels()).toEqual(['Documents', 'Work', 'Expenses.doc', 'Resume.doc']);
        });

        it('has no placeholder by default, as PrimeVue (filterPlaceholder null)', () => {
            make({ filter: true });
            expect(document.body.querySelector('[data-slot=tree-filter]')!.hasAttribute('placeholder')).toBe(false);
        });

        // PrimeVue's onFilterKeyup cancels Enter and NumpadEnter, so a tree inside a form does not submit it.
        it('cancels Enter and NumpadEnter on the filter, and no other key', () => {
            make({ filter: true });
            const input = document.body.querySelector<HTMLInputElement>('[data-slot=tree-filter]')!;
            const keyup = (code: string) => {
                const event = new KeyboardEvent('keyup', { code, key: code, bubbles: true, cancelable: true });
                input.dispatchEvent(event);
                return event.defaultPrevented;
            };
            expect([keyup('Enter'), keyup('NumpadEnter'), keyup('KeyA')]).toEqual([true, true, false]);
        });

        it('shows the empty message when nothing matches', async () => {
            make({ filter: true });
            await type('zzz');
            expect(document.body.querySelector('[data-slot=tree-empty]')?.textContent?.trim()).toBe('No available options');
        });
    });
});
