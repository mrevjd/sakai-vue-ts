import type { Column, RowData } from '@tanstack/vue-table';
import { toCsv, type CsvColumn } from '@/utils/csv';
import type { DataTableFeatures } from './features';
import type { DataTableColumnMeta } from './filters';

export interface ExportCsvOptions {
    /** PrimeVue's selectionOnly: export the selection instead of the filtered and sorted rows. */
    selectionOnly?: boolean;
}

/** PrimeVue's exportFunction argument: a non-null cell value and the column's field (an accessor key, or the
 *  accessor function for a function field). */
export interface ExportFunctionOptions<TData> {
    data: unknown;
    field: string | ((row: TData, index: number) => unknown);
}

export type ExportFunction<TData> = (options: ExportFunctionOptions<TData>) => unknown;

export interface TableCsvOptions<TData> {
    separator?: string;
    exportFunction?: ExportFunction<TData>;
}

type TableColumn<TData extends RowData> = Column<DataTableFeatures, TData, unknown>;

function metaOf<TData extends RowData>(column: TableColumn<TData>): DataTableColumnMeta | undefined {
    return column.columnDef.meta as DataTableColumnMeta | undefined;
}

function accessorKeyOf<TData extends RowData>(column: TableColumn<TData>): string | undefined {
    const def = column.columnDef;
    return 'accessorKey' in def && typeof def.accessorKey === 'string' ? def.accessorKey : undefined;
}

function fieldOf<TData extends RowData>(column: TableColumn<TData>): ExportFunctionOptions<TData>['field'] {
    const def = column.columnDef;
    const accessorFn = 'accessorFn' in def && typeof def.accessorFn === 'function' ? (def.accessorFn as (row: TData, index: number) => unknown) : undefined;
    return accessorKeyOf(column) ?? accessorFn ?? column.id;
}

// PrimeVue names the column by exportHeader, then header, then field. A header rendered by a function is PrimeVue's
// header template, which the export ignores; the accessor key, or the column id for a function accessor, is the field.
function exportHeader<TData extends RowData>(column: TableColumn<TData>): string {
    const { header } = column.columnDef;
    return metaOf(column)?.exportHeader || (typeof header === 'string' && header) || accessorKeyOf(column) || column.id;
}

/** PrimeVue DataTable's generateCSV: each column with a field (an accessor here) and exportable not false, in order,
 *  with the row's raw field data (through exportFunction when given) rather than what its cell renders, then a footer
 *  row from every exportable column with an exportFooter, field or not. */
export function tableCsv<TData extends RowData>(columns: ReadonlyArray<TableColumn<TData>>, rows: ReadonlyArray<TData>, options: TableCsvOptions<TData> = {}): string {
    const { separator, exportFunction } = options;
    const exported = columns.filter((column) => column.accessorFn && metaOf(column)?.exportable !== false);
    const csvColumns: CsvColumn[] = exported.map((column) => ({ key: column.id, header: exportHeader(column) }));
    const records = rows.map((row, index) =>
        Object.fromEntries(
            exported.map((column) => {
                const value = column.accessorFn!(row, index);
                return [column.id, value != null && exportFunction ? exportFunction({ data: value, field: fieldOf(column) }) : value];
            })
        )
    );
    const footers = columns.flatMap((column) => {
        const meta = metaOf(column);
        return meta?.exportable !== false && meta?.exportFooter ? [meta.exportFooter] : [];
    });
    return toCsv(records, csvColumns, { separator, footers });
}
