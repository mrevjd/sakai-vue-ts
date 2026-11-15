import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { withoutTouch } from '@/test/touch';
import { tracked, unmountTracked } from '@/test/tracked';
import TreeSelect from './TreeSelect.vue';
import type { TreeNodeLike, TreeSelectionKeys } from './model';

const options: TreeNodeLike[] = [
    {
        key: '0',
        label: 'Documents',
        children: [
            { key: '0-0', label: 'Work', children: [{ key: '0-0-0', label: 'Expenses.doc' }] },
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
    // A v-model parent: the select's own emits feed its modelValue back, as a page's binding would.
    const wrapper: ReturnType<typeof mount<typeof TreeSelect>> = tracked(
        mount(TreeSelect, { props: { options, placeholder: 'Select Item', 'onUpdate:modelValue': (value: TreeSelectionKeys | null) => wrapper.setProps({ modelValue: value }), ...props }, attachTo: document.body })
    );
    return wrapper;
}

const settle = async () => {
    for (let i = 0; i < 3; i++) await nextTick();
};

function trigger(): HTMLElement {
    return document.body.querySelector<HTMLElement>('[data-slot=tree-select-trigger]')!;
}

function field(): HTMLElement {
    return document.body.querySelector<HTMLElement>('[role=combobox]')!;
}

function panel(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>('[data-slot=tree-select-content]');
}

function labels(): string[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=treeitem]')).map((item) => item.getAttribute('aria-label')!);
}

function node(label: string): HTMLElement {
    const found = Array.from(document.body.querySelectorAll<HTMLElement>('[role=treeitem]')).find((item) => item.getAttribute('aria-label') === label);
    expect(found, `no tree node ${label}`).toBeTruthy();
    return found!;
}

function row(label: string): HTMLElement {
    return node(label).querySelector<HTMLElement>(':scope > [data-slot=tree-node-content]')!;
}

async function click(element: HTMLElement): Promise<void> {
    element.click();
    await settle();
}

async function press(target: Element, code: string, key = code): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await settle();
    return event;
}

function focusedLabel(): string | null | undefined {
    return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.getAttribute('role');
}

