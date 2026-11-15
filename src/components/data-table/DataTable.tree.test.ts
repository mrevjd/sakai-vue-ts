import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, toRaw } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { createColumns, DataTable } from './index';

// A TreeTable as TreeDoc builds it: DataTable with sub-rows and `selectable`, PrimeVue's selectionMode="checkbox".
interface FileRow extends Record<string, unknown> {
    key: string;
    name: string;
    size: string;
    children?: FileRow[];
}

const helper = createColumns<FileRow>();
const columns = helper.columns([helper.accessor('name', { header: 'Name', enableSorting: false }), helper.accessor('size', { header: 'Size', enableSorting: false })]);

const data: FileRow[] = [
    {
        key: '0',
        name: 'Documents',
        size: '75kb',
        children: [
            {
                key: '0-0',
                name: 'Work',
                size: '55kb',
                children: [
                    { key: '0-0-0', name: 'Expenses.doc', size: '30kb' },
                    { key: '0-0-1', name: 'Resume.doc', size: '25kb' }
                ]
            },
            { key: '0-1', name: 'Home', size: '20kb', children: [{ key: '0-1-0', name: 'Invoices.txt', size: '20kb' }] }
        ]
    },
    { key: '1', name: 'Readme.md', size: '1kb' },
    { key: '2', name: 'Events', size: '2kb', children: [{ key: '2-0', name: 'Meeting', size: '2kb' }] }
];

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

function make(props: Record<string, unknown> = {}) {
    return tracked(mount(DataTable<FileRow>, { props: { columns, data, rowKey: 'key', subRowsKey: 'children', selectable: true, ...props }, attachTo: document.body }));
}

function rows(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('tbody tr'));
}

function row(name: string): HTMLElement {
    const found = rows().find((candidate) => Array.from(candidate.querySelectorAll('td')).some((td) => td.textContent!.trim() === name));
    expect(found, `no row ${name}`).toBeTruthy();
    return found!;
}

function checkbox(name: string): HTMLElement {
    return row(name).querySelector<HTMLElement>('[role=checkbox]')!;
}

function toggle(name: string): HTMLElement {
    return row(name).querySelector<HTMLElement>('[data-slot=data-table-row-toggle]')!;
}

async function click(element: HTMLElement): Promise<void> {
    element.click();
    await nextTick();
    await nextTick();
}

async function expandAll(): Promise<void> {
    for (const name of ['Documents', 'Work', 'Home', 'Events']) await click(toggle(name));
}

function lastSelection(wrapper: ReturnType<typeof make>): string[] {
    const emitted = wrapper.emitted('update:selection')!;
    return (emitted[emitted.length - 1]![0] as FileRow[]).map((selected) => selected.key);
}

function state(name: string): string | null {
    return checkbox(name).getAttribute('data-state');
}

async function press(target: HTMLElement, code: string): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await nextTick();
    await nextTick();
    return event;
}

