import type { Column, RowData } from '@tanstack/vue-table';
import { toCsv, type CsvColumn } from '@/utils/csv';
import type { DataTableFeatures } from './features';
import type { DataTableColumnMeta } from './filters';

export interface ExportCsvOptions {
    /** PrimeVue's selectionOnly: export the selection instead of the filtered and sorted rows. */
    selectionOnly?: boolean;
}

type TableColumn<TData extends RowData> = Column<DataTableFeatures, TData, unknown>;

// PrimeVue names the column by exportHeader, then header, then field. A header rendered by a function is PrimeVue's
// header template, which the export ignores; the accessor key, or the column id for a function accessor, is the field.
function exportHeader<TData extends RowData>(column: TableColumn<TData>): string {
    const meta = column.columnDef.meta as DataTableColumnMeta | undefined;
    const { header } = column.columnDef;
    const field = 'accessorKey' in column.columnDef && typeof column.columnDef.accessorKey === 'string' ? column.columnDef.accessorKey : column.id;
    return meta?.exportHeader || (typeof header === 'string' && header) || field;
}

/** PrimeVue DataTable's generateCSV: each column with a field (an accessor here) and exportable not false, in order,
 *  with the row's raw field data rather than what its cell renders. */
export function tableCsv<TData extends RowData>(columns: ReadonlyArray<TableColumn<TData>>, rows: ReadonlyArray<TData>): string {
    const exported = columns.filter((column) => column.accessorFn && (column.columnDef.meta as DataTableColumnMeta | undefined)?.exportable !== false);
    const csvColumns: CsvColumn[] = exported.map((column) => ({ key: column.id, header: exportHeader(column) }));
    const records = rows.map((row, index) => Object.fromEntries(exported.map((column) => [column.id, column.accessorFn!(row, index)])));
    return toCsv(records, csvColumns);
}
