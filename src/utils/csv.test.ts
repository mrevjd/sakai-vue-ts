import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadCsv, toCsv } from './csv';

const columns = [
    { key: 'name', header: 'Name' },
    { key: 'price', header: 'Price' }
];

describe('toCsv', () => {
    // PrimeVue's generateCSV opens every row with \n and adds one more \n where its footer loop starts.
    it('quotes the header and every cell, opens each row with LF and ends with LF', () => {
        expect(toCsv([{ name: 'Bamboo Watch', price: 65 }], columns)).toBe('"Name","Price"\n"Bamboo Watch","65"\n');
        expect(
            toCsv(
                [
                    { name: 'a', price: 1 },
                    { name: 'b', price: 2 }
                ],
                columns
            )
        ).toBe('"Name","Price"\n"a","1"\n"b","2"\n');
    });

    it('returns the header and the trailing LF when there are no rows', () => {
        expect(toCsv([], columns)).toBe('"Name","Price"\n');
    });

    it('doubles inner quotes and keeps commas and line breaks inside the quoted cell', () => {
        expect(toCsv([{ name: 'Black "Onyx", 2nd\nedition', price: 1 }], columns)).toBe('"Name","Price"\n"Black ""Onyx"", 2nd\nedition","1"\n');
    });

    it('quotes headers and doubles their inner quotes', () => {
        expect(toCsv([], [{ key: 'p', header: 'Price, "USD"' }])).toBe('"Price, ""USD"""\n');
    });

    it('neutralises strings that a spreadsheet would evaluate as formulas', () => {
        expect(toCsv([{ name: '=SUM(A1)', price: 1 }], columns)).toBe('"Name","Price"\n"\'=SUM(A1)","1"\n');
        expect(toCsv([{ name: '+1', price: 1 }], columns)).toBe('"Name","Price"\n"\'+1","1"\n');
        expect(toCsv([{ name: '-1', price: 1 }], columns)).toBe('"Name","Price"\n"\'-1","1"\n');
        expect(toCsv([{ name: '@cmd', price: 1 }], columns)).toBe('"Name","Price"\n"\'@cmd","1"\n');
        expect(toCsv([{ name: '\tcmd', price: 1 }], columns)).toBe('"Name","Price"\n"\'\tcmd","1"\n');
        expect(toCsv([{ name: '\rcmd', price: 1 }], columns)).toBe('"Name","Price"\n"\'\rcmd","1"\n');
    });

    it('neutralises a formula string that also needs its quotes doubled', () => {
        expect(toCsv([{ name: '=HYPERLINK("x")', price: 1 }], columns)).toBe('"Name","Price"\n"\'=HYPERLINK(""x"")","1"\n');
    });

    it('leaves negative numbers untouched', () => {
        expect(toCsv([{ name: 'x', price: -5 }], columns)).toBe('"Name","Price"\n"x","-5"\n');
    });

    it('renders null and undefined as empty quoted cells', () => {
        expect(toCsv([{ name: null, price: undefined }], columns)).toBe('"Name","Price"\n"",""\n');
    });

    // PrimeVue writes String(value), so a date and an array read as they print; a plain object would print as
    // "[object Object]", which loses the data, so it is written as JSON instead.
    it('renders dates and arrays as String() does and plain objects as JSON', () => {
        const when = new Date(Date.UTC(2026, 8, 12, 10, 0, 0));
        expect(toCsv([{ name: when, price: [1, 2] }], columns)).toBe(`"Name","Price"\n"${String(when)}","1,2"\n`);
        expect(toCsv([{ name: { a: 1 }, price: Object.assign(Object.create(null), { b: 2 }) }], columns)).toBe('"Name","Price"\n"{""a"":1}","{""b"":2}"\n');
    });

    it('neutralises a formula reached through an array or a custom toString', () => {
        expect(toCsv([{ name: ['=HYPERLINK("http://x")', 'y'], price: { toString: () => '@x' } }], columns)).toBe('"Name","Price"\n"\'=HYPERLINK(""http://x""),y","\'@x"\n');
    });

    it('leaves dates, negative bigints and booleans unguarded', () => {
        const when = new Date(Date.UTC(2026, 8, 12, 10, 0, 0));
        expect(toCsv([{ name: when, price: -5n }], columns)).toBe(`"Name","Price"\n"${String(when)}","-5"\n`);
        expect(toCsv([{ name: false, price: -0.5 }], columns)).toBe('"Name","Price"\n"false","-0.5"\n');
    });

    it('falls back to String() for an object JSON cannot write', () => {
        const cyclic: Record<string, unknown> = { a: 1 };
        cyclic.self = cyclic;
        expect(toCsv([{ name: cyclic, price: { big: 1n } }], columns)).toBe('"Name","Price"\n"[object Object]","[object Object]"\n');
    });

    it('still writes a cell for a null-prototype object JSON cannot write, which String() cannot convert either', () => {
        const cyclic = Object.create(null) as Record<string, unknown>;
        cyclic.self = cyclic;
        expect(toCsv([{ name: cyclic, price: 1 }], columns)).toBe('"Name","Price"\n"[object Object]","1"\n');
    });

    it('leaves headers unguarded, as they come from column definitions', () => {
        expect(toCsv([], [{ key: 'a', header: '=Total' }])).toBe('"=Total"\n');
    });

    it('joins cells with the separator, as csvSeparator does', () => {
        expect(toCsv([{ name: 'a;b', price: 1 }], columns, { separator: ';' })).toBe('"Name";"Price"\n"a;b";"1"\n');
    });

    // generateCSV's footer loop writes the footer cells after the \n that ends the body, with no \n after them.
    it('writes the footer row after the trailing LF, quoted and joined by the separator', () => {
        expect(toCsv([{ name: 'a', price: 1 }], columns, { separator: ';', footers: ['Total', 'Sum "x"'] })).toBe('"Name";"Price"\n"a";"1"\n"Total";"Sum ""x"""');
    });
});

describe('downloadCsv', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;

    afterEach(() => {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        vi.restoreAllMocks();
    });

    function stubDownload() {
        const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:csv');
        const revokeObjectURL = vi.fn();
        URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
        URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
        const downloads: string[] = [];
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            downloads.push(this.download);
        });
        return { createObjectURL, revokeObjectURL, click, downloads };
    }

    // @primeuix/utils exportCSV: an application/csv blob saved through a hidden download link.
    it('saves an application/csv blob under the given name through a link it removes, and revokes the URL later', () => {
        vi.useFakeTimers();
        try {
            const { createObjectURL, revokeObjectURL, click, downloads } = stubDownload();

            downloadCsv('download.csv', '"Name"\n"x"\n');

            expect(createObjectURL).toHaveBeenCalledTimes(1);
            const blob = createObjectURL.mock.calls[0]![0] as Blob;
            expect(blob.type).toBe('application/csv;charset=utf-8;');
            expect(click).toHaveBeenCalledTimes(1);
            expect(downloads).toEqual(['download.csv']);
            expect(document.querySelector('a[download]')).toBeNull();
            // A browser may read the URL after click() returns, so it must still resolve then.
            expect(revokeObjectURL).not.toHaveBeenCalled();
            vi.runAllTimers();
            expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv');
        } finally {
            vi.useRealTimers();
        }
    });

    it('starts the file with a UTF-8 byte order mark, as generateCSV does', async () => {
        const { createObjectURL } = stubDownload();

        downloadCsv('download.csv', '"Name"\n"x"\n');

        const blob = createObjectURL.mock.calls[0]![0] as Blob;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
        expect(new TextDecoder().decode(bytes.slice(3))).toBe('"Name"\n"x"\n');
    });
});
