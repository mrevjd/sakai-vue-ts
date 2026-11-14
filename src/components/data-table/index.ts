import { createColumnHelper, type ColumnDef, type RowData } from '@tanstack/vue-table';
import type { DataTableFeatures } from './features';

export { default as DataTable } from './DataTable.vue';
export { features, type DataTableFeatures } from './features';
export type { InitialColumnFilter } from './filterDrafts';
export type { ColumnFilterValue, ConstraintFilterValue, DataTableColumnFilter, DataTableColumnMeta, FilterOperator, MatchMode, MatchModeFilterValue } from './filters';
export { DEFAULT_MATCH_MODES, MATCH_MODE_LABELS, isBlank, isEmpty, matchModeFilter, matchModeFns } from './filters';

export type DataTableColumn<TData extends RowData> = ColumnDef<DataTableFeatures, TData>;

// Consumers build columns with this helper so they never import the feature set themselves.
export function createColumns<TData extends RowData>() {
    return createColumnHelper<DataTableFeatures, TData>();
}
