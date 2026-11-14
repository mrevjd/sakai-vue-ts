import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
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

    it('resets to the first page when rows changes', async () => {
        const wrapper = mount(DataView<Item>, { props: { value: items, paginator: true, rows: 2 }, slots });
        await wrapper.get('[aria-label="Next page"]').trigger('click');
        await wrapper.setProps({ rows: 10 });
        expect(wrapper.findAll('[data-testid=list] li').map((li) => li.text())).toEqual(['Bamboo Watch', 'Black Watch', 'Blue Band']);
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
});
