import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import Tree from './Tree.vue';
import type { TreeNodeLike, TreeSelectionKeys } from './model';

// PrimeVue 4.5.5 TreeNode's onKeyDown, dispatched on the focused treeitem as a browser would.
const value: TreeNodeLike[] = [
    {
        key: '0',
        label: 'Documents',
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

function make(props: Record<string, unknown> = {}) {
    return tracked(mount(Tree, { props: { value, ...props }, attachTo: document.body }));
}

function items(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=treeitem]'));
}

function labelOf(item: Element | null): string | undefined {
    return item ? (item.getAttribute('aria-label') ?? item.textContent!.trim()) : undefined;
}

function node(label: string): HTMLElement {
    const found = items().find((item) => labelOf(item) === label);
    expect(found, `no tree node ${label}`).toBeTruthy();
    return found!;
}

function focused(): string | undefined {
    return labelOf(document.activeElement);
}

async function press(target: HTMLElement, code: string, key = code): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await nextTick();
    await nextTick();
    return event;
}

async function pressOnFocused(code: string, key = code): Promise<KeyboardEvent> {
    return press(document.activeElement as HTMLElement, code, key);
}

function lastSelection(wrapper: ReturnType<typeof make>): TreeSelectionKeys {
    const emitted = wrapper.emitted('update:selectionKeys')!;
    return emitted[emitted.length - 1]![0] as TreeSelectionKeys;
}

describe('Tree keyboard', () => {
    it('ArrowRight on a collapsed parent expands it and moves focus to its first child (B125)', async () => {
        const wrapper = make();
        node('Documents').focus();
        await pressOnFocused('ArrowRight');
        expect(wrapper.emitted('update:expandedKeys')![0]![0]).toEqual({ '0': true });
        expect(focused()).toBe('Work');
        expect(document.activeElement!.getAttribute('tabindex')).toBe('0');
        expect(node('Documents').getAttribute('tabindex')).toBe('-1');
    });

    it('ArrowRight on an expanded parent or on a leaf does nothing (B125)', async () => {
        const wrapper = make({ expandedKeys: { '0': true } });
        node('Documents').focus();
        await pressOnFocused('ArrowRight');
        expect(focused()).toBe('Documents');
        expect(wrapper.emitted('update:expandedKeys')).toBeUndefined();
        node('Work').focus();
        await pressOnFocused('ArrowRight');
        node('Expenses.doc').focus();
        const event = await pressOnFocused('ArrowRight');
        expect(focused()).toBe('Expenses.doc');
        expect(event.defaultPrevented).toBe(false);
    });

    it('Home, End and typed letters leave focus where it is (B125)', async () => {
        make({ expandedKeys: { '0': true } });
        node('Home').focus();
        for (const [code, key] of [
            ['Home', 'Home'],
            ['End', 'End'],
            ['KeyE', 'e'],
            ['KeyD', 'd']
        ] as const) {
            const event = await pressOnFocused(code, key);
            expect(focused(), code).toBe('Home');
            expect(event.defaultPrevented, code).toBe(false);
        }
    });

    it('ArrowDown and ArrowUp walk the visible nodes, into children and back out to an ancestor sibling', async () => {
        make({ expandedKeys: { '0': true, '0-1': true } });
        node('Documents').focus();
        const visited: (string | undefined)[] = [];
        for (let i = 0; i < 5; i++) {
            await pressOnFocused('ArrowDown');
            visited.push(focused());
        }
        expect(visited).toEqual(['Work', 'Home', 'Invoices.txt', 'Events', 'Events']);
        const back: (string | undefined)[] = [];
        for (let i = 0; i < 5; i++) {
            await pressOnFocused('ArrowUp');
            back.push(focused());
        }
        // Up from Events lands on the last visible descendant of Documents.
        expect(back).toEqual(['Invoices.txt', 'Home', 'Work', 'Documents', 'Documents']);
    });

    it('ArrowLeft collapses an expanded node, moves from a child to its parent, and does nothing on a collapsed root', async () => {
        const wrapper = make({ expandedKeys: { '0': true, '0-0': true } });
        node('Expenses.doc').focus();
        await pressOnFocused('ArrowLeft');
        expect(focused()).toBe('Work');
        await pressOnFocused('ArrowLeft');
        expect(wrapper.emitted('update:expandedKeys')![0]![0]).toEqual({ '0': true });
        expect(focused()).toBe('Work');
        await pressOnFocused('ArrowLeft');
        expect(focused()).toBe('Documents');
        await pressOnFocused('ArrowLeft');
        expect(wrapper.emitted('update:expandedKeys')![1]![0]).toEqual({});
        await pressOnFocused('ArrowLeft');
        expect(focused()).toBe('Documents');
        expect(wrapper.emitted('update:expandedKeys')).toHaveLength(2);
    });

    // PrimeVue's onArrowDown walks from a focused toggle as from its item; its onArrowUp walks from the toggle itself,
    // whose parent row is its own item, so ArrowUp from a toggle lands on that item.
    it('ArrowDown from a focused toggle moves on from its item, and ArrowUp from one focuses its item', async () => {
        make({ expandedKeys: { '0': true } });
        const toggle = node('Documents').querySelector<HTMLElement>('[data-slot=tree-node-toggle]')!;
        toggle.focus();
        await press(toggle, 'ArrowDown');
        expect(focused()).toBe('Work');
        const homeToggle = node('Home').querySelector<HTMLElement>('[data-slot=tree-node-toggle]')!;
        homeToggle.focus();
        await press(homeToggle, 'ArrowUp');
        expect(focused()).toBe('Home');
    });

    it('Enter and Space select in single mode', async () => {
        const wrapper = make({ selectionMode: 'single' });
        node('Events').focus();
        expect((await pressOnFocused('Enter')).defaultPrevented).toBe(true);
        expect(lastSelection(wrapper)).toEqual({ '1': true });
        await wrapper.setProps({ selectionKeys: lastSelection(wrapper) });
        await pressOnFocused('Space', ' ');
        expect(lastSelection(wrapper)).toEqual({});
    });

    it('Enter and Space toggle the checkbox in checkbox mode', async () => {
        const wrapper = make({ selectionMode: 'checkbox' });
        node('Events').focus();
        await pressOnFocused('Space', ' ');
        expect(lastSelection(wrapper)).toEqual({ '1': { checked: true, partialChecked: false }, '1-0': { checked: true, partialChecked: false } });
    });

    it('makes the first node the tab stop, or the first selected one, and Tab hands the stop back to it', async () => {
        make({ selectionMode: 'single', selectionKeys: { '1': true }, expandedKeys: { '0': true } });
        expect(items().map((item) => item.tabIndex)).toEqual([-1, -1, -1, 0]);
        node('Documents').focus();
        await pressOnFocused('ArrowDown');
        expect(items().map((item) => item.tabIndex)).toEqual([-1, 0, -1, 0]);
        await pressOnFocused('Tab');
        expect(items().map((item) => item.tabIndex)).toEqual([-1, -1, -1, 0]);
    });

    it('makes the first node the tab stop when nothing is selected', () => {
        make({ expandedKeys: { '0': true } });
        expect(items().map((item) => item.tabIndex)).toEqual([0, -1, -1, -1]);
    });
});