describe('DataTable as a TreeTable in checkbox mode', () => {
    it('has no header checkbox and no column of its own for the checkboxes (B126)', () => {
        make();
        expect(Array.from(document.body.querySelectorAll('thead th')).map((th) => th.textContent!.trim())).toEqual(['Name', 'Size']);
        expect(document.body.querySelector('thead [role=checkbox]')).toBeNull();
        expect(rows()[0]!.querySelectorAll('td')).toHaveLength(2);
    });

    it('puts the toggle, the checkbox and the label in that order in the Name cell (B127)', () => {
        make();
        const cell = row('Documents').querySelector('td')!;
        const parts = Array.from(cell.querySelectorAll('[data-slot=data-table-row-toggle], [role=checkbox]')).map((element) => element.getAttribute('role') ?? 'toggle');
        expect(parts).toEqual(['toggle', 'checkbox']);
        expect(cell.textContent!.trim()).toBe('Documents');
        expect(row('Documents').querySelectorAll('td')[1]!.querySelector('[role=checkbox]')).toBeNull();
    });

    // PrimeVue renders the toggle and checkbox in the column marked `expander`, wherever it sits.
    it('puts the tree cell in the column marked expander, not the first one', () => {
        const sizeFirst = helper.columns([helper.accessor('size', { header: 'Size', enableSorting: false }), helper.accessor('name', { header: 'Name', enableSorting: false, meta: { expander: true } })]);
        make({ columns: sizeFirst });
        const [size, name] = Array.from(rows()[0]!.querySelectorAll('td'));
        expect(size!.querySelector('[data-slot=data-table-row-toggle], [role=checkbox]')).toBeNull();
        expect(name!.querySelector('[data-slot=data-table-row-toggle]')).not.toBeNull();
        expect(name!.querySelector('[role=checkbox]')).not.toBeNull();
    });

    it('keeps the tree cell in its column when another column is pinned before it', () => {
        const pinnedSize = helper.columns([helper.accessor('name', { header: 'Name', enableSorting: false }), helper.accessor('size', { header: 'Size', enableSorting: false, meta: { frozen: 'left' } })]);
        make({ columns: pinnedSize });
        const cells = Array.from(rows()[0]!.querySelectorAll('td'));
        const withToggle = cells.find((cell) => cell.querySelector('[data-slot=data-table-row-toggle]'));
        expect(withToggle!.textContent!.trim()).toBe('Documents');
    });

    // The only hidden column a DataTable has is its groupBy column; the fallback must skip it, as PrimeVue's expander
    // is always among the rendered columns.
    it('puts the tree cell in the first shown column when the first column is hidden', () => {
        make({ groupBy: 'name' });
        // The first body row is the group header; the first tree row comes after it.
        const first = document.body.querySelector<HTMLElement>('tbody tr[aria-level]')!;
        expect(first.querySelectorAll('td')).toHaveLength(1);
        expect(first.querySelector('td [data-slot=data-table-row-toggle]')).not.toBeNull();
    });

    it('indents by 1rem per level on the toggle, and gives a leaf a hidden toggle so labels line up (B129)', async () => {
        make();
        await expandAll();
        expect(rows().map((tr) => tr.querySelector<HTMLElement>('[data-slot=data-table-row-toggle]')!.style.marginLeft)).toEqual(['0rem', '1rem', '2rem', '2rem', '1rem', '2rem', '0rem', '0rem', '1rem']);
        expect(rows().map((tr) => tr.querySelector<HTMLElement>('[data-slot=data-table-row-toggle]')!.style.visibility)).toEqual(['visible', 'visible', 'hidden', 'hidden', 'visible', 'hidden', 'hidden', 'visible', 'hidden']);
        for (const tr of rows()) expect(tr.querySelector('td')!.style.paddingLeft).toBe('');
    });

    it('takes the indent per level from the indentation prop', async () => {
        make({ indentation: 2 });
        await click(toggle('Documents'));
        expect(toggle('Work').style.marginLeft).toBe('2rem');
    });

    it('keeps the toggles and the checkboxes out of the tab order', () => {
        make();
        const controls = Array.from(document.body.querySelectorAll<HTMLElement>('tbody [data-slot=data-table-row-toggle], tbody [role=checkbox]'));
        expect(controls).toHaveLength(6);
        for (const control of controls) expect(control.tabIndex).toBe(-1);
    });

    describe('parent checkboxes follow their children (B128)', () => {
        it('shows a partly checked parent as indeterminate, up through every ancestor', async () => {
            make();
            await expandAll();
            await click(checkbox('Expenses.doc'));
            expect(state('Expenses.doc')).toBe('checked');
            expect(state('Work')).toBe('indeterminate');
            expect(state('Documents')).toBe('indeterminate');
            expect(state('Home')).toBe('unchecked');
        });

        it('checks the parent once every child is checked, and reports it in the selection', async () => {
            const wrapper = make();
            await expandAll();
            await click(checkbox('Expenses.doc'));
            await click(checkbox('Resume.doc'));
            expect(state('Work')).toBe('checked');
            expect(state('Documents')).toBe('indeterminate');
            expect(lastSelection(wrapper)).toEqual(['0-0', '0-0-0', '0-0-1']);
            await click(checkbox('Invoices.txt'));
            expect(state('Documents')).toBe('checked');
            expect(lastSelection(wrapper)).toEqual(['0', '0-0', '0-0-0', '0-0-1', '0-1', '0-1-0']);
        });

        it('turns a checked parent indeterminate when one child is unchecked, and unchecks it with the last', async () => {
            const wrapper = make();
            await expandAll();
            await click(checkbox('Documents'));
            expect(['Work', 'Expenses.doc', 'Home', 'Invoices.txt'].map(state)).toEqual(['checked', 'checked', 'checked', 'checked']);
            await click(checkbox('Resume.doc'));
            expect(state('Work')).toBe('indeterminate');
            expect(state('Documents')).toBe('indeterminate');
            expect(lastSelection(wrapper)).toEqual(['0-0-0', '0-1', '0-1-0']);
            await click(checkbox('Meeting'));
            await click(checkbox('Meeting'));
            expect(state('Events')).toBe('unchecked');
        });

        it('checks every descendant from an indeterminate parent', async () => {
            const wrapper = make();
            await expandAll();
            await click(checkbox('Expenses.doc'));
            await click(checkbox('Documents'));
            expect(lastSelection(wrapper)).toEqual(['0', '0-0', '0-0-0', '0-0-1', '0-1', '0-1-0']);
        });

        it('propagates from Enter and Space on a focused row too', async () => {
            const wrapper = make();
            await click(toggle('Events'));
            row('Meeting').focus();
            await press(row('Meeting'), 'Space');
            expect(state('Events')).toBe('checked');
            expect(row('Events').getAttribute('aria-checked')).toBe('true');
            expect(lastSelection(wrapper)).toEqual(['2', '2-0']);
        });
    });

    // PrimeVue's TreeTable rows have no selected state in checkbox mode, so a checked row is not highlighted.
    it('does not highlight checked rows (B124)', async () => {
        make();
        await click(checkbox('Readme.md'));
        expect(state('Readme.md')).toBe('checked');
        expect(document.body.querySelectorAll('tbody tr[data-state=selected]')).toHaveLength(0);
        expect(row('Readme.md').getAttribute('aria-checked')).toBe('true');
    });

    describe('row keys with hidden leaf toggles', () => {
        it('ArrowRight twice expands a row, then its first child, moving focus down each time', async () => {
            make();
            row('Documents').focus();
            await press(row('Documents'), 'ArrowRight');
            await nextTick();
            expect(document.activeElement).toBe(row('Work'));
            await press(row('Work'), 'ArrowRight');
            await nextTick();
            expect(document.activeElement).toBe(row('Expenses.doc'));
            expect(rows().map((tr) => tr.tabIndex)).toEqual([-1, -1, 0, -1, -1, -1, -1]);
        });

        it('drops the deferred ArrowDown step when the table unmounts right after the keydown', async () => {
            const wrapper = make();
            row('Documents').focus();
            const focus = vi.spyOn(HTMLElement.prototype, 'focus');
            try {
                row('Documents').dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true, cancelable: true }));
                wrapper.unmount();
                await nextTick();
                await nextTick();
                expect(focus).not.toHaveBeenCalled();
            } finally {
                focus.mockRestore();
            }
        });

        it('ArrowRight on a leaf does nothing', async () => {
            make();
            row('Readme.md').focus();
            const event = await press(row('Readme.md'), 'ArrowRight');
            expect(event.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(row('Readme.md'));
            expect(rows()).toHaveLength(3);
        });

        it('ArrowLeft on a leaf moves to the nearest row above with a visible toggle, skipping leaves', async () => {
            make();
            await click(toggle('Documents'));
            await click(toggle('Home'));
            row('Invoices.txt').focus();
            await press(row('Invoices.txt'), 'ArrowLeft');
            expect(document.activeElement).toBe(row('Home'));
            // From Resume.doc the row above is Expenses.doc, a leaf whose hidden toggle does not count.
            await click(toggle('Work'));
            row('Resume.doc').focus();
            await press(row('Resume.doc'), 'ArrowLeft');
            expect(document.activeElement).toBe(row('Work'));
            row('Readme.md').focus();
            await press(row('Readme.md'), 'ArrowLeft');
            // Readme sits at the root, collapsed: PrimeVue returns for a level 0 row that is not expanded.
            expect(document.activeElement).toBe(row('Readme.md'));
        });
    });

    // PrimeVue TreeTable's models: selectionKeys ({ checked, partialChecked } per key), expandedKeys, and the node events.
    describe('selectionKeys, expandedKeys and node events', () => {
        const checked = { checked: true, partialChecked: false };
        const partial = { checked: false, partialChecked: true };
        const cleared = { checked: false, partialChecked: false };

        function makeLogged(props: Record<string, unknown> = {}) {
            const log: [string, unknown][] = [];
            const wrapper = make({
                'onUpdate:selectionKeys': (keys: unknown) => log.push(['update:selectionKeys', keys]),
                'onUpdate:expandedKeys': (keys: unknown) => log.push(['update:expandedKeys', keys]),
                'onNode-select': (node: FileRow) => log.push(['node-select', node.key]),
                'onNode-unselect': (node: FileRow) => log.push(['node-unselect', node.key]),
                'onNode-expand': (node: FileRow) => log.push(['node-expand', node.key]),
                'onNode-collapse': (node: FileRow) => log.push(['node-collapse', node.key]),
                ...props
            });
            return { wrapper, log };
        }

        it('emits update:selectionKeys with PrimeVue propagation, then node-select with the node', async () => {
            const { wrapper, log } = makeLogged();
            await click(toggle('Documents'));
            await click(toggle('Work'));
            log.length = 0;
            await click(checkbox('Expenses.doc'));
            expect(log).toEqual([
                ['update:selectionKeys', { '0-0-0': checked, '0-0': partial, '0': partial }],
                ['node-select', '0-0-0']
            ]);
            // The page's own node object (behind the reactive props proxy VTU mounts with).
            expect(toRaw(wrapper.emitted('node-select')![0]![0])).toBe(data[0]!.children![0]!.children![0]);
        });

        it('keeps a cleared entry for a parent left with nothing checked, as TreeTable propagateUp does, and emits node-unselect', async () => {
            const { log } = makeLogged();
            await click(toggle('Events'));
            log.length = 0;
            await click(checkbox('Meeting'));
            await click(checkbox('Meeting'));
            expect(log.slice(2)).toEqual([
                ['update:selectionKeys', { '2': cleared }],
                ['node-unselect', '2-0']
            ]);
            expect(state('Events')).toBe('unchecked');
        });

        it('renders the checkboxes from a selectionKeys prop as given, a parent of seeded children included', async () => {
            make({ selectionKeys: { '2-0': checked, '0': partial, '0-1': checked } });
            await click(toggle('Documents'));
            await click(toggle('Events'));
            expect(state('Meeting')).toBe('checked');
            expect(state('Events')).toBe('unchecked');
            expect(state('Documents')).toBe('indeterminate');
            expect(state('Home')).toBe('checked');
            expect(state('Work')).toBe('unchecked');
            expect(row('Home').getAttribute('aria-checked')).toBe('true');
            expect(row('Events').hasAttribute('aria-checked')).toBe(false);
        });

        it('follows an expandedKeys prop and reports toggles as node-expand or node-collapse, then update:expandedKeys', async () => {
            const { log } = makeLogged({ expandedKeys: { '0': true } });
            expect(rows().map((tr) => tr.querySelector('td')!.textContent!.trim())).toEqual(['Documents', 'Work', 'Home', 'Readme.md', 'Events']);
            await click(toggle('Work'));
            await click(toggle('Documents'));
            expect(log).toEqual([
                ['node-expand', '0-0'],
                ['update:expandedKeys', { '0': true, '0-0': true }],
                ['node-collapse', '0'],
                ['update:expandedKeys', { '0-0': true }]
            ]);
            expect(rows()).toHaveLength(3);
        });

        // PrimeVue's d_expandedKeys is untouched by data or filter changes; TreeDoc's data arrives after mount.
        it('keeps expandedKeys when the data arrives later, is replaced, or a global filter is typed, with no emit', async () => {
            const wrapper = make({ data: [], expandedKeys: { '0': true } });
            await wrapper.setProps({ data });
            await nextTick();
            expect(rows().map((tr) => tr.querySelector('td')!.textContent!.trim())).toEqual(['Documents', 'Work', 'Home', 'Readme.md', 'Events']);
            await wrapper.setProps({ data: [...data] });
            await wrapper.setProps({ globalFilter: 'o' });
            await nextTick();
            expect(rows().map((tr) => tr.querySelector('td')!.textContent!.trim())).toContain('Work');
            expect(wrapper.emitted('update:expandedKeys')).toBeUndefined();
        });

        // Ruled: on a tree selectionKeys owns the checkboxes, so a seed through v-model:selection alone is cleared.
        it('clears a seed given through v-model:selection alone, and reports the empty selection', async () => {
            const wrapper = make({ selection: [data[1]] });
            await nextTick();
            expect(state('Readme.md')).toBe('unchecked');
            const emitted = wrapper.emitted('update:selection')!;
            expect(emitted[emitted.length - 1]![0]).toEqual([]);
        });

        it('still lists the checked rows in v-model:selection', async () => {
            const wrapper = make();
            await click(checkbox('Events'));
            expect(lastSelection(wrapper)).toEqual(['2', '2-0']);
        });
    });
});

