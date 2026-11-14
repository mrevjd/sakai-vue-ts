import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { createColumns, DataTable } from './index';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
    price: number;
}

const helper = createColumns<Item>();
const columns = helper.columns([helper.accessor('name', { header: 'Name' }), helper.accessor('price', { header: 'Price' })]);
const items: Item[] = [
    { id: '1', name: 'apple', price: 3 },
    { id: '2', name: 'banana', price: 9 },
    { id: '3', name: 'cherry', price: 1 },
    { id: '4', name: 'date', price: 5 }
];

afterEach(unmountTracked);

// A page binds v-model:selection, so each emit comes back as the selection prop, as PrimeVue's handlers read it.
function make(props: Record<string, unknown> = {}, initial: Item[] = []) {
    const selection = ref<Item[]>(initial);
    const emits: Item[][] = [];
    const data = ref<Item[]>((props.data as Item[] | undefined) ?? items);
    const Host = defineComponent({
        setup: () => () =>
            h(DataTable<Item>, {
                columns,
                rowKey: 'id',
                selectable: true,
                ...props,
                data: data.value,
                selection: selection.value,
                'onUpdate:selection': (value: Item[]) => {
                    emits.push(value);
                    selection.value = value;
                }
            })
    });
    const wrapper = tracked(mount(Host));
    const names = () => selection.value.map((item) => item.name);
    async function toggle(name: string): Promise<void> {
        const row = wrapper.findAll('tbody tr').find((tr) => tr.text().includes(name))!;
        await row.get('[aria-label="Select row"]').trigger('click');
        await nextTick();
    }
    async function toggleAll(): Promise<void> {
        await wrapper.get('[aria-label="Select all rows"]').trigger('click');
        await nextTick();
    }
    return { selection, data, emits, names, toggle, toggleAll };
}

// PrimeVue's toggleRowWithCheckbox appends a checked row to the selection prop and filters an unchecked one out of it;
// toggleRowsWithCheckbox replaces it with processedData (the filtered and sorted rows) or empties it.
describe('DataTable multiple selection order', () => {
    it('holds checked rows in the order they were checked', async () => {
        const { toggle, names } = make();
        await toggle('cherry');
        await toggle('apple');
        await toggle('date');
        expect(names()).toEqual(['cherry', 'apple', 'date']);
    });

    it('drops an unchecked row and keeps the others where they were', async () => {
        const { toggle, names } = make();
        await toggle('date');
        await toggle('apple');
        await toggle('cherry');
        await toggle('apple');
        expect(names()).toEqual(['date', 'cherry']);
    });

    it('keeps the order of a selection the page set, and appends to it', async () => {
        const { emits, toggle, names } = make({}, [items[2]!, items[0]!]);
        await nextTick();
        expect(names()).toEqual(['cherry', 'apple']);
        expect(emits).toEqual([]);
        await toggle('banana');
        expect(names()).toEqual(['cherry', 'apple', 'banana']);
    });

    it('replaces the selection with the sorted rows on select all, and empties it on unselect all', async () => {
        const { toggle, toggleAll, names } = make({ initialSorting: [{ id: 'price', desc: true }] });
        await toggle('cherry');
        await toggleAll();
        expect(names()).toEqual(['banana', 'date', 'apple', 'cherry']);
        await toggleAll();
        expect(names()).toEqual([]);
    });

    it('selects only the filtered rows on select all, dropping a selected row the filter hides', async () => {
        const { toggleAll, names } = make({ globalFilter: 'a', initialSorting: [{ id: 'price', desc: false }] }, [items[2]!]);
        await nextTick();
        expect(names()).toEqual(['cherry']);
        await toggleAll();
        expect(names()).toEqual(['apple', 'date', 'banana']);
    });

    // The selection prop is the page's array: a row the table no longer shows stays in it until the page drops it.
    it('keeps a selected row that left the data when another row is checked', async () => {
        const { toggle, names, data } = make({}, [items[1]!]);
        await nextTick();
        data.value = items.filter((item) => item.id !== '2');
        await nextTick();
        await toggle('apple');
        expect(names()).toEqual(['banana', 'apple']);
    });
});
