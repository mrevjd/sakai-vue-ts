import type { Column, RowData } from '@tanstack/vue-table';
import type { DataTableFeatures } from './features';

type TableColumn<TData extends RowData> = Column<DataTableFeatures, TData>;

// The checkbox column is always pinned first so it stays visible beside left-frozen columns, but on its
// own it must not turn sticky: that would paint bg-card over the row's hover and selected backgrounds.
export function pinnedSide<TData extends RowData>(column: TableColumn<TData>, hasFrozen: boolean): 'left' | 'right' | undefined {
    if (!hasFrozen) return undefined;
    const pinned = column.getIsPinned();
    return pinned === 'start' ? 'left' : pinned === 'end' ? 'right' : undefined;
}

export function pinStyle<TData extends RowData>(column: TableColumn<TData>, hasFrozen: boolean): Record<string, string> | undefined {
    if (!hasFrozen) return undefined;
    const side = pinnedSide(column, hasFrozen);
    if (side === 'left') return { left: `${column.getStart('start')}px`, minWidth: `${column.getSize()}px` };
    if (side === 'right') return { right: `${column.getAfter('end')}px`, minWidth: `${column.getSize()}px` };
    return { minWidth: `${column.getSize()}px` };
}