// Moved from DataTable.test.ts unchanged: the sub-row cases on its product fixture. banana (id 1) holds one child, 1a.
interface Product extends Record<string, unknown> {
    id: string;
    name: string;
    price: number;
    added: Date;
    children?: Product[];
}

const productHelper = createColumns<Product>();
const productColumns = productHelper.columns([
    productHelper.accessor('name', { header: 'Name', meta: { filter: { type: 'text' } } }),
    productHelper.accessor('price', { header: 'Price', cell: (ctx) => `$${ctx.getValue()}`, meta: { filter: { type: 'numeric', matchModes: ['gt', 'lt'] } } }),
    productHelper.accessor('added', { header: 'Added', cell: (ctx) => ctx.getValue().toDateString(), enableGlobalFilter: false, meta: { filter: { type: 'custom' } } })
]);

const products: Product[] = [
    { id: '1', name: 'banana', price: 3, added: new Date(2024, 0, 1), children: [{ id: '1a', name: 'banana child', price: 1, added: new Date(2024, 0, 2) }] },
    { id: '2', name: 'apple', price: 5, added: new Date(2024, 1, 1) },
    { id: '3', name: 'cherry', price: 2, added: new Date(2024, 2, 1) },
    { id: '4', name: 'date', price: 9, added: new Date(2024, 3, 1) },
    { id: '5', name: 'elder', price: 4, added: new Date(2024, 4, 1) }
];

