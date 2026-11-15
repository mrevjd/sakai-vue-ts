import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { withoutTouch } from '@/test/touch';
import { createColumns, DataTable } from './index';

interface Product extends Record<string, unknown> {
    id: string;
    name: string;
    price: number;
    added: Date;
    children?: Product[];
}

const helper = createColumns<Product>();
const columns = helper.columns([
    helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text' } } }),
    helper.accessor('price', { header: 'Price', cell: (ctx) => `$${ctx.getValue()}`, meta: { filter: { type: 'numeric', matchModes: ['gt', 'lt'] } } }),
    helper.accessor('added', { header: 'Added', cell: (ctx) => ctx.getValue().toDateString(), enableGlobalFilter: false, meta: { filter: { type: 'custom' } } })
]);

const products: Product[] = [
    { id: '1', name: 'banana', price: 3, added: new Date(2024, 0, 1), children: [{ id: '1a', name: 'banana child', price: 1, added: new Date(2024, 0, 2) }] },
    { id: '2', name: 'apple', price: 5, added: new Date(2024, 1, 1) },
    { id: '3', name: 'cherry', price: 2, added: new Date(2024, 2, 1) },
    { id: '4', name: 'date', price: 9, added: new Date(2024, 3, 1) },
    { id: '5', name: 'elder', price: 4, added: new Date(2024, 4, 1) }
];

type Exposed = { visibleRows: () => Product[]; selectedRows: () => Product[]; clearFilters: () => void };

function make(extra: Record<string, unknown> = {}, slots: Record<string, string> = {}, options: { attachTo?: Element } = {}) {
    return mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', paginator: true, pageSize: 2, reportTemplate: 'Showing {first} to {last} of {totalRecords} entries', ...extra }, slots, ...options });
}

function report(wrapper: ReturnType<typeof make>): string {
    return wrapper.get('[data-testid=data-table-report]').text();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// The menu's match-mode and operator controls are Select comboboxes, found by their aria-label.
function comboboxes(label: string | RegExp): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=combobox]')).filter((box) => {
        const name = box.getAttribute('aria-label') ?? '';
        return typeof label === 'string' ? name === label : label.test(name);
    });
}

function openOptions(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=listbox] [role=option]'));
}

function keydown(target: Element, key: string): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

// Opens the Select from the keyboard, as its trigger does on Enter, and returns the option labels it offers.
async function openSelect(box: HTMLElement): Promise<string[]> {
    box.focus();
    keydown(box, 'Enter');
    await settle();
    return openOptions().map((option) => option.textContent!.trim());
}

async function closeSelect(): Promise<void> {
    keydown(openOptions()[0]!, 'Escape');
    await settle();
}

// Picks an option the way a keyboard user does: Enter on the trigger, then Enter on the option.
async function pick(box: HTMLElement, label: string): Promise<void> {
    await openSelect(box);
    const option = openOptions().find((candidate) => candidate.textContent!.trim() === label);
    expect(option, `no option ${label}`).toBeTruthy();
    keydown(option!, 'Enter');
    await settle();
    await nextTick();
}