describe('TreeSelect', () => {
    it('shows the placeholder, opens the tree, and reflects the picked node in the trigger', async () => {
        const wrapper = make();
        expect(trigger().textContent!.trim()).toBe('Select Item');
        await click(trigger());
        await click(row('Events'));
        const emitted = wrapper.emitted('update:modelValue')!;
        expect(emitted[emitted.length - 1]![0]).toEqual({ '1': true });
        expect(trigger().textContent!.trim()).toBe('Events');
    });

    it('lists every checked label in checkbox mode', () => {
        make({ selectionMode: 'checkbox', modelValue: { '0-0': { checked: true, partialChecked: false }, '1': { checked: true, partialChecked: false } } });
        expect(trigger().textContent!.trim()).toBe('Work, Events');
    });

    it('is a readonly combobox that reports the open panel and the tree it controls', async () => {
        make();
        expect(field().getAttribute('aria-haspopup')).toBe('tree');
        expect(field().getAttribute('aria-expanded')).toBe('false');
        expect(field().hasAttribute('readonly')).toBe(true);
        await click(trigger());
        expect(field().getAttribute('aria-expanded')).toBe('true');
        expect(document.getElementById(field().getAttribute('aria-controls')!)?.querySelector('[role=tree]')).not.toBeNull();
    });

    describe('expansion (B81)', () => {
        it('keeps the expansion when the panel closes and opens again', async () => {
            const wrapper = make();
            await click(trigger());
            await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Documents"]')!);
            await click(document.body.querySelector<HTMLElement>('[aria-label="Toggle Home"]')!);
            await click(row('Invoices.txt'));
            expect(panel()).toBeNull();
            await click(trigger());
            expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Invoices.txt', 'Events']);
            const expanded = wrapper.emitted('update:expandedKeys')!;
            expect(expanded[expanded.length - 1]![0]).toEqual({ '0': true, '0-1': true });
        });

        it('expands the path to a node selected from outside, on mount and on a later model change', async () => {
            const wrapper = make({ modelValue: { '0-1-0': true } });
            await click(trigger());
            expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Invoices.txt', 'Events']);
            await press(field(), 'Escape');
            await wrapper.setProps({ modelValue: { '1-0': true } });
            await click(trigger());
            expect(labels()).toEqual(['Documents', 'Work', 'Home', 'Invoices.txt', 'Events', 'Meeting']);
        });

        it('expands the path once the options arrive after the value', async () => {
            const wrapper = make({ options: [], modelValue: { '1-0': true } });
            await wrapper.setProps({ options });
            await click(trigger());
            expect(labels()).toEqual(['Documents', 'Events', 'Meeting']);
        });

        it('follows an expandedKeys prop', async () => {
            make({ expandedKeys: { '1': true } });
            await click(trigger());
            expect(labels()).toEqual(['Documents', 'Events', 'Meeting']);
        });
    });

    describe('keyboard on the trigger (B82)', () => {
        it('ArrowDown opens the panel and focuses the tree', async () => {
            make();
            field().focus();
            const event = await press(field(), 'ArrowDown');
            expect(event.defaultPrevented).toBe(true);
            expect(panel()).not.toBeNull();
            expect(focusedLabel()).toBe('Documents');
            expect(document.activeElement!.getAttribute('tabindex')).toBe('0');
        });

        it('focuses the selected node, the tree tab stop, when it opens', async () => {
            make({ modelValue: { '1-0': true } });
            field().focus();
            await press(field(), 'ArrowDown');
            expect(focusedLabel()).toBe('Meeting');
        });

        it('Enter, Space and NumpadEnter open the closed panel and focus the tree, and close the open one', async () => {
            make();
            for (const [code, key] of [
                ['Enter', 'Enter'],
                ['Space', ' '],
                ['NumpadEnter', 'Enter']
            ] as const) {
                field().focus();
                expect((await press(field(), code, key)).defaultPrevented, code).toBe(true);
                expect(panel(), code).not.toBeNull();
                expect(focusedLabel(), code).toBe('Documents');
                field().focus();
                await press(field(), code, key);
                expect(panel(), code).toBeNull();
                expect(document.activeElement, code).toBe(field());
            }
        });

        it('ArrowDown on the open panel does nothing', async () => {
            make();
            await click(trigger());
            field().focus();
            const event = await press(field(), 'ArrowDown');
            expect(event.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(field());
        });

        it('Escape closes the panel from the trigger or from the tree, and focus returns to the trigger', async () => {
            make();
            await click(trigger());
            expect((await press(document.activeElement!, 'Escape')).defaultPrevented).toBe(false);
            expect(panel()).toBeNull();
            expect(document.activeElement).toBe(field());
            await click(trigger());
            expect((await press(field(), 'Escape')).defaultPrevented).toBe(true);
            expect(panel()).toBeNull();
            expect((await press(field(), 'Escape')).defaultPrevented).toBe(false);
        });

        // PrimeVue's hidden focusable spans: Tab from the trigger enters the panel, Tab off either end of it returns.
        it('Tab on the trigger enters the open panel, and leaving the panel at either end returns to the trigger', async () => {
            make();
            await click(trigger());
            field().focus();
            expect((await press(field(), 'Tab')).defaultPrevented).toBe(true);
            expect(focusedLabel()).toBe('Documents');
            const [, last] = Array.from(panel()!.querySelectorAll<HTMLElement>('[data-hidden-focusable]'));
            last!.focus();
            await settle();
            expect(document.activeElement).toBe(field());
            expect(panel()).not.toBeNull();
        });
    });

    describe('closing', () => {
        it('a single selection closes the panel and focuses the trigger; deselecting keeps it open', async () => {
            const wrapper = make();
            await click(trigger());
            expect(focusedLabel()).toBe('Documents');
            await click(row('Events'));
            expect(panel()).toBeNull();
            expect(document.activeElement).toBe(field());
            expect(wrapper.emitted('node-select')![0]![0]).toEqual(options[1]);
            await click(trigger());
            await click(row('Events'));
            expect(panel()).not.toBeNull();
            expect(wrapper.emitted('node-unselect')![0]![0]).toEqual(options[1]);
            const emitted = wrapper.emitted('update:modelValue')!;
            expect(emitted[emitted.length - 1]![0]).toEqual({});
        });

        it('stays open in checkbox mode', async () => {
            make({ selectionMode: 'checkbox' });
            await click(trigger());
            await click(row('Events'));
            expect(panel()).not.toBeNull();
            expect(trigger().textContent!.trim()).toBe('Events, Meeting');
        });

        it('closes on a second click of the trigger', async () => {
            make();
            await click(trigger());
            await click(trigger());
            expect(panel()).toBeNull();
        });

        it('closes on a click outside, leaving focus where the click put it', async () => {
            make();
            const outside = document.createElement('input');
            document.body.appendChild(outside);
            await click(trigger());
            outside.focus();
            await click(outside);
            expect(panel()).toBeNull();
            expect(document.activeElement).toBe(outside);
        });

        // PrimeVue's hide() focuses the field, so a click on something that takes no focus leaves it on the field.
        it('returns focus to the field after a click outside on something that takes no focus', async () => {
            make();
            const heading = document.createElement('div');
            document.body.appendChild(heading);
            await click(trigger());
            (document.activeElement as HTMLElement).blur();
            await click(heading);
            expect(panel()).toBeNull();
            expect(document.activeElement).toBe(field());
        });

        it('closes when the window resizes', async () => {
            make();
            await click(trigger());
            await withoutTouch(() => window.dispatchEvent(new Event('resize')));
            await settle();
            expect(panel()).toBeNull();
        });
    });

    it('scrolls the selected node into view when the panel opens', async () => {
        const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
        make({ modelValue: { '1': true } });
        await click(trigger());
        expect(scrolled.mock.contexts.map((element) => (element as HTMLElement).closest('[role=treeitem]')?.getAttribute('aria-label'))).toEqual(['Events']);
        expect(scrolled.mock.calls[0]![0]).toEqual({ block: 'nearest', inline: 'start' });
        scrolled.mockRestore();
    });

    it('shows the empty message when there are no options', async () => {
        make({ options: [] });
        await click(trigger());
        expect(panel()!.querySelector('[data-slot=tree-select-empty]')?.textContent?.trim()).toBe('No available options');
        expect(panel()!.querySelector('[data-slot=tree-empty]')).toBeNull();
    });

    describe('hidden focusable spans', () => {
        function spans(): HTMLElement[] {
            return Array.from(panel()!.querySelectorAll<HTMLElement>('[data-hidden-focusable]'));
        }

        // PrimeVue's hasFocusableElements leaves the two hidden spans out, so an empty panel lets Tab go on its way.
        it('lets Tab leave the field when the open panel has nothing to focus', async () => {
            make({ options: [] });
            await click(trigger());
            field().focus();
            expect((await press(field(), 'Tab')).defaultPrevented).toBe(false);
        });

        it('forwards focus from the field into the tree at the first span, and from the tree back to the field', async () => {
            make();
            await click(trigger());
            field().focus();
            spans()[0]!.focus();
            await settle();
            expect(focusedLabel()).toBe('Documents');
            spans()[0]!.focus();
            await settle();
            expect(document.activeElement).toBe(field());
        });

        it('forwards focus from the field to the last focusable element at the last span', async () => {
            make({ expandedKeys: { '1': true }, modelValue: { '1-0': true } });
            await click(trigger());
            field().focus();
            spans()[1]!.focus();
            await settle();
            expect(focusedLabel()).toBe('Meeting');
        });
    });

    // PrimeVue's label template renders `label || 'empty'`, hiding it (p-treeselect-label-empty) only while there is no
    // placeholder and no value; a value whose keys match no option leaves the placeholder, or a visible 'empty'.
    describe('label', () => {
        function labelElement(): HTMLElement {
            return document.body.querySelector<HTMLElement>('[data-slot=tree-select-label]')!;
        }

        it('renders a hidden "empty" with no placeholder and no value', () => {
            make({ placeholder: undefined });
            expect(labelElement().textContent!.trim()).toBe('empty');
            expect(labelElement().hasAttribute('data-empty')).toBe(true);
            expect(labelElement().classList).toContain('invisible');
        });

        it('shows "empty" when the value matches no option and there is no placeholder', () => {
            make({ placeholder: undefined, modelValue: { missing: true } });
            expect(labelElement().textContent!.trim()).toBe('empty');
            expect(labelElement().hasAttribute('data-empty')).toBe(false);
            expect(labelElement().classList).not.toContain('invisible');
        });

        it('shows the placeholder, marked as one, when the value matches no option', () => {
            make({ modelValue: { missing: true } });
            expect(labelElement().textContent!.trim()).toBe('Select Item');
            expect(labelElement().hasAttribute('data-placeholder')).toBe(true);
            expect(labelElement().hasAttribute('data-empty')).toBe(false);
            expect(labelElement().classList).not.toContain('invisible');
        });

        it('hides the label again after a deselect empties the value', async () => {
            make({ placeholder: undefined, modelValue: { '1': true } });
            expect(labelElement().textContent!.trim()).toBe('Events');
            expect(labelElement().hasAttribute('data-placeholder')).toBe(false);
            await click(trigger());
            await click(row('Events'));
            expect(labelElement().textContent!.trim()).toBe('empty');
            expect(labelElement().hasAttribute('data-empty')).toBe(true);
            expect(labelElement().classList).toContain('invisible');
        });
    });

    describe('listeners', () => {
        const types = ['click', 'scroll', 'resize'];

        it('removes the outside-click, scroll and resize listeners when the panel closes', async () => {
            const listeners = spyListeners();
            try {
                make();
                await click(trigger());
                expect(listeners.added(types, [document, window]).length).toBeGreaterThanOrEqual(2);
                await press(field(), 'Escape');
                expect(listeners.leaked(types, [document, window])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });

        it('removes them when the select unmounts with the panel open', async () => {
            const listeners = spyListeners();
            try {
                const wrapper = make();
                await click(trigger());
                wrapper.unmount();
                expect(listeners.leaked(types, [document, window])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });
    });
});