describe('DataTable with sub-rows on the product fixture', () => {
    function make(extra: Record<string, unknown> = {}, slots: Record<string, string> = {}, options: { attachTo?: Element } = {}) {
        return mount(DataTable<Product>, { props: { columns: productColumns, data: products, rowKey: 'id', paginator: true, pageSize: 2, reportTemplate: 'Showing {first} to {last} of {totalRecords} entries', ...extra }, slots, ...options });
    }

    async function press(target: Element, code: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
        const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init });
        target.dispatchEvent(event);
        await nextTick();
        return event;
    }

    it('expands sub rows from the row toggle', async () => {
        const wrapper = make({ subRowsKey: 'children' });
        await wrapper.get('[aria-label="Expand row"]').trigger('click');
        const rows = wrapper.findAll('tbody tr');
        expect(rows[1]!.attributes('data-depth')).toBe('1');
        expect(rows[1]!.text()).toContain('banana child');
    });

    it('does not emit row-click when a control inside the row is clicked', async () => {
        const wrapper = make({ selectable: true, subRowsKey: 'children' });
        await wrapper.findAll('tbody [data-slot=checkbox]')[0]!.trigger('click');
        await wrapper.get('[aria-label="Expand row"]').trigger('click');
        expect(wrapper.emitted('row-click')).toBeUndefined();
        expect(wrapper.emitted('update:selection')).toBeTruthy();
        expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('banana child');
    });

    // TreeTable's row keys, for a table with sub-rows. banana (id 1) holds one child, 1a.
    describe('tree row keys', () => {
        function mountTree() {
            return make({ selectable: true, subRowsKey: 'children', paginator: false }, {}, { attachTo: document.body });
        }

        function rows(wrapper: ReturnType<typeof make>): HTMLElement[] {
            return wrapper.findAll('tbody tr').map((r) => r.element as HTMLElement);
        }

        it('makes the first row tabbable and marks level, expansion and check state', async () => {
            const wrapper = mountTree();
            expect(rows(wrapper).map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1']);
            expect(rows(wrapper)[0]!.getAttribute('aria-level')).toBe('1');
            expect(rows(wrapper)[0]!.getAttribute('aria-expanded')).toBe('false');
            expect(rows(wrapper)[1]!.hasAttribute('aria-expanded')).toBe(false);
            await wrapper.findAll('tbody [data-slot=checkbox]')[1]!.trigger('click');
            expect(rows(wrapper)[1]!.getAttribute('aria-checked')).toBe('true');
            wrapper.unmount();
        });

        it('moves focus with ArrowDown and ArrowUp, from the row or a control inside it', async () => {
            const wrapper = mountTree();
            const [first, second] = rows(wrapper);
            first!.focus();
            await press(first!, 'ArrowDown');
            expect(document.activeElement).toBe(second);
            expect([first!.tabIndex, second!.tabIndex]).toEqual([-1, 0]);
            await press(second!.querySelector('[data-slot=checkbox]')!, 'ArrowUp');
            expect(document.activeElement).toBe(first);
            wrapper.unmount();
        });

        // TreeTableRow's onArrowRightKey clicks the toggle of a collapsed row, then on the next tick runs its ArrowDown
        // step. A browser's trusted keydown runs that tick before dispatch ends, so focus moves to the next row, the
        // first child once it has rendered, and on an already expanded row it still moves (checked in Chromium on
        // main's TreeDoc).
        it('ArrowRight expands a collapsed row and moves to its first child, and on an expanded row moves to the next row', async () => {
            const wrapper = mountTree();
            const first = rows(wrapper)[0]!;
            first.focus();
            expect((await press(first, 'ArrowRight')).defaultPrevented).toBe(true);
            await nextTick();
            expect(rows(wrapper)[1]!.getAttribute('aria-level')).toBe('2');
            expect(document.activeElement).toBe(rows(wrapper)[1]);
            expect([first.tabIndex, rows(wrapper)[1]!.tabIndex]).toEqual([-1, 0]);
            first.focus();
            await press(first, 'ArrowRight');
            await nextTick();
            expect(rows(wrapper)).toHaveLength(6);
            expect(document.activeElement).toBe(rows(wrapper)[1]);
            wrapper.unmount();
        });

        it('collapses with ArrowLeft, and ArrowLeft on a child focuses its parent', async () => {
            const wrapper = mountTree();
            const first = rows(wrapper)[0]!;
            await wrapper.get('[aria-label="Expand row"]').trigger('click');
            const child = rows(wrapper)[1]!;
            child.focus();
            await press(child, 'ArrowLeft');
            expect(document.activeElement).toBe(first);
            await press(first, 'ArrowLeft');
            expect(rows(wrapper)).toHaveLength(5);
            wrapper.unmount();
        });

        it('focuses the first and last row of the same level with Home and End', async () => {
            const wrapper = mountTree();
            const first = rows(wrapper)[0]!;
            first.focus();
            await press(first, 'End');
            expect(document.activeElement).toBe(rows(wrapper)[4]);
            await press(rows(wrapper)[4]!, 'Home');
            expect(document.activeElement).toBe(first);
            wrapper.unmount();
        });

        it('toggles the row checkbox with Enter and Space, but not when the key comes from a control', async () => {
            const wrapper = mountTree();
            const second = rows(wrapper)[1]!;
            second.focus();
            expect((await press(second, 'Enter')).defaultPrevented).toBe(true);
            expect(second.getAttribute('aria-checked')).toBe('true');
            await press(second, 'Space');
            expect(second.hasAttribute('aria-checked')).toBe(false);
            expect((await press(second.querySelector('[data-slot=checkbox]')!, 'Space')).defaultPrevented).toBe(false);
            expect(second.hasAttribute('aria-checked')).toBe(false);
            wrapper.unmount();
        });

        it('hands the tab stop to the first checked row on Tab', async () => {
            const wrapper = mountTree();
            await wrapper.findAll('tbody [data-slot=checkbox]')[2]!.trigger('click');
            const first = rows(wrapper)[0]!;
            first.focus();
            await press(first, 'Tab');
            expect(rows(wrapper).map((r) => r.tabIndex)).toEqual([-1, -1, 0, -1, -1]);
            wrapper.unmount();
        });
    });

    describe('selectable rows with sub-rows', () => {
        // banana (id 1) carries one child, 1a. Expanded and unpaginated, the body checkboxes run banana, 1a, apple, ...
        async function expanded() {
            const wrapper = make({ selectable: true, subRowsKey: 'children', paginator: false });
            await wrapper.get('[aria-label="Expand row"]').trigger('click');
            return wrapper;
        }

        function lastSelection(wrapper: ReturnType<typeof make>): string[] {
            const emitted = wrapper.emitted('update:selection')!;
            return (emitted[emitted.length - 1]![0] as Product[]).map((row) => row.id).sort();
        }

        // PrimeVue's TreeTable propagates up: banana's only child checked makes banana checked too (B128). Checked rows
        // carry aria-checked and no selected highlight (B124).
        it('keeps a selected sub-row selected and checks its parent once every child is', async () => {
            const wrapper = await expanded();
            await wrapper.findAll('tbody [data-slot=checkbox]')[1]!.trigger('click');
            await nextTick();
            expect(lastSelection(wrapper)).toEqual(['1', '1a']);
            expect(wrapper.findAll('tbody tr[aria-checked=true]')).toHaveLength(2);
            expect(wrapper.findAll('tbody tr[data-state=selected]')).toHaveLength(0);
        });

        it('selects a parent together with its sub-rows and keeps both', async () => {
            const wrapper = await expanded();
            await wrapper.findAll('tbody [data-slot=checkbox]')[0]!.trigger('click');
            await nextTick();
            expect(lastSelection(wrapper)).toEqual(['1', '1a']);
            expect(wrapper.findAll('tbody tr[aria-checked=true]')).toHaveLength(2);
        });

        // PrimeVue's expander cell holds the toggle (indented by its margin), the checkbox and the label (B127, B129).
        it('puts the toggle, the checkbox and the indent in the first data column, with no checkbox column', async () => {
            const wrapper = await expanded();
            const [parent, child] = wrapper.findAll('tbody tr');
            expect(parent!.findAll('td')).toHaveLength(3);
            expect(parent!.findAll('td')[0]!.find('[aria-label="Collapse row"]').exists()).toBe(true);
            expect(parent!.findAll('td')[0]!.find('[data-slot=checkbox]').exists()).toBe(true);
            expect(child!.findAll('td')[0]!.attributes('style') ?? '').not.toContain('padding-left');
            expect((child!.get('[data-slot=data-table-row-toggle]').element as HTMLElement).style.marginLeft).toBe('1rem');
        });
    });
});
