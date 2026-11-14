import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { createColumns, DataTable } from './index';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
    price: number;
    stock: { count: number };
    note?: string;
}

const helper = createColumns<Item>();
const columns = helper.columns([
    helper.accessor('name', { header: 'Name', cell: (ctx) => ctx.getValue().toUpperCase() }),
    helper.display({ id: 'image', header: 'Image', cell: () => h('img') }),
    helper.accessor('price', { header: 'Price', cell: (ctx) => `$${ctx.getValue()}` }),
    helper.accessor((row) => row.stock.count, { id: 'count', header: () => h('b', 'Count') }),
    helper.accessor('note', { header: 'Note', meta: { exportable: false } }),
    helper.accessor('id', { header: 'Id', meta: { exportHeader: 'Identifier' } })
]);

const items: Item[] = [
    { id: '1', name: 'banana', price: 3, stock: { count: 7 }, note: 'n1' },
    { id: '2', name: 'apple', price: 5, stock: { count: 1 } },
    { id: '3', name: 'cherry', price: 2, stock: { count: 4 } },
    { id: '4', name: 'avocado', price: 9, stock: { count: 0 } }
];

type Exposed = { exportCSV: (options?: { selectionOnly?: boolean }) => void };

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let blobs: Blob[];
let downloads: string[];

beforeEach(() => {
    blobs = [];
    downloads = [];
    URL.createObjectURL = ((blob: Blob) => {
        blobs.push(blob);
        return 'blob:csv';
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = (() => undefined) as typeof URL.revokeObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
    });
});

afterEach(() => {
    unmountTracked();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.restoreAllMocks();
});

function make(extra: Record<string, unknown> = {}) {
    return tracked(mount(DataTable<Item>, { props: { columns, data: items, rowKey: 'id', paginator: true, pageSize: 2, ...extra } }));
}

async function exported(): Promise<string> {
    expect(blobs).toHaveLength(1);
    // ignoreBOM keeps the byte order mark in the text, where the default decoder would swallow it.
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blobs[0]!.arrayBuffer());
    expect(text.charCodeAt(0)).toBe(0xfeff);
    return text.slice(1);
}

describe('DataTable exportCSV', () => {
    // PrimeVue exports the columns with a field and exportable not false, under exportHeader, header or field, with each
    // row's raw field data rather than its body template.
    it('exports every accessor column with its raw values to download.csv, skipping display and unexportable columns', async () => {
        const wrapper = make({ selectable: true });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(downloads).toEqual(['download.csv']);
        expect(await exported()).toBe('"Name","Price","count","Identifier"\n"banana","3","7","1"\n"apple","5","1","2"\n"cherry","2","4","3"\n"avocado","9","0","4"\n');
    });

    it('exports the filtered and sorted rows of every page, not only the page shown', async () => {
        const wrapper = make({ globalFilter: 'a', initialSorting: [{ id: 'price', desc: true }] });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name","Price","count","Identifier"\n"avocado","9","0","4"\n"apple","5","1","2"\n"banana","3","7","1"\n');
    });

    it('names the file from exportFilename', () => {
        const wrapper = make({ exportFilename: 'products' });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(downloads).toEqual(['products.csv']);
    });

    it('exports only the selection with selectionOnly', async () => {
        const wrapper = make({ selectable: true, selection: [items[2], items[0]] });
        (wrapper.vm as unknown as Exposed).exportCSV({ selectionOnly: true });
        expect(await exported()).toBe('"Name","Price","count","Identifier"\n"cherry","2","4","3"\n"banana","3","7","1"\n');
    });

    it('keeps the formula guard on exported cells', async () => {
        const wrapper = make({ data: [{ id: '9', name: '=cmd()', price: -1, stock: { count: 1 } }] });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name","Price","count","Identifier"\n"\'=cmd()","-1","1","9"\n');
    });
});
