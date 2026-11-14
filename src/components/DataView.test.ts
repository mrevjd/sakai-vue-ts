import { mount } from '@vue/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import DataView from './DataView.vue';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
    price: number;
}

const items: Item[] = [
    { id: '1', name: 'Bamboo Watch', price: 65 },
    { id: '2', name: 'Black Watch', price: 72 },
    { id: '3', name: 'Blue Band', price: 79 }
];

const slots = {
    list: `<template #list="{ items }"><ul data-testid="list"><li v-for="item in items" :key="item.id">{{ item.name }}</li></ul></template>`,
    grid: `<template #grid="{ items }"><div data-testid="grid">{{ items.length }}</div></template>`,
    header: `<template #header><div data-testid="header">Products</div></template>`
};

describe('DataView', () => {
    it('renders the list slot by default and the grid slot when layout is grid', async () => {
        const wrapper = mount(DataView<Item>, { props: { value: items }, slots });
        expect(wrapper.get('[data-testid=header]').text()).toBe('Products');
        expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Bamboo Watch', 'Black Watch', 'Blue Band']);
        await wrapper.setProps({ layout: 'grid' });
        expect(wrapper.get('[data-testid=grid]').text()).toBe('3');
    });

    it('sorts by sortField and sortOrder', () => {
        const wrapper = mount(DataView<Item>, { props: { value: items, sortField: 'price', sortOrder: -1 }, slots });
        expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Blue Band', 'Black Watch', 'Bamboo Watch']);
    });

    it('paginates and moves pages through the paginator', async () => {
        const wrapper = mount(DataView<Item>, { props: { value: items, paginator: true, rows: 2 }, slots });
        expect(wrapper.findAll('[data-testid=list] li')).toHaveLength(2);
        expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Bamboo Watch', 'Black Watch']);
        await wrapper.get('[aria-label="Next page"]').trigger('click');
        expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Blue Band']);
    });

    it('falls back to the default page size when rows is zero', () => {
        const wrapper = mount(DataView<Item>, { props: { value: items, paginator: true, rows: 0 }, slots });
        expect(wrapper.findAll('[data-testid=list] li')).toHaveLength(3);
        expect(wrapper.find('[aria-label="Page 1"]').exists()).toBe(true);
        expect(wrapper.find('[aria-label="Page 2"]').exists()).toBe(false);
    });

    it('shows no page report and no rows-per-page select unless asked, as PrimeVue does', () => {
        const wrapper = mount(DataView<Item>, { props: { value: items, paginator: true, rows: 2 }, slots });
        expect(wrapper.find('[data-testid=data-table-report]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
    });

    it('renders the empty slot with no items', () => {
        const wrapper = mount(DataView<Item>, { props: { value: [] }, slots: { ...slots, empty: 'Nothing to show' } });
        expect(wrapper.text()).toContain('Nothing to show');
    });

    describe('empty state (B24)', () => {
        it("shows PrimeVue's default empty message", () => {
            const wrapper = mount(DataView<Item>, { props: { value: [] }, slots });
            expect(wrapper.text()).toContain('No available options');
        });

        it('passes the layout to the empty slot', () => {
            const wrapper = mount(DataView<Item>, { props: { value: [], layout: 'grid' }, slots: { empty: `<template #empty="{ layout }">Empty {{ layout }}</template>` } });
            expect(wrapper.text()).toContain('Empty grid');
        });

        it('treats a null or undefined value as empty instead of throwing', () => {
            for (const value of [null, undefined]) {
                const wrapper = mount(DataView<Item>, { props: { value, paginator: true, sortField: 'name', sortOrder: 1 }, slots });
                expect(wrapper.text()).toContain('No available options');
                expect(wrapper.find('[data-testid=list]').exists()).toBe(false);
            }
        });
    });

    describe('sorting (B25)', () => {
        const ids = (wrapper: { findAll: (selector: string) => { text: () => string }[] }): string[] => wrapper.findAll('[data-testid=list] li').map((li) => li.text());
        const listSlot = { list: `<template #list="{ items }"><ul data-testid="list"><li v-for="item in items" :key="item.id">{{ item.id }}</li></ul></template>` };

        it('collates numerically, so item2 sorts before item10', () => {
            const value: Record<string, unknown>[] = [
                { id: 'item10', name: 'item10' },
                { id: 'item2', name: 'item2' },
                { id: 'item1', name: 'item1' }
            ];
            const wrapper = mount(DataView<Record<string, unknown>>, { props: { value, sortField: 'name', sortOrder: 1 }, slots: listSlot });
            expect(ids(wrapper)).toEqual(['item1', 'item2', 'item10']);
        });

        it('sorts empty values last in both directions', async () => {
            const value: Record<string, unknown>[] = [{ id: 'b', name: 'b' }, { id: 'null', name: null }, { id: 'a', name: 'a' }, { id: 'blank', name: '' }, { id: 'none' }];
            const wrapper = mount(DataView<Record<string, unknown>>, { props: { value, sortField: 'name', sortOrder: 1 }, slots: listSlot });
            expect(ids(wrapper)).toEqual(['a', 'b', 'null', 'blank', 'none']);
            await wrapper.setProps({ sortOrder: -1 });
            expect(ids(wrapper)).toEqual(['b', 'a', 'null', 'blank', 'none']);
        });

        it('resolves a dotted sortField path', () => {
            const value: Record<string, unknown>[] = [
                { id: 'x', category: { name: 'Fitness' } },
                { id: 'y', category: { name: 'Accessories' } },
                { id: 'z', category: { name: 'Clothing' } }
            ];
            const wrapper = mount(DataView<Record<string, unknown>>, { props: { value, sortField: 'category.name', sortOrder: 1 }, slots: listSlot });
            expect(ids(wrapper)).toEqual(['y', 'z', 'x']);
        });

        it('accepts a function sortField', () => {
            const wrapper = mount(DataView<Item>, { props: { value: items, sortField: (item: Item) => -item.price, sortOrder: 1 }, slots: listSlot });
            expect(ids(wrapper)).toEqual(['3', '2', '1']);
        });
    });

    const five: Item[] = ['1', '2', '3', '4', '5'].map((id) => ({ id, name: `Item ${id}`, price: Number(id) }));
    const idSlot = { list: `<template #list="{ items }"><ul data-testid="list"><li v-for="item in items" :key="item.id">{{ item.id }}</li></ul></template>` };
    const shown = (wrapper: { findAll: (selector: string) => { text: () => string }[] }): string[] => wrapper.findAll('[data-testid=list] li').map((li) => li.text());

    describe('page offset (B26)', () => {
        it('keeps the page when the list is replaced', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2 }, slots: idSlot });
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            expect(shown(wrapper)).toEqual(['3', '4']);
            await wrapper.setProps({ value: five.map((item) => ({ ...item, id: `new${item.id}` })) });
            expect(shown(wrapper)).toEqual(['new3', 'new4']);
        });

        it('copies a new rows value without going back to the first page', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2 }, slots: idSlot });
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            await wrapper.setProps({ rows: 10 });
            // PrimeVue keeps first at 2, so the slice starts at the third record.
            expect(shown(wrapper)).toEqual(['3', '4', '5']);
        });

        it('moves to the last page when the new list ends before the current page', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2 }, slots: idSlot });
            await wrapper.get('[aria-label="Last page"]').trigger('click');
            expect(shown(wrapper)).toEqual(['5']);
            await wrapper.setProps({ value: five.slice(0, 3) });
            expect(shown(wrapper)).toEqual(['3']);
            expect(wrapper.emitted('update:first')!.at(-1)).toEqual([2]);
        });

        it('keeps the offset when the list empties, as PrimeVue does not clamp to zero records', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2 }, slots: idSlot });
            await wrapper.get('[aria-label="Last page"]').trigger('click');
            await wrapper.setProps({ value: [] });
            expect(wrapper.text()).toContain('No available options');
            await wrapper.setProps({ value: five });
            expect(shown(wrapper)).toEqual(['5']);
        });
    });

    describe('PrimeVue DataView options (B27)', () => {
        // jsdom lacks pointer capture, which Reka's Select trigger calls.
        const proto = Element.prototype as Partial<Pick<Element, 'hasPointerCapture' | 'releasePointerCapture'>>;
        const stubbed = !proto.hasPointerCapture;
        beforeAll(() => {
            if (!stubbed) return;
            proto.hasPointerCapture = () => false;
            proto.releasePointerCapture = () => undefined;
        });
        afterAll(() => {
            if (!stubbed) return;
            delete proto.hasPointerCapture;
            delete proto.releasePointerCapture;
        });

        // The order of the paginators and the content region among the root's children.
        const regions = (wrapper: ReturnType<typeof mount>): string[] => Array.from(wrapper.get('[data-slot=data-view]').element.children).map((child) => child.getAttribute('data-slot') ?? 'other');

        it('leaves the order alone when only sortField is set, as sortOrder defaults to null', () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, sortField: (item: Item) => -item.price }, slots: idSlot });
            expect(shown(wrapper)).toEqual(['1', '2', '3', '4', '5']);
        });

        it('goes back to the first page when the sort changes', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2, sortField: 'price', sortOrder: 1 }, slots: idSlot });
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            await wrapper.setProps({ sortOrder: -1 });
            expect(shown(wrapper)).toEqual(['5', '4']);
            expect(wrapper.emitted('update:first')!.at(-1)).toEqual([0]);
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            await wrapper.setProps({ sortField: 'id' });
            expect(wrapper.emitted('update:first')!.at(-1)).toEqual([0]);
        });

        it('places the paginator at the bottom, the top or both', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2 }, slots: idSlot });
            expect(regions(wrapper)).toEqual(['data-view-content', 'paginator']);
            await wrapper.setProps({ paginatorPosition: 'top' });
            expect(regions(wrapper)).toEqual(['paginator', 'data-view-content']);
            await wrapper.setProps({ paginatorPosition: 'both' });
            expect(regions(wrapper)).toEqual(['paginator', 'data-view-content', 'paginator']);
        });

        it('hides the paginator for a single page when alwaysShowPaginator is false', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five.slice(0, 2), paginator: true, rows: 2, alwaysShowPaginator: false }, slots: idSlot });
            expect(wrapper.find('[data-slot=paginator]').exists()).toBe(false);
            await wrapper.setProps({ value: five });
            expect(wrapper.find('[data-slot=paginator]').exists()).toBe(true);
        });

        it('passes paginatorTemplate, currentPageReportTemplate and pageLinkSize to the paginator', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 1, paginatorTemplate: 'PageLinks CurrentPageReport', pageLinkSize: 2 }, slots: idSlot });
            expect(wrapper.findAll('[aria-label^="Page "]').map((link) => link.text())).toEqual(['1', '2']);
            expect(wrapper.find('[aria-label="Next page"]').exists()).toBe(false);
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('(1 of 5)');
            await wrapper.setProps({ currentPageReportTemplate: '{first} to {last} of {totalRecords}' });
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('1 to 1 of 5');
        });

        it('starts at the first offset, follows v-model:first and emits the page state', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2, first: 1 }, slots: idSlot });
            expect(shown(wrapper)).toEqual(['2', '3']);
            await wrapper.setProps({ first: 2 });
            expect(shown(wrapper)).toEqual(['3', '4']);
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            expect(shown(wrapper)).toEqual(['5']);
            expect(wrapper.emitted('update:first')).toEqual([[4]]);
            expect(wrapper.emitted('update:rows')).toEqual([[2]]);
            expect(wrapper.emitted('page')).toEqual([[{ page: 2, first: 4, rows: 2, pageCount: 3 }]]);
        });

        it('emits update:rows when the rows-per-page select changes', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2, rowsPerPageOptions: [1, 2, 5] }, slots: idSlot, attachTo: document.body });
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            const trigger = wrapper.get('[aria-label="Rows per page"]').element as HTMLElement;
            trigger.focus();
            trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
            const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role=listbox] [role=option]')).find((candidate) => candidate.textContent!.trim() === '1');
            option!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
            await nextTick();
            expect(wrapper.emitted('update:rows')!.at(-1)).toEqual([1]);
            expect(wrapper.emitted('page')!.at(-1)).toEqual([{ page: 2, first: 2, rows: 1, pageCount: 5 }]);
            expect(shown(wrapper)).toEqual(['3']);
            wrapper.unmount();
        });

        it('keeps a rows change that leaves the offset past the last page inside the paginator until the next page change', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2, first: 100, rowsPerPageOptions: [1, 2, 5] }, slots: idSlot, attachTo: document.body });
            const trigger = wrapper.get('[aria-label="Rows per page"]').element as HTMLElement;
            trigger.focus();
            trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
            const option = Array.from(document.body.querySelectorAll<HTMLElement>('[role=listbox] [role=option]')).find((candidate) => candidate.textContent!.trim() === '5');
            option!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
            await nextTick();
            // PrimeVue's Paginator takes the new rows but changePage rejects page 20 of 1, so DataView hears nothing.
            expect(wrapper.emitted('update:rows')).toBeUndefined();
            expect(wrapper.emitted('page')).toBeUndefined();
            expect(wrapper.findAll('[aria-label^="Page "]').map((link) => link.text())).toEqual(['1']);
            await wrapper.get('[aria-label="Page 1"]').trigger('click');
            expect(wrapper.emitted('update:rows')).toEqual([[5]]);
            expect(wrapper.emitted('update:first')).toEqual([[0]]);
            expect(shown(wrapper)).toEqual(['1', '2', '3', '4', '5']);
            wrapper.unmount();
        });

        it('pages lazily: shows the value as the current page and counts pages from totalRecords', async () => {
            const wrapper = mount(DataView<Item>, { props: { value: five.slice(0, 2), paginator: true, rows: 2, lazy: true, totalRecords: 6 }, slots: idSlot });
            expect(wrapper.findAll('[aria-label^="Page "]')).toHaveLength(3);
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            expect(wrapper.emitted('page')).toEqual([[{ page: 1, first: 2, rows: 2, pageCount: 3 }]]);
            await wrapper.setProps({ value: five.slice(2, 4) });
            expect(shown(wrapper)).toEqual(['3', '4']);
        });

        it('accepts dataKey as a prop rather than a stray attribute', () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, dataKey: 'id' }, slots: idSlot });
            expect(wrapper.get('[data-slot=data-view]').attributes('datakey')).toBeUndefined();
            expect(wrapper.get('[data-slot=data-view]').attributes('data-key')).toBeUndefined();
        });

        it('renders the paginatorstart and paginatorend slots in every paginator', () => {
            const wrapper = mount(DataView<Item>, {
                props: { value: five, paginator: true, rows: 2, paginatorPosition: 'both' },
                slots: { ...idSlot, paginatorstart: '<span data-testid="pstart">start</span>', paginatorend: '<span data-testid="pend">end</span>' }
            });
            expect(wrapper.findAll('[data-slot=paginator] [data-testid=pstart]')).toHaveLength(2);
            expect(wrapper.findAll('[data-slot=paginator] [data-testid=pend]')).toHaveLength(2);
        });

        it('replaces the paginator controls with the paginatorcontainer slot', async () => {
            const wrapper = mount(DataView<Item>, {
                props: { value: five, paginator: true, rows: 2 },
                slots: {
                    ...idSlot,
                    paginatorcontainer: `<template #paginatorcontainer="{ first, last, page, pageCount, totalRecords, nextPageCallback }">
                        <span data-testid="state">{{ first }}-{{ last }} {{ page }}/{{ pageCount }} {{ totalRecords }}</span>
                        <button data-testid="next" @click="nextPageCallback($event)">next</button>
                    </template>`
                }
            });
            expect(wrapper.find('[aria-label="Next page"]').exists()).toBe(false);
            expect(wrapper.get('[data-testid=state]').text()).toBe('1-2 0/3 5');
            await wrapper.get('[data-testid=next]').trigger('click');
            expect(shown(wrapper)).toEqual(['3', '4']);
            expect(wrapper.get('[data-testid=state]').text()).toBe('3-4 1/3 5');
        });

        it('renders the list, not the empty message, when the offset is past the records', () => {
            const wrapper = mount(DataView<Item>, { props: { value: five, paginator: true, rows: 2, first: 10 }, slots: idSlot });
            expect(wrapper.find('[data-testid=list]').exists()).toBe(true);
            expect(shown(wrapper)).toEqual([]);
            expect(wrapper.text()).not.toContain('No available options');
        });
    });
});
