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

    // PrimeVue's header falls back to the field: a dotted path names the column by that path and resolves the nested
    // value; a function field's own text is not a name, so the column id stands in.
    it('names a dotted field and a function field with no header by field and id, with their values', async () => {
        const nested = helper.columns([helper.accessor('stock.count', {}), helper.accessor((row) => row.price * 2, { id: 'double' })]);
        const wrapper = make({ columns: nested, paginator: false });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"stock.count","double"\n"7","6"\n"1","10"\n"4","4"\n"0","18"\n');
    });

    it('joins headers, cells and footers with csvSeparator', async () => {
        const wrapper = make({ csvSeparator: ';', data: [items[0]] });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name";"Price";"count";"Identifier"\n"banana";"3";"7";"1"\n');
    });

    // PrimeVue calls exportFunction({ data, field }) for each non-null cell and writes what it returns.
    it('passes each non-null cell to exportFunction with its field and writes the result', async () => {
        const calls: { data: unknown; field: unknown }[] = [];
        const exportFunction = (options: { data: unknown; field: unknown }) => {
            calls.push(options);
            return options.field === 'price' ? `$${options.data as number}` : options.data;
        };
        const wrapper = make({ exportFunction, data: [{ id: '1', name: 'banana', price: -3, stock: { count: 7 } }] });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name","Price","count","Identifier"\n"banana","$-3","7","1"\n');
        expect(calls.map((call) => call.data)).toEqual(['banana', -3, 7, '1']);
        expect(calls[0]!.field).toBe('name');
        expect(typeof calls[2]!.field).toBe('function');
    });

    it('does not call exportFunction for a null cell, and guards a formula it returns', async () => {
        const seen: unknown[] = [];
        const exportFunction = ({ data }: { data: unknown }) => {
            seen.push(data);
            return `=${String(data)}`;
        };
        const columns2 = helper.columns([helper.accessor('name', { header: 'Name' }), helper.accessor('note', { header: 'Note' })]);
        const wrapper = make({ columns: columns2, exportFunction, data: [{ id: '1', name: 'x', price: 1, stock: { count: 1 } }] });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name","Note"\n"\'=x",""\n');
        expect(seen).toEqual(['x']);
    });

    // generateCSV's footer loop takes every column with exportFooter and exportable not false, field or not.
    it('writes the exportFooter row after the body, from field and display columns alike', async () => {
        const withFooters = helper.columns([
            helper.accessor('name', { header: 'Name', meta: { exportFooter: 'Total' } }),
            helper.display({ id: 'image', header: 'Image', meta: { exportFooter: 'Images' } }),
            helper.accessor('price', { header: 'Price', meta: { exportFooter: '14' } }),
            helper.accessor('note', { header: 'Note', meta: { exportable: false, exportFooter: 'hidden' } })
        ]);
        const wrapper = make({ columns: withFooters, data: [items[0]], csvSeparator: ';' });
        (wrapper.vm as unknown as Exposed).exportCSV();
        expect(await exported()).toBe('"Name";"Price"\n"banana";"3"\n"Total";"Images";"14"');
    });
});
