export interface CsvColumn {
    key: string;
    header: string;
}

export interface CsvOptions {
    /** PrimeVue's csvSeparator. */
    separator?: string;
    /** The cells of PrimeVue's footer row (each exportable column's exportFooter), written after the body. */
    footers?: readonly string[];
}

// A leading = + - @ or control character makes spreadsheets evaluate the cell (CSV injection). PrimeVue's exportCSV
// has no such guard; this one is kept deliberately (spec 11.3).
const FORMULA_LEAD = /^[=+\-@\t\r]/;

// The last resort for a value String() cannot convert either, such as a null-prototype object.
function stringOf(value: unknown): string {
    try {
        return String(value);
    } catch {
        return Object.prototype.toString.call(value);
    }
}

// PrimeVue writes String(value). A plain object would print as "[object Object]" and lose its data, so only that case
// is written as JSON; dates, arrays and anything else with its own toString read as PrimeVue's file does. JSON throws
// on a cycle or a BigInt, and then String() is what PrimeVue would have written.
function serialise(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') {
        const toString = (value as { toString?: unknown }).toString;
        if (typeof toString !== 'function' || toString === Object.prototype.toString) {
            try {
                return JSON.stringify(value) ?? stringOf(value);
            } catch {
                return stringOf(value);
            }
        }
    }
    return stringOf(value);
}

// PrimeVue quotes every cell and doubles the quotes inside it. It leaves header and footer quotes undoubled, which
// breaks the row, so those are escaped like cells here.
function quote(text: string): string {
    return `"${text.replace(/"/g, '""')}"`;
}

// Only a number, bigint or boolean is sure to print without a formula lead (a minus there is a sign); anything else,
// an array or an object with its own toString included, is guarded on the text it prints as.
function cell(value: unknown): string {
    const text = serialise(value);
    const safe = typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean';
    return quote(!safe && FORMULA_LEAD.test(text) ? `'${text}` : text);
}

/** PrimeVue DataTable's generateCSV layout: every row opens with \n, and its footer loop adds one more \n, then the
 *  footer cells if there are any. */
export function toCsv(rows: ReadonlyArray<Record<string, unknown>>, columns: ReadonlyArray<CsvColumn>, options: CsvOptions = {}): string {
    const { separator = ',', footers = [] } = options;
    // Headers and footers are not guarded: they come from the developer's column definitions, as in PrimeVue.
    let csv = columns.map((column) => quote(column.header)).join(separator);
    for (const row of rows) csv += '\n' + columns.map((column) => cell(row[column.key])).join(separator);
    return csv + '\n' + footers.map(quote).join(separator);
}

// A browser can read the object URL after click() returns, so it is freed only once the download has surely started.
const REVOKE_DELAY_MS = 40_000;

/** @primeuix/utils exportCSV: the blob type it uses, with the byte order mark generateCSV starts the file with. */
export function downloadCsv(filename: string, csv: string): void {
    // The BOM makes Excel read the file as UTF-8.
    const blob = new Blob(['\uFEFF', csv], { type: 'application/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // PrimeVue never revokes the URL, which keeps every exported blob alive for the page's lifetime.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
