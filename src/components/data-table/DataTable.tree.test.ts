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
