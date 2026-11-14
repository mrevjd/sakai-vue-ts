export interface CsvColumn {
    key: string;
    header: string;
}

// A leading = + - @ or control character makes spreadsheets evaluate the cell (CSV injection). PrimeVue's exportCSV
// has no such guard; this one is kept deliberately (spec 11.3).
const FORMULA_LEAD = /^[=+\-@\t\r]/;

// PrimeVue writes String(value). A plain object would print as "[object Object]" and lose its data, so only that case
// is written as JSON; dates, arrays and anything else with its own toString read as PrimeVue's file does.
function serialise(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') {
        const toString = (value as { toString?: unknown }).toString;
        if (typeof toString !== 'function' || toString === Object.prototype.toString) return JSON.stringify(value);
    }
    return String(value);
}

// PrimeVue quotes every cell and doubles the quotes inside it. It leaves a header's quotes undoubled, which breaks the
// row, so headers are escaped like cells here.
function quote(text: string): string {
    return `"${text.replace(/"/g, '""')}"`;
}

function cell(value: unknown): string {
    const text = serialise(value);
    return quote(typeof value === 'string' && FORMULA_LEAD.test(text) ? `'${text}` : text);
}

/** PrimeVue DataTable's generateCSV layout: every row opens with \n, and its footer loop adds one more \n at the end. */
export function toCsv(rows: ReadonlyArray<Record<string, unknown>>, columns: ReadonlyArray<CsvColumn>): string {
    let csv = columns.map((column) => quote(column.header)).join(',');
    for (const row of rows) csv += '\n' + columns.map((column) => cell(row[column.key])).join(',');
    return csv + '\n';
}

/** @primeuix/utils exportCSV: the blob type it uses, with the byte order mark generateCSV starts the file with. */
export function downloadCsv(filename: string, csv: string): void {
    // The BOM makes Excel read the file as UTF-8.
    const blob = new Blob(['﻿', csv], { type: 'application/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // PrimeVue never revokes the URL, which keeps every exported blob alive for the page's lifetime.
    URL.revokeObjectURL(url);
}
