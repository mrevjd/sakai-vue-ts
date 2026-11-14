import type { RowData, Table } from '@tanstack/vue-table';
import type { Ref } from 'vue';
import { downloadCsv } from '@/utils/csv';
import { tableCsv, type ExportCsvOptions, type ExportFunction } from './exportCsv';
import type { DataTableFeatures } from './features';

/** The DataTable props PrimeVue's exportCSV reads, read at the moment of export. */
export interface CsvExportSettings<TData> {
    exportFilename: string;
    csvSeparator: string;
    exportFunction?: ExportFunction<TData>;
}

export function useCsvExport<TData extends RowData>(table: Table<DataTableFeatures, TData>, selection: Ref<TData[]>, settings: CsvExportSettings<TData>) {
    // Group rows borrow their first leaf's original, so they are dropped to keep an export free of duplicates.
    function visibleRows(): TData[] {
        return table
            .getPrePaginatedRowModel()
            .rows.filter((row) => !row.getIsGrouped())
            .map((row) => row.original);
    }

    // PrimeVue's exportCSV: the filtered and sorted rows of every page, or the selection prop with selectionOnly.
    function exportCSV(options: ExportCsvOptions = {}): void {
        const rows = options.selectionOnly ? selection.value : visibleRows();
        downloadCsv(`${settings.exportFilename}.csv`, tableCsv(table.getAllLeafColumns(), rows, { separator: settings.csvSeparator, exportFunction: settings.exportFunction }));
    }

    return { visibleRows, exportCSV };
}