describe('DataTable', () => {
    it('paginates and reports the visible range', async () => {
        const wrapper = make();
        expect(wrapper.findAll('tbody tr')).toHaveLength(2);
        expect(report(wrapper)).toBe('Showing 1 to 2 of 5 entries');
        await wrapper.get('[aria-label="Next page"]').trigger('click');
        expect(report(wrapper)).toBe('Showing 3 to 4 of 5 entries');
        await wrapper.get('[aria-label="Last page"]').trigger('click');
        expect(report(wrapper)).toBe('Showing 5 to 5 of 5 entries');
        expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    });

    it('shows page links only by default, as PrimeVue does', () => {
        const wrapper = mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', paginator: true, pageSize: 2 } });
        expect(wrapper.find('[data-testid=data-table-report]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="Page 1"]').exists()).toBe(true);
    });

    it('adds the report and the rows-per-page select when configured, after the page links', () => {
        const wrapper = make({ pageSizeOptions: [2, 5] });
        const bar = wrapper.get('[data-slot=paginator]');
        const order = Array.from(bar.element.children).map((child) => child.getAttribute('aria-label') ?? child.getAttribute('data-testid') ?? child.querySelector('[aria-label]')?.getAttribute('aria-label'));
        expect(order.indexOf('Last page')).toBeLessThan(order.indexOf('data-table-report'));
        expect(order.indexOf('data-table-report')).toBeLessThan(order.indexOf('Rows per page'));
    });

    it('renders no rows-per-page select for an empty options list', () => {
        const wrapper = make({ pageSizeOptions: [] });
        expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
    });

    it('keeps the first visible row in view when the rows per page change, as PrimeVue does', async () => {
        const wrapper = make({ pageSizeOptions: [1, 2, 5] }, {}, { attachTo: document.body });
        await wrapper.get('[aria-label="Last page"]').trigger('click');
        expect(report(wrapper)).toBe('Showing 5 to 5 of 5 entries');
        await pick(wrapper.get('[aria-label="Rows per page"]').element as HTMLElement, '1');
        expect(report(wrapper)).toBe('Showing 5 to 5 of 5 entries');
        expect(wrapper.get('[aria-current=page]').text()).toBe('5');
        wrapper.unmount();
    });

    it('fills every PrimeVue page-report placeholder', async () => {
        const wrapper = make({ reportTemplate: '{currentPage} of {totalPages}, rows {rows}, {first}-{last} of {totalRecords}' });
        expect(report(wrapper)).toBe('1 of 3, rows 2, 1-2 of 5');
        await wrapper.get('[aria-label="Next page"]').trigger('click');
        expect(report(wrapper)).toBe('2 of 3, rows 2, 3-4 of 5');
        const empty = make({ data: [], reportTemplate: '{currentPage} of {totalPages}, {first}-{last} of {totalRecords}' });
        expect(report(empty)).toBe('0 of 0, 0-0 of 0');
    });

    it('fills only the first occurrence of a repeated placeholder, as PrimeVue does', () => {
        // PrimeVue's CurrentPageReport chains String.replace with string patterns, which stops at the first match.
        const wrapper = make({ reportTemplate: '{first} and {first}' });
        expect(report(wrapper)).toBe('1 and {first}');
    });

    it('sorts when a sortable header is clicked', async () => {
        const wrapper = make();
        const nameHeader = wrapper.findAll('[data-slot=data-table-sort]')[0]!;
        await nameHeader.trigger('click');
        expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('apple');
        await nameHeader.trigger('click');
        expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('elder');
    });

    describe('header sorting', () => {
        function names(wrapper: ReturnType<typeof make>): string[] {
            return wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text());
        }

        it('sorts from a click anywhere in the header cell, cycling ascending, descending, ascending', async () => {
            const wrapper = make({ paginator: false });
            const th = wrapper.findAll('thead th')[0]!;
            expect(th.attributes('aria-sort')).toBe('none');
            await th.trigger('click');
            expect(th.attributes('aria-sort')).toBe('ascending');
            expect(names(wrapper)[0]).toBe('apple');
            await th.trigger('click');
            expect(th.attributes('aria-sort')).toBe('descending');
            expect(names(wrapper)[0]).toBe('elder');
            await th.trigger('click');
            expect(th.attributes('aria-sort')).toBe('ascending');
        });

        it('sorts on Enter, NumpadEnter and Space on the focused header, preventing the default', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            const th = wrapper.findAll('thead th')[1]!;
            expect(th.attributes('tabindex')).toBe('0');
            (th.element as HTMLElement).focus();
            for (const [code, sort] of [
                ['Enter', 'ascending'],
                ['Space', 'descending'],
                ['NumpadEnter', 'ascending']
            ] as const) {
                const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
                th.element.dispatchEvent(event);
                await nextTick();
                expect(event.defaultPrevented).toBe(true);
                expect(th.attributes('aria-sort')).toBe(sort);
            }
            wrapper.unmount();
        });

        it('does not sort from the filter button or from a key on it, and leaves an unsortable header out of the tab order', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            const th = wrapper.findAll('thead th')[0]!;
            const button = th.get('[aria-label="Filter Name"]');
            const event = new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true });
            button.element.dispatchEvent(event);
            await button.trigger('click');
            expect(event.defaultPrevented).toBe(false);
            expect(th.attributes('aria-sort')).toBe('none');
            const plain = mount(DataTable<Product>, { props: { columns: helper.columns([helper.accessor('name', { header: 'Name', enableSorting: false })]), data: products, rowKey: 'id' } });
            expect(plain.get('thead th').attributes('tabindex')).toBeUndefined();
            expect(plain.get('thead th').attributes('aria-sort')).toBeUndefined();
            wrapper.unmount();
        });
    });

    it('applies the global filter model', async () => {
        const wrapper = make({ globalFilter: 'an' });
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(1);
        expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('banana');
        expect(report(wrapper)).toBe('Showing 1 to 1 of 1 entries');
        expect((wrapper.vm as unknown as Exposed).visibleRows()).toHaveLength(1);
    });

    it('selects rows through the checkbox column and clears from the model', async () => {
        const wrapper = make({ selectable: true });
        const boxes = wrapper.findAll('[data-slot=checkbox]');
        expect(boxes).toHaveLength(3);
        await boxes[1]!.trigger('click');
        const emitted = wrapper.emitted('update:selection');
        expect(emitted).toBeTruthy();
        const last = emitted![emitted!.length - 1]![0] as Product[];
        expect(last.map((p) => p.name)).toEqual(['banana']);
        expect(wrapper.findAll('tbody tr[data-state=selected]')).toHaveLength(1);
        await wrapper.setProps({ selection: [] });
        await nextTick();
        expect(wrapper.findAll('tbody tr[data-state=selected]')).toHaveLength(0);
        expect((wrapper.vm as unknown as Exposed).selectedRows()).toHaveLength(0);
    });

    describe('header checkbox', () => {
        function header(wrapper: ReturnType<typeof make>) {
            return wrapper.get('thead [data-slot=checkbox]');
        }

        function selected(wrapper: ReturnType<typeof make>): string[] {
            return (wrapper.vm as unknown as Exposed)
                .selectedRows()
                .map((p) => p.name)
                .sort();
        }

        // PrimeVue's toggleRowsWithCheckbox sets the selection to processedData: every page, after filtering.
        it('selects every row on every page', async () => {
            const wrapper = make({ selectable: true });
            await header(wrapper).trigger('click');
            expect(selected(wrapper)).toEqual(['apple', 'banana', 'cherry', 'date', 'elder']);
            expect(header(wrapper).attributes('aria-checked')).toBe('true');
        });

        it('replaces the selection with the filtered rows only', async () => {
            const wrapper = make({ selectable: true, selection: [products[1]], globalFilter: 'an' });
            await nextTick();
            await header(wrapper).trigger('click');
            expect(selected(wrapper)).toEqual(['banana']);
        });

        it('has no indeterminate state', async () => {
            const wrapper = make({ selectable: true });
            await wrapper.findAll('tbody [data-slot=checkbox]')[0]!.trigger('click');
            expect(header(wrapper).attributes('aria-checked')).toBe('false');
        });

        it('clears the whole selection when unchecked, rows outside the filter included', async () => {
            const wrapper = make({ selectable: true });
            await header(wrapper).trigger('click');
            await wrapper.setProps({ globalFilter: 'an' });
            expect(header(wrapper).attributes('aria-checked')).toBe('true');
            await header(wrapper).trigger('click');
            expect(selected(wrapper)).toEqual([]);
        });

        it('is disabled when the table has no rows', () => {
            expect(header(make({ selectable: true, data: [] })).attributes('disabled')).toBeDefined();
            expect(header(make({ selectable: true })).attributes('disabled')).toBeUndefined();
        });
    });

    it('expands sub rows from the row toggle', async () => {
        const wrapper = make({ subRowsKey: 'children' });
        await wrapper.get('[aria-label="Expand row"]').trigger('click');
        const rows = wrapper.findAll('tbody tr');
        expect(rows[1]!.attributes('data-depth')).toBe('1');
        expect(rows[1]!.text()).toContain('banana child');
    });

    it('renders custom cells and the empty slot', () => {
        expect(make().findAll('tbody tr')[0]!.text()).toContain('$3');
        const empty = make({ data: [] }, { empty: 'Nothing here' });
        expect(empty.get('[data-slot=data-table-empty]').text()).toBe('Nothing here');
        expect(report(empty)).toBe('Showing 0 to 0 of 0 entries');
    });

    // PrimeVue's empty row renders only the #empty template, so with none it is a blank row.
    it('renders a blank empty row when no empty slot is given', () => {
        const empty = make({ data: [] });
        const row = empty.get('[data-slot=data-table-empty]');
        expect(row.text()).toBe('');
        expect(row.get('td').attributes('colspan')).toBe('3');
    });

    it('emits row-click with the original record', async () => {
        const wrapper = make();
        await wrapper.findAll('tbody tr')[0]!.trigger('click');
        expect((wrapper.emitted('row-click')![0]![0] as Product).name).toBe('banana');
    });

    it('does not emit row-click when a control inside the row is clicked', async () => {
        const wrapper = make({ selectable: true, subRowsKey: 'children' });
        await wrapper.findAll('tbody [data-slot=checkbox]')[0]!.trigger('click');
        await wrapper.get('[aria-label="Expand row"]').trigger('click');
        expect(wrapper.emitted('row-click')).toBeUndefined();
        expect(wrapper.emitted('update:selection')).toBeTruthy();
        expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('banana child');
    });

    it('filters a text column from the header menu and clears it', async () => {
        const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
        input.value = 'ba';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr').map((r) => r.text())).toEqual([expect.stringContaining('banana')]);
        expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBe('true');
        (wrapper.vm as unknown as Exposed).clearFilters();
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(5);
        wrapper.unmount();
    });

    it('changes the match mode from the menu select', async () => {
        const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
        await wrapper.get('[aria-label="Filter Price"]').trigger('click');
        expect(document.body.querySelector('select')).toBeNull();
        const [mode] = comboboxes('Match mode for rule 1');
        expect(mode!.textContent).toContain('Greater than');
        expect(await openSelect(mode!)).toEqual(['Greater than', 'Less than']);
        await closeSelect();
        await pick(mode!, 'Less than');
        expect(mode!.textContent).toContain('Less than');
        const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
        input.value = '4';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td').map((c) => c.text()))).toEqual([
            ['banana', '$3', 'Mon Jan 01 2024'],
            ['cherry', '$2', 'Fri Mar 01 2024']
        ]);
        wrapper.unmount();
    });

    it('falls back to the type default match modes when a column configures an empty list', async () => {
        const emptyModes = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', matchModes: [] } } })]);
        const wrapper = mount(DataTable<Product>, { props: { columns: emptyModes, data: products, rowKey: 'id' }, attachTo: document.body });
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        const [mode] = comboboxes('Match mode for rule 1');
        expect(mode!.textContent).toContain('Starts with');
        expect(await openSelect(mode!)).toEqual(['Starts with', 'Contains', 'Not contains', 'Ends with', 'Equals', 'Not equals']);
        await closeSelect();
        const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
        input.value = 'a';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
        await nextTick();
        // startsWith keeps only apple; contains would also keep banana and date.
        expect(wrapper.findAll('tbody tr').map((r) => r.text())).toEqual(['apple']);
        wrapper.unmount();
    });

    it('renders a custom filter slot with the apply and clear callbacks', async () => {
        const wrapper = mount(DataTable<Product>, {
            props: { columns, data: products, rowKey: 'id' },
            slots: {
                'filter-added': `<template #filter-added="{ value, setValue, apply }"><button data-testid="pick" @click="setValue(new Date(2024, 3, 1)); apply()">pick</button></template>`
            },
            attachTo: document.body
        });
        await wrapper.get('[aria-label="Filter Added"]').trigger('click');
        document.body.querySelector<HTMLButtonElement>('[data-testid=pick]')!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(1);
        expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('date');
        wrapper.unmount();
    });

    it('limits the global filter to globalFilterFields', async () => {
        const wrapper = make({ paginator: false, globalFilter: '3', globalFilterFields: ['name'] });
        await nextTick();
        expect((wrapper.vm as unknown as Exposed).visibleRows()).toHaveLength(0);
        await wrapper.setProps({ globalFilterFields: ['name', 'price'] });
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    });

    it('masks the whole table while loading and keeps the rows under it', () => {
        const loading = make({ loading: true }, { loading: 'Loading customers.', header: '<span data-testid="head">Head</span>' });
        const root = loading.get('[data-slot=data-table]');
        const mask = root.get('[data-slot=data-table-mask]');
        expect(mask.element.parentElement).toBe(root.element);
        expect(mask.text()).toBe('Loading customers.');
        expect(mask.find('[data-slot=data-table-loading-icon]').exists()).toBe(false);
        expect(loading.findAll('tbody tr[data-depth]')).toHaveLength(2);
        expect(loading.find('[data-testid=head]').exists()).toBe(true);
        expect(loading.find('[data-slot=paginator]').exists()).toBe(true);
    });

    it('shows a spinning icon in the mask when no loading slot is given, and no mask when not loading', () => {
        expect(make({ loading: true }).find('[data-slot=data-table-mask] [data-slot=data-table-loading-icon]').exists()).toBe(true);
        expect(make().find('[data-slot=data-table-mask]').exists()).toBe(false);
    });

    it('shows gridline and hover classes on request', () => {
        const styled = make({ showGridlines: true, rowHover: true });
        expect(styled.get('[data-slot=data-table]').attributes('data-gridlines')).toBe('true');
        expect(styled.get('[data-slot=data-table]').attributes('data-row-hover')).toBe('true');
        // The prop's whole effect is this class (the vendored row already hovers subtly), so the class is the assertion here.
        expect(styled.get('tbody tr').classes()).toContain('hover:bg-accent');
        expect(
            make()
                .findAll('tbody tr')
                .some((row) => row.classes().includes('hover:bg-accent'))
        ).toBe(false);
    });

    // Hover is a class effect only, so the classes are the assertion: PrimeVue's p-datatable-hoverable applies
    // with rowHover or a selectionMode, and the vendored TableRow's own hover has to be cancelled everywhere else.
    describe('row hover', () => {
        function classesOf(wrapper: ReturnType<typeof make>, selector: string): string[][] {
            return wrapper.findAll(selector).map((el) => el.classes());
        }

        it('does not hover body or header rows by default, the checkbox column included', () => {
            for (const wrapper of [make(), make({ selectable: true })]) {
                for (const classes of classesOf(wrapper, 'tr')) {
                    expect(classes).toContain('hover:bg-transparent');
                    expect(classes).not.toContain('hover:bg-muted/50');
                }
            }
        });

        it('hovers body rows with rowHover or selectionMode, and only selectionMode rows get the pointer', () => {
            for (const classes of classesOf(make({ rowHover: true }), 'tbody tr')) {
                expect(classes).toContain('hover:bg-accent');
                expect(classes).not.toContain('cursor-pointer');
            }
            for (const classes of classesOf(make({ selectionMode: 'single' }), 'tbody tr')) expect(classes).toEqual(expect.arrayContaining(['hover:bg-accent', 'cursor-pointer']));
            expect(classesOf(make({ rowHover: true }), 'thead tr')[0]).toContain('hover:bg-transparent');
        });

        it('highlights pinned cells together with their row when the row hovers', () => {
            const frozenColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { frozen: 'left' } }), helper.accessor('price', { header: 'Price' })]);
            const hovering = mount(DataTable<Product>, { props: { columns: frozenColumns, data: products, rowKey: 'id', rowHover: true } });
            expect(hovering.get('tbody td[data-pinned=left]').classes()).toContain('group-hover/row:bg-accent');
            const still = mount(DataTable<Product>, { props: { columns: frozenColumns, data: products, rowKey: 'id' } });
            expect(still.get('tbody td[data-pinned=left]').classes()).not.toContain('group-hover/row:bg-accent');
        });
    });

    async function press(target: Element, code: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
        const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init });
        target.dispatchEvent(event);
        await nextTick();
        return event;
    }

    describe('single row selection', () => {
        function mountSingle(extra: Record<string, unknown> = {}) {
            return make({ selectionMode: 'single', paginator: false, ...extra }, {}, { attachTo: document.body });
        }

        function rows(wrapper: ReturnType<typeof make>) {
            return wrapper.findAll('tbody tr[data-depth]');
        }

        function lastModel(wrapper: ReturnType<typeof make>): string[] {
            const emitted = wrapper.emitted('update:selection')!;
            return (emitted[emitted.length - 1]![0] as Product[]).map((p) => p.name);
        }

        it('selects the clicked row, and a second click on it deselects with row-unselect instead of row-select', async () => {
            const wrapper = mountSingle();
            await rows(wrapper)[1]!.trigger('click');
            expect(lastModel(wrapper)).toEqual(['apple']);
            expect(rows(wrapper)[1]!.attributes('aria-selected')).toBe('true');
            expect((wrapper.emitted('row-select')![0]![0] as Product).name).toBe('apple');
            await rows(wrapper)[2]!.trigger('click');
            expect(lastModel(wrapper)).toEqual(['cherry']);
            await rows(wrapper)[2]!.trigger('click');
            expect(lastModel(wrapper)).toEqual([]);
            expect(wrapper.emitted('row-select')).toHaveLength(2);
            expect((wrapper.emitted('row-unselect')![0]![0] as Product).name).toBe('cherry');
            wrapper.unmount();
        });

        it('highlights a row the parent already holds in the model', async () => {
            const wrapper = mountSingle({ selection: [products[3]] });
            await nextTick();
            expect(rows(wrapper)[3]!.attributes('data-state')).toBe('selected');
            wrapper.unmount();
        });

        it('makes only the first row tabbable while nothing is selected, and no row once one is', async () => {
            const wrapper = mountSingle();
            expect(rows(wrapper).map((r) => r.attributes('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1']);
            const held = mountSingle({ selection: [products[2]] });
            await nextTick();
            expect(rows(held).map((r) => r.attributes('tabindex'))).toEqual(['-1', '-1', '-1', '-1', '-1']);
            wrapper.unmount();
            held.unmount();
        });

        it('moves focus and the tab stop with ArrowDown, ArrowUp, End and Home', async () => {
            const wrapper = mountSingle();
            const [first, second] = rows(wrapper).map((r) => r.element as HTMLElement);
            first!.focus();
            expect((await press(first!, 'ArrowDown')).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(second);
            expect([first!.tabIndex, second!.tabIndex]).toEqual([-1, 0]);
            await press(second!, 'ArrowUp');
            expect(document.activeElement).toBe(first);
            await press(first!, 'End');
            expect(document.activeElement).toBe(rows(wrapper)[4]!.element);
            await press(document.activeElement!, 'Home');
            expect(document.activeElement).toBe(first);
            wrapper.unmount();
        });

        it('selects the focused row with Enter and toggles it with Space', async () => {
            const wrapper = mountSingle();
            const first = rows(wrapper)[0]!.element as HTMLElement;
            first.focus();
            expect((await press(first, 'Enter')).defaultPrevented).toBe(true);
            expect(lastModel(wrapper)).toEqual(['banana']);
            await press(first, 'Space');
            expect(lastModel(wrapper)).toEqual([]);
            wrapper.unmount();
        });

        // PrimeVue's onSpaceKey runs onRowClick and then, still reading the old selection prop, emits a range or the
        // row itself. These follow that code on a single-selection table; rows run banana, apple, cherry, date, elder.
        describe('PrimeVue range keys in single mode', () => {
            function events(wrapper: ReturnType<typeof make>, name: string): string[] {
                return (wrapper.emitted(name) ?? []).map(([row]) => (row as Product).name);
            }

            function highlighted(wrapper: ReturnType<typeof make>): string[] {
                return rows(wrapper)
                    .filter((r) => r.attributes('data-state') === 'selected')
                    .map((r) => r.findAll('td')[0]!.text());
            }

            it('keeps the selected row selected on Shift+Space, emitting row-unselect only', async () => {
                const wrapper = mountSingle({ selection: [products[2]] });
                await nextTick();
                const cherry = rows(wrapper)[2]!.element as HTMLElement;
                cherry.focus();
                await press(cherry, 'Space', { shiftKey: true });
                expect(lastModel(wrapper)).toEqual(['cherry']);
                expect(events(wrapper, 'row-unselect')).toEqual(['cherry']);
                expect(events(wrapper, 'row-select')).toEqual([]);
                wrapper.unmount();
            });

            it('selects from the old selection to the row on Shift+Space, after row-select for the row', async () => {
                const wrapper = mountSingle({ selection: [products[1]] });
                await nextTick();
                const date = rows(wrapper)[3]!.element as HTMLElement;
                date.focus();
                await press(date, 'Space', { shiftKey: true });
                expect(events(wrapper, 'row-select')).toEqual(['date']);
                expect(lastModel(wrapper)).toEqual(['apple', 'cherry', 'date']);
                expect(highlighted(wrapper)).toEqual(['apple', 'cherry', 'date']);
                // A click on a row inside the range counts it as selected, so it clears the selection.
                await rows(wrapper)[2]!.trigger('click');
                expect(lastModel(wrapper)).toEqual([]);
                expect(events(wrapper, 'row-unselect')).toEqual(['cherry']);
                wrapper.unmount();
            });

            it('selects only the row on Shift+Space when nothing was selected', async () => {
                const wrapper = mountSingle();
                const apple = rows(wrapper)[1]!.element as HTMLElement;
                apple.focus();
                await press(apple, 'Space', { shiftKey: true });
                expect(lastModel(wrapper)).toEqual(['apple']);
                expect(events(wrapper, 'row-select')).toEqual(['apple']);
                wrapper.unmount();
            });

            // With the old selection off the page its index is -1, and slice(-1, rowIndex + 1) is empty for any row
            // but the last; an empty array is not null, so the next Shift+Space slices again.
            it('empties the selection on Shift+Space when the old selection is on another page, and stays an empty array', async () => {
                const wrapper = make({ selectionMode: 'single', pageSize: 2, selection: [products[4]] }, {}, { attachTo: document.body });
                await nextTick();
                const banana = rows(wrapper)[0]!.element as HTMLElement;
                banana.focus();
                await press(banana, 'Space', { shiftKey: true });
                expect(events(wrapper, 'row-select')).toEqual(['banana']);
                expect(lastModel(wrapper)).toEqual([]);
                await press(banana, 'Space', { shiftKey: true });
                expect(events(wrapper, 'row-select')).toEqual(['banana', 'banana']);
                expect(lastModel(wrapper)).toEqual([]);
                wrapper.unmount();
            });

            it('selects up to the row with Ctrl+Shift+Home and from it with Ctrl+Shift+End, emitting no row events', async () => {
                const wrapper = mountSingle();
                const date = rows(wrapper)[3]!.element as HTMLElement;
                date.focus();
                expect((await press(date, 'Home', { ctrlKey: true, shiftKey: true })).defaultPrevented).toBe(true);
                expect(document.activeElement).toBe(rows(wrapper)[0]!.element);
                expect(lastModel(wrapper)).toEqual(['banana', 'apple', 'cherry', 'date']);
                const apple = rows(wrapper)[1]!.element as HTMLElement;
                apple.focus();
                await press(apple, 'End', { ctrlKey: true, shiftKey: true });
                expect(lastModel(wrapper)).toEqual(['apple', 'cherry', 'date', 'elder']);
                expect(wrapper.emitted('row-select')).toBeUndefined();
                expect(wrapper.emitted('row-unselect')).toBeUndefined();
                wrapper.unmount();
            });

            it('keeps a range in the order the page showed it', async () => {
                const wrapper = mountSingle();
                await wrapper.findAll('thead th')[0]!.trigger('click');
                const cherry = rows(wrapper)[2]!.element as HTMLElement;
                cherry.focus();
                await press(cherry, 'Home', { ctrlKey: true, shiftKey: true });
                expect(lastModel(wrapper)).toEqual(['apple', 'banana', 'cherry']);
                wrapper.unmount();
            });
        });

        it('selects the next row with Shift+ArrowDown', async () => {
            const wrapper = mountSingle();
            const first = rows(wrapper)[0]!.element as HTMLElement;
            first.focus();
            await press(first, 'ArrowDown', { shiftKey: true });
            expect(lastModel(wrapper)).toEqual(['apple']);
            wrapper.unmount();
        });

        it('hands the tab stop to the selected row on Tab', async () => {
            const wrapper = mountSingle({ selection: [products[2]] });
            await nextTick();
            const first = rows(wrapper)[0]!.element as HTMLElement;
            first.focus();
            await press(first, 'Tab');
            expect(rows(wrapper).map((r) => (r.element as HTMLElement).tabIndex)).toEqual([-1, -1, 0, -1, -1]);
            wrapper.unmount();
        });

        it('swallows other keys on a focused row except the copy shortcut', async () => {
            const wrapper = mountSingle();
            const first = rows(wrapper)[0]!.element as HTMLElement;
            first.focus();
            expect((await press(first, 'KeyA', { ctrlKey: true })).defaultPrevented).toBe(true);
            expect((await press(first, 'KeyC', { ctrlKey: true })).defaultPrevented).toBe(false);
            expect(wrapper.emitted('update:selection')).toBeUndefined();
            wrapper.unmount();
        });

        it('ignores keys that bubble from inside the row', async () => {
            const wrapper = mountSingle();
            const cell = rows(wrapper)[0]!.get('td').element;
            expect((await press(cell, 'ArrowDown')).defaultPrevented).toBe(false);
            expect((await press(cell, 'Enter')).defaultPrevented).toBe(false);
            expect(wrapper.emitted('update:selection')).toBeUndefined();
            wrapper.unmount();
        });

        it('leaves rows of a table without selectionMode out of the tab order and keyless', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            expect(rows(wrapper).map((r) => r.attributes('tabindex'))).toEqual(['-1', '-1', '-1', '-1', '-1']);
            expect((await press(rows(wrapper)[0]!.element, 'ArrowDown')).defaultPrevented).toBe(false);
            wrapper.unmount();
        });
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

    it('checks rows that the parent puts in the selection model', async () => {
        const wrapper = make({ selectable: true, selection: [products[1]] });
        await nextTick();
        expect(wrapper.findAll('tbody tr[data-state=selected]')).toHaveLength(1);
        expect(wrapper.findAll('tbody tr[data-state=selected]')[0]!.text()).toContain('apple');
        expect((wrapper.vm as unknown as Exposed).selectedRows().map((p) => p.name)).toEqual(['apple']);
    });

    it('follows a parent that extends its selection model in place', async () => {
        const model = ref<Product[]>([products[1]!]);
        const Parent = defineComponent({ setup: () => () => h(DataTable<Product>, { columns, data: products, rowKey: 'id', selectable: true, selection: model.value, 'onUpdate:selection': (rows: Product[]) => (model.value = rows) }) });
        const wrapper = mount(Parent);
        await nextTick();
        expect(wrapper.findAll('tbody tr[data-state=selected]')).toHaveLength(1);
        model.value.push(products[3]!);
        await nextTick();
        expect(wrapper.findAll('tbody tr[data-state=selected]').map((r) => r.findAll('td')[1]!.text())).toEqual(['apple', 'date']);
    });

    it('pins frozen columns with sticky offsets and marks them', () => {
        const frozenColumns = helper.columns([
            helper.accessor('name', { header: 'Name', meta: { frozen: 'left' } }),
            helper.accessor('price', { header: 'Price' }),
            helper.accessor('added', { header: 'Added', cell: (ctx) => ctx.getValue().toDateString(), meta: { frozen: 'right' } })
        ]);
        const wrapper = mount(DataTable<Product>, { props: { columns: frozenColumns, data: products, rowKey: 'id', scrollHeight: '200px' } });
        const heads = wrapper.findAll('thead th');
        expect(heads[0]!.attributes('data-pinned')).toBe('left');
        expect(heads[2]!.attributes('data-pinned')).toBe('right');
        expect(heads[1]!.attributes('data-pinned')).toBeUndefined();
        expect(heads[0]!.attributes('style')).toContain('left: 0px');
        expect(wrapper.get('[data-slot=data-table-scroller]').attributes('style')).toContain('max-height: 200px');
        expect(wrapper.findAll('tbody tr')[0]!.findAll('td')[0]!.attributes('data-pinned')).toBe('left');
    });

    // PrimeVue's expandedRows is the page's prop, untouched by a data or filter change; TanStack's grouped row model
    // would otherwise reset the expansion whenever the rows change.
    it('keeps an expanded row expanded when the data is replaced or a global filter is typed', async () => {
        const wrapper = mount(DataTable<Product>, {
            props: { columns, data: products, rowKey: 'id', expandable: true },
            slots: { expansion: `<template #expansion="{ row }"><div data-testid="expansion">Orders for {{ row.name }}</div></template>` }
        });
        await wrapper.findAll('[aria-label="Expand row"]')[1]!.trigger('click');
        await wrapper.setProps({ data: [...products] });
        await nextTick();
        expect(wrapper.findAll('[data-testid=expansion]').map((e) => e.text())).toEqual(['Orders for apple']);
        await wrapper.setProps({ globalFilter: 'p' });
        await nextTick();
        expect(wrapper.findAll('[data-testid=expansion]').map((e) => e.text())).toEqual(['Orders for apple']);
    });

    it('renders the expansion slot for expanded rows and toggles all rows', async () => {
        const wrapper = mount(DataTable<Product>, {
            props: { columns, data: products, rowKey: 'id', expandable: true },
            slots: { expansion: `<template #expansion="{ row }"><div data-testid="expansion">Orders for {{ row.name }}</div></template>` }
        });
        expect(wrapper.findAll('[data-testid=expansion]')).toHaveLength(0);
        await wrapper.findAll('[aria-label="Expand row"]')[1]!.trigger('click');
        expect(wrapper.findAll('[data-testid=expansion]')).toHaveLength(1);
        expect(wrapper.get('[data-testid=expansion]').text()).toBe('Orders for apple');
        (wrapper.vm as unknown as Exposed & { expandAll: () => void; collapseAll: () => void }).expandAll();
        await nextTick();
        expect(wrapper.findAll('[data-testid=expansion]')).toHaveLength(5);
        (wrapper.vm as unknown as Exposed & { expandAll: () => void; collapseAll: () => void }).collapseAll();
        await nextTick();
        expect(wrapper.findAll('[data-testid=expansion]')).toHaveLength(0);
    });

    describe('row expansion and grouping layout', () => {
        it('puts the expansion toggle in a blank-headed first column of its own', () => {
            const wrapper = mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', expandable: true } });
            const heads = wrapper.findAll('thead th');
            expect(heads.map((th) => th.text())).toEqual(['', 'Name', 'Price', 'Added']);
            const cells = wrapper.findAll('tbody tr')[0]!.findAll('td');
            expect(cells[0]!.find('[data-slot=data-table-row-toggle]').exists()).toBe(true);
            expect(cells[0]!.text()).toBe('');
            expect(cells[1]!.find('[data-slot=data-table-row-toggle]').exists()).toBe(false);
            expect(cells[1]!.text()).toBe('banana');
        });

        describe('sticky group headers', () => {
            const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!;
            beforeEach(() => {
                Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
                    configurable: true,
                    get(this: HTMLElement) {
                        return this.tagName === 'THEAD' ? 40 : 0;
                    }
                });
            });
            afterEach(() => Object.defineProperty(HTMLElement.prototype, 'offsetHeight', descriptor));

            function grouped(extra: Record<string, unknown>) {
                return mount(DataTable<Product>, { props: { columns, data: products, rowKey: 'id', groupBy: 'price', ...extra }, slots: { groupHeader: '<span>group</span>' } });
            }

            // PrimeVue sets the group header's sticky top to the table header's height, and only when scrollable.
            it('pins each group header under the table header in a scrolling table', async () => {
                const wrapper = grouped({ scrollHeight: '400px' });
                await nextTick();
                for (const header of wrapper.findAll('[data-slot=data-table-group-header]')) {
                    expect(header.classes()).toContain('sticky');
                    expect(header.attributes('style')).toContain('top: 40px');
                }
            });

            it('leaves group headers in the flow when the table does not scroll', async () => {
                const wrapper = grouped({});
                await nextTick();
                const header = wrapper.get('[data-slot=data-table-group-header]');
                expect(header.classes()).not.toContain('sticky');
                expect(header.attributes('style') ?? '').not.toContain('top');
            });
        });
    });

    // PrimeVue's subheader grouping renders no header or body cell for the grouped column, and its group rows span
    // columnsLength - 1, which is every column that is shown.
    it('leaves the grouped column out and spans the group rows across every shown column', () => {
        interface Sale extends Record<string, unknown> {
            id: string;
            rep: string;
            item: string;
            amount: number;
        }
        const saleHelper = createColumns<Sale>();
        const saleColumns = saleHelper.columns([saleHelper.accessor('rep', { header: 'Rep', meta: { sortable: false } }), saleHelper.accessor('item', { header: 'Item' }), saleHelper.accessor('amount', { header: 'Amount' })]);
        const sales: Sale[] = [
            { id: '1', rep: 'Bob', item: 'pen', amount: 10 },
            { id: '2', rep: 'Amy', item: 'cup', amount: 20 },
            { id: '3', rep: 'Bob', item: 'ink', amount: 30 }
        ];
        const wrapper = mount(DataTable<Sale>, {
            props: { columns: saleColumns, data: sales, rowKey: 'id', groupBy: 'rep', initialSorting: [{ id: 'rep', desc: false }] },
            slots: { groupHeader: `<template #groupHeader="{ value }">{{ value }}</template>`, groupFooter: `<template #groupFooter="{ count }">Total {{ count }}</template>` }
        });
        expect(wrapper.findAll('thead th').map((th) => th.text())).toEqual(['Item', 'Amount']);
        const leaves = wrapper.findAll('tbody tr[data-depth]');
        expect(leaves.map((row) => row.findAll('td').map((td) => td.text()))).toEqual([
            ['cup', '20'],
            ['pen', '10'],
            ['ink', '30']
        ]);
        for (const row of wrapper.findAll('[data-slot=data-table-group-header], [data-slot=data-table-group-footer]')) expect(row.get('td').attributes('colspan')).toBe('2');
        expect(wrapper.findAll('[data-slot=data-table-group-header]').map((row) => row.text())).toEqual(['Amy', 'Bob']);
    });

    it('groups rows under header and footer rows when groupBy is set', () => {
        interface Sale extends Record<string, unknown> {
            id: string;
            rep: string;
            amount: number;
        }
        const saleHelper = createColumns<Sale>();
        const saleColumns = saleHelper.columns([saleHelper.accessor('rep', { header: 'Rep' }), saleHelper.accessor('amount', { header: 'Amount' })]);
        const sales: Sale[] = [
            { id: '1', rep: 'Amy', amount: 10 },
            { id: '2', rep: 'Bob', amount: 20 },
            { id: '3', rep: 'Amy', amount: 30 }
        ];
        const wrapper = mount(DataTable<Sale>, {
            props: { columns: saleColumns, data: sales, rowKey: 'id', groupBy: 'rep', initialSorting: [{ id: 'rep', desc: false }] },
            slots: {
                groupHeader: `<template #groupHeader="{ value, count }"><span data-testid="group-header">{{ value }} ({{ count }})</span></template>`,
                groupFooter: `<template #groupFooter="{ count }"><span data-testid="group-footer">Total: {{ count }}</span></template>`
            }
        });
        expect(wrapper.findAll('[data-testid=group-header]').map((h) => h.text())).toEqual(['Amy (2)', 'Bob (1)']);
        expect(wrapper.findAll('[data-testid=group-footer]').map((f) => f.text())).toEqual(['Total: 2', 'Total: 1']);
        const bodyRows = wrapper.findAll('tbody tr');
        expect(bodyRows).toHaveLength(7);
        expect(bodyRows[1]!.text()).toContain('10');
        expect(bodyRows[2]!.text()).toContain('30');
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

    describe('multi-rule filter menus', () => {
        const ruleColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'and' } } })]);

        function mountRules() {
            return mount(DataTable<Product>, { props: { columns: ruleColumns, data: products, rowKey: 'id' }, attachTo: document.body });
        }

        function q<T extends Element>(selector: string): T[] {
            return Array.from(document.body.querySelectorAll<T>(selector));
        }

        async function type(input: HTMLInputElement, value: string): Promise<void> {
            input.value = value;
            input.dispatchEvent(new Event('input'));
            await nextTick();
        }

        it('adds a rule up to two, removes it again, and only offers Remove with more than one rule', async () => {
            const wrapper = mountRules();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
            expect(q('[data-slot=data-table-filter-remove-rule]')).toHaveLength(0);
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(2);
            expect(q('[data-slot=data-table-filter-remove-rule]')).toHaveLength(2);
            expect(q('[data-slot=data-table-filter-add-rule]')).toHaveLength(0);
            q<HTMLButtonElement>('[data-slot=data-table-filter-remove-rule]')[1]!.click();
            await nextTick();
            expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
            wrapper.unmount();
        });

        it('applies two rules under Match Any and restores both when reopened', async () => {
            const wrapper = mountRules();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            const [operator] = comboboxes('Match operator');
            expect(await openSelect(operator!)).toEqual(['Match All', 'Match Any']);
            await closeSelect();
            await pick(operator!, 'Match Any');
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            const inputs = q<HTMLInputElement>('[data-slot=data-table-filter-value]');
            await type(inputs[0]!, 'ap');
            await type(inputs[1]!, 'ch');
            q<HTMLButtonElement>('[data-slot=data-table-filter-apply]')[0]!.click();
            await nextTick();
            expect(
                wrapper
                    .findAll('tbody tr')
                    .map((r) => r.text())
                    .sort()
            ).toEqual(['apple', 'cherry']);
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(comboboxes('Match operator')[0]!.textContent).toContain('Match Any');
            expect(q<HTMLInputElement>('[data-slot=data-table-filter-value]').map((i) => i.value)).toEqual(['ap', 'ch']);
            wrapper.unmount();
        });

        // The untouched second rule is null, which PrimeVue's getActiveFilters drops, so only the first rule decides.
        it('ignores an untouched second rule under Match Any', async () => {
            const wrapper = mountRules();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            await pick(comboboxes('Match operator')[0]!, 'Match Any');
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            await type(q<HTMLInputElement>('[data-slot=data-table-filter-value]')[0]!, 'ap');
            q<HTMLButtonElement>('[data-slot=data-table-filter-apply]')[0]!.click();
            await nextTick();
            expect(wrapper.findAll('tbody tr').map((r) => r.text())).toEqual(['apple']);
            wrapper.unmount();
        });

        it('resets to one blank rule with the default operator on Clear', async () => {
            const wrapper = mountRules();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            await pick(comboboxes('Match operator')[0]!, 'Match Any');
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            q<HTMLButtonElement>('[data-slot=data-table-filter-clear]')[0]!.click();
            await nextTick();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
            expect(comboboxes('Match operator')[0]!.textContent).toContain('Match All');
            wrapper.unmount();
        });

        // PrimeVue's removeConstraint splices the rule out, so the one after it moves up with its value and mode.
        it('keeps the second rule value and match mode when the first rule is removed', async () => {
            const wrapper = mountRules();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            await pick(comboboxes('Match mode for rule 2')[0]!, 'Contains');
            const inputs = q<HTMLInputElement>('[data-slot=data-table-filter-value]');
            await type(inputs[0]!, 'zz');
            await type(inputs[1]!, 'er');
            q<HTMLButtonElement>('[data-slot=data-table-filter-remove-rule]')[0]!.click();
            await nextTick();
            expect(q('[data-slot=data-table-filter-rule]')).toHaveLength(1);
            expect(comboboxes('Match mode for rule 1')[0]!.textContent).toContain('Contains');
            expect(q<HTMLInputElement>('[data-slot=data-table-filter-value]').map((input) => input.value)).toEqual(['er']);
            q<HTMLButtonElement>('[data-slot=data-table-filter-apply]')[0]!.click();
            await nextTick();
            expect(
                wrapper
                    .findAll('tbody tr')
                    .map((r) => r.text())
                    .sort()
            ).toEqual(['cherry', 'elder']);
            wrapper.unmount();
        });

        it('starts a rule on the configured default match mode', async () => {
            const statusColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'or', defaultMatchMode: 'equals' } } })]);
            const wrapper = mount(DataTable<Product>, { props: { columns: statusColumns, data: products, rowKey: 'id' }, attachTo: document.body });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            q<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')[0]!.click();
            await nextTick();
            expect(comboboxes(/^Match mode for rule/).map((box) => box.textContent!.trim())).toEqual(['Equals', 'Equals']);
            wrapper.unmount();
        });
    });

    // PrimeVue's ColumnFilter hides on a scroll of any scrollable ancestor of its button and on a window resize.
    describe('filter menu scroll and resize', () => {
        function mountInScroller() {
            // An inline overflow, since jsdom computes no stylesheet for the table's own overflow-auto class.
            const scroller = document.createElement('div');
            scroller.style.overflow = 'auto';
            document.body.appendChild(scroller);
            const host = document.createElement('div');
            scroller.appendChild(host);
            return { scroller, wrapper: make({ paginator: false }, {}, { attachTo: host }) };
        }

        function menuOpen(): boolean {
            return document.body.querySelector('[data-slot=data-table-filter-menu]') !== null;
        }

        it('closes when a scrollable ancestor scrolls, keeping the draft', async () => {
            const { scroller, wrapper } = mountInScroller();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            await settle();
            const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
            input.value = 'ch';
            input.dispatchEvent(new Event('input'));
            scroller.dispatchEvent(new Event('scroll'));
            await settle();
            expect(menuOpen()).toBe(false);
            expect(wrapper.findAll('tbody tr')).toHaveLength(5);
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!.value).toBe('ch');
            wrapper.unmount();
            scroller.remove();
        });

        it('closes on a window resize on a device without touch', async () => {
            const { scroller, wrapper } = mountInScroller();
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            await settle();
            await withoutTouch(() => window.dispatchEvent(new Event('resize')));
            await settle();
            expect(menuOpen()).toBe(false);
            wrapper.unmount();
            scroller.remove();
        });
    });

    // PrimeVue edits a table-wide copy of the filters (d_filters) and re-copies it only when the filters prop
    // changes; Apply and Clear in any menu emit the whole copy.
    describe('filter drafts', () => {
        function nameInput(): HTMLInputElement {
            return document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
        }

        async function type(value: string): Promise<void> {
            nameInput().value = value;
            nameInput().dispatchEvent(new Event('input'));
            await nextTick();
        }

        async function escape(): Promise<void> {
            keydown(document.activeElement ?? document.body, 'Escape');
            await settle();
        }

        function menuOpen(): boolean {
            return document.body.querySelector('[data-slot=data-table-filter-menu]') !== null;
        }

        it('keeps a typed but unapplied value when the menu closes with Escape and reopens', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            nameInput().focus();
            await type('ch');
            await escape();
            expect(menuOpen()).toBe(false);
            expect(wrapper.findAll('tbody tr')).toHaveLength(5);
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(nameInput().value).toBe('ch');
            wrapper.unmount();
        });

        it('drops unapplied drafts when the global filter changes, as a filters prop change re-copies them', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            nameInput().focus();
            await type('ch');
            await escape();
            await wrapper.setProps({ globalFilter: 'e' });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(nameInput().value).toBe('');
            wrapper.unmount();
        });

        it('applies the unapplied draft of another column together with the column whose Apply is pressed', async () => {
            const wrapper = make({ paginator: false }, {}, { attachTo: document.body });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            nameInput().focus();
            await type('c');
            await escape();
            await wrapper.get('[aria-label="Filter Price"]').trigger('click');
            nameInput().focus();
            await type('1');
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
            await nextTick();
            // Price > 1 alone keeps every row; the Name draft "c" narrows it to cherry.
            expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['cherry']);
            expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBe('true');
            wrapper.unmount();
        });

        it('keeps the operator and blank rules of an all-blank Apply for reopening, while filtering nothing', async () => {
            const ruleColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'and' } } })]);
            const wrapper = mount(DataTable<Product>, { props: { columns: ruleColumns, data: products, rowKey: 'id' }, attachTo: document.body });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            await pick(comboboxes('Match operator')[0]!, 'Match Any');
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')!.click();
            await nextTick();
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
            await nextTick();
            expect(wrapper.findAll('tbody tr')).toHaveLength(5);
            expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBeUndefined();
            // A global search re-copies the drafts from the applied model, which still holds both rules.
            await wrapper.setProps({ globalFilter: 'a' });
            await wrapper.setProps({ globalFilter: '' });
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            expect(comboboxes('Match operator')[0]!.textContent).toContain('Match Any');
            expect(document.body.querySelectorAll('[data-slot=data-table-filter-rule]')).toHaveLength(2);
            wrapper.unmount();
        });
    });

    // PrimeVue's ColumnFilter swaps FilterIcon for FilterFillIcon when hasFilter(), which reads the applied first rule.
    describe('filter icon', () => {
        const ruleColumns = helper.columns([helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text', operator: 'and' } } })]);

        function icon(wrapper: ReturnType<typeof mount>): Element {
            return wrapper.get('[aria-label="Filter Name"] svg').element;
        }

        async function applyRules(wrapper: ReturnType<typeof mount>, values: string[]): Promise<void> {
            await wrapper.get('[aria-label="Filter Name"]').trigger('click');
            if (document.body.querySelectorAll('[data-slot=data-table-filter-rule]').length < values.length) {
                document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-add-rule]')!.click();
                await nextTick();
            }
            const inputs = Array.from(document.body.querySelectorAll<HTMLInputElement>('[data-slot=data-table-filter-value]'));
            for (const [index, value] of values.entries()) {
                inputs[index]!.value = value;
                inputs[index]!.dispatchEvent(new Event('input'));
            }
            await nextTick();
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
            await nextTick();
        }

        it('shows the outline funnel until a filter applies, then the filled funnel', async () => {
            const wrapper = mount(DataTable<Product>, { props: { columns: ruleColumns, data: products, rowKey: 'id' }, attachTo: document.body });
            expect(icon(wrapper).getAttribute('class')).not.toContain('fill-current');
            await applyRules(wrapper, ['ba']);
            expect(icon(wrapper).getAttribute('class')).toContain('fill-current');
            wrapper.unmount();
        });

        it('lights from the first rule only, counting a whitespace-only first rule as blank', async () => {
            const wrapper = mount(DataTable<Product>, { props: { columns: ruleColumns, data: products, rowKey: 'id' }, attachTo: document.body });
            await applyRules(wrapper, ['', 'ch']);
            expect(wrapper.findAll('tbody tr').map((r) => r.text())).toEqual(['cherry']);
            expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBeUndefined();
            expect(icon(wrapper).getAttribute('class')).not.toContain('fill-current');
            await applyRules(wrapper, ['  ', 'ch']);
            expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBeUndefined();
            await applyRules(wrapper, ['ch', '']);
            expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBe('true');
            wrapper.unmount();
        });
    });

    // TableDoc's initFilters1 starts Activity on an applied [0, 100] between filter and its Clear button restores it.
    describe('initial filters', () => {
        const rangeColumns = helper.columns([
            helper.accessor('name', { header: 'Name', meta: { filter: { type: 'text' } } }),
            helper.accessor('price', { header: 'Price', meta: { filter: { type: 'custom', matchModes: ['between'], showMatchModes: false } } })
        ]);
        const initialFilters = [{ id: 'price', value: { matchMode: 'between' as const, value: [3, 5] } }];

        function mountRange() {
            return mount(DataTable<Product>, {
                props: { columns: rangeColumns, data: products, rowKey: 'id', initialFilters },
                slots: { 'filter-price': `<template #filter-price="{ value }"><output data-testid="range">{{ JSON.stringify(value) }}</output></template>` },
                attachTo: document.body
            });
        }

        function names(wrapper: ReturnType<typeof mountRange>): string[] {
            return wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text());
        }

        it('applies the initial filter on first paint, lights its icon and shows it in the menu', async () => {
            const wrapper = mountRange();
            expect(names(wrapper)).toEqual(['banana', 'apple', 'elder']);
            expect(wrapper.get('[aria-label="Filter Price"]').attributes('data-active')).toBe('true');
            await wrapper.get('[aria-label="Filter Price"]').trigger('click');
            expect(document.body.querySelector('[data-testid=range]')!.textContent).toBe('[3,5]');
            wrapper.unmount();
        });

        it('empties the filter from its menu Clear, and clearFilters restores the initial filter', async () => {
            const wrapper = mountRange();
            await wrapper.get('[aria-label="Filter Price"]').trigger('click');
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-clear]')!.click();
            await nextTick();
            expect(names(wrapper)).toHaveLength(5);
            expect(wrapper.get('[aria-label="Filter Price"]').attributes('data-active')).toBeUndefined();
            (wrapper.vm as unknown as Exposed).clearFilters();
            await nextTick();
            expect(names(wrapper)).toEqual(['banana', 'apple', 'elder']);
            expect(wrapper.get('[aria-label="Filter Price"]').attributes('data-active')).toBe('true');
            wrapper.unmount();
        });
    });

    it('replaces a column menu Clear and Apply through filter-clear and filter-apply slots', async () => {
        const wrapper = mount(DataTable<Product>, {
            props: { columns, data: products, rowKey: 'id' },
            slots: {
                'filter-clear-name': `<template #filter-clear-name="{ clear }"><button data-testid="my-clear" @click="clear()">x</button></template>`,
                'filter-apply-name': `<template #filter-apply-name="{ apply }"><button data-testid="my-apply" @click="apply()">ok</button></template>`
            },
            attachTo: document.body
        });
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        expect(document.body.querySelector('[data-slot=data-table-filter-apply]')).toBeNull();
        const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
        input.value = 'ch';
        input.dispatchEvent(new Event('input'));
        await nextTick();
        document.body.querySelector<HTMLButtonElement>('[data-testid=my-apply]')!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['cherry']);
        // The clear slot's callback is PrimeVue's clearFilter: every row comes back and the icon goes out.
        await wrapper.get('[aria-label="Filter Name"]').trigger('click');
        document.body.querySelector<HTMLButtonElement>('[data-testid=my-clear]')!.click();
        await nextTick();
        expect(wrapper.findAll('tbody tr')).toHaveLength(5);
        expect(wrapper.get('[aria-label="Filter Name"]').attributes('data-active')).toBeUndefined();
        wrapper.unmount();
    });

    it('sorts by an initialSorting column whose meta hides the sort control', () => {
        const hidden = helper.columns([helper.accessor('name', { header: 'Name', meta: { sortable: false } }), helper.accessor('price', { header: 'Price', enableSorting: false })]);
        const wrapper = mount(DataTable<Product>, { props: { columns: hidden, data: products, rowKey: 'id', initialSorting: [{ id: 'name', desc: false }] } });
        expect(wrapper.find('[data-slot=data-table-sort]').exists()).toBe(false);
        expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['apple', 'banana', 'cherry', 'date', 'elder']);
    });

    it('keeps the sort control of other columns beside one whose meta hides it', async () => {
        const mixed = helper.columns([helper.accessor('name', { header: 'Name', meta: { sortable: false } }), helper.accessor('price', { header: 'Price' })]);
        const wrapper = mount(DataTable<Product>, { props: { columns: mixed, data: products, rowKey: 'id' } });
        const [name, price] = wrapper.findAll('thead th');
        expect(name!.find('[data-slot=data-table-sort]').exists()).toBe(false);
        expect(name!.attributes('aria-sort')).toBeUndefined();
        expect(name!.attributes('tabindex')).toBeUndefined();
        expect(price!.find('[data-slot=data-table-sort]').exists()).toBe(true);
        expect(price!.attributes('tabindex')).toBe('0');
        await name!.trigger('click');
        expect(price!.attributes('aria-sort')).toBe('none');
        await price!.trigger('click');
        expect(price!.attributes('aria-sort')).toBe('ascending');
        expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[1]!.text())).toEqual(['2', '3', '4', '5', '9']);
    });

    describe('PrimeVue filter semantics', () => {
        interface Place extends Record<string, unknown> {
            id: string;
            city: string | null;
            rank: number;
        }
        const placeHelper = createColumns<Place>();
        const placeColumns = placeHelper.columns([
            placeHelper.accessor('city', { header: 'City', meta: { filter: { type: 'text', operator: 'and', defaultMatchMode: 'notEquals' } } }),
            placeHelper.accessor('rank', { header: 'Rank', meta: { filter: { type: 'numeric', operator: 'and', defaultMatchMode: 'notEquals' } } })
        ]);
        const places: Place[] = [
            { id: '1', city: 'Montréal', rank: 1 },
            { id: '2', city: 'Paris', rank: 2 },
            { id: '3', city: null, rank: 3 }
        ];

        function mountPlaces(extra: Record<string, unknown> = {}) {
            return mount(DataTable<Place>, { props: { columns: placeColumns, data: places, rowKey: 'id', ...extra }, attachTo: document.body });
        }

        async function typeThenDelete(wrapper: ReturnType<typeof mountPlaces>, label: string): Promise<void> {
            await wrapper.get(`[aria-label="Filter ${label}"]`).trigger('click');
            const input = document.body.querySelector<HTMLInputElement>('[data-slot=data-table-filter-value]')!;
            for (const value of ['4', '']) {
                input.value = value;
                input.dispatchEvent(new Event('input'));
                await nextTick();
            }
            document.body.querySelector<HTMLButtonElement>('[data-slot=data-table-filter-apply]')!.click();
            await nextTick();
        }

        it('folds accents in the global search and skips a null cell', async () => {
            const wrapper = mountPlaces({ globalFilter: 'montreal' });
            await nextTick();
            expect(wrapper.findAll('tbody tr').map((r) => r.findAll('td')[0]!.text())).toEqual(['Montréal']);
            wrapper.unmount();
        });

        // InputText leaves '' after typing and deleting, which PrimeVue keeps as an active notEquals filter.
        it('empties the table after typing then deleting a text filter under Not equals', async () => {
            const wrapper = mountPlaces();
            await typeThenDelete(wrapper, 'City');
            expect(wrapper.findAll('tbody tr[data-depth]')).toHaveLength(0);
            wrapper.unmount();
        });

        // InputNumber yields null on delete, and a null constraint is dropped, so the table stays whole.
        it('keeps every row after typing then deleting a numeric filter under Not equals', async () => {
            const wrapper = mountPlaces();
            await typeThenDelete(wrapper, 'Rank');
            expect(wrapper.findAll('tbody tr[data-depth]')).toHaveLength(3);
            wrapper.unmount();
        });
    });

    // PrimeVue resets to the first page on Apply and on a sort, and otherwise only clamps when the page is gone.
    describe('page position', () => {
        it('stays on the page while the global search keeps it, and moves to the last page only when it is gone', async () => {
            const wrapper = make();
            await wrapper.get('[aria-label="Page 2"]').trigger('click');
            expect(report(wrapper)).toBe('Showing 3 to 4 of 5 entries');
            // apple, cherry, date and elder hold an e: two pages, so page 2 survives.
            await wrapper.setProps({ globalFilter: 'e' });
            expect(report(wrapper)).toBe('Showing 3 to 4 of 4 entries');
            // Only elder is left, so page 2 no longer exists.
            await wrapper.setProps({ globalFilter: 'el' });
            await nextTick();
            expect(report(wrapper)).toBe('Showing 1 to 1 of 1 entries');
        });

        it('keeps the page when the search finds nothing, as PrimeVue clamps only for a non-zero count', async () => {
            const wrapper = make();
            await wrapper.get('[aria-label="Page 3"]').trigger('click');
            await wrapper.setProps({ globalFilter: 'zzz' });
            await nextTick();
            await wrapper.setProps({ globalFilter: '' });
            await nextTick();
            expect(report(wrapper)).toBe('Showing 5 to 5 of 5 entries');
        });

        it('keeps the page when the data changes', async () => {
            const wrapper = make();
            await wrapper.get('[aria-label="Page 2"]').trigger('click');
            await wrapper.setProps({ data: products.slice(1) });
            await nextTick();
            expect(report(wrapper)).toBe('Showing 3 to 4 of 4 entries');
        });

        it('keeps the page when the parent clears every filter', async () => {
            const wrapper = make({ globalFilter: 'e' });
            await nextTick();
            await wrapper.get('[aria-label="Page 2"]').trigger('click');
            (wrapper.vm as unknown as Exposed).clearFilters();
            await nextTick();
            expect(report(wrapper)).toBe('Showing 3 to 4 of 5 entries');
        });

        it('returns to the first page on a sort', async () => {
            const wrapper = make();
            await wrapper.get('[aria-label="Page 2"]').trigger('click');
            await wrapper.findAll('[data-slot=data-table-sort]')[0]!.trigger('click');
            expect(report(wrapper)).toBe('Showing 1 to 2 of 5 entries');
        });

        it('returns to the first page on Apply and on Clear in a filter menu', async () => {
            const wrapper = make({}, {}, { attachTo: document.body });
            for (const button of ['apply', 'clear']) {
                await wrapper.get('[aria-label="Page 2"]').trigger('click');
                await wrapper.get('[aria-label="Filter Name"]').trigger('click');
                document.body.querySelector<HTMLButtonElement>(`[data-slot=data-table-filter-${button}]`)!.click();
                await nextTick();
                expect(report(wrapper)).toBe('Showing 1 to 2 of 5 entries');
            }
            wrapper.unmount();
        });
    });
});
