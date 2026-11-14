import type { MegaMenuItem, MenuModelItem } from './model';

// PrimeVue's MegaMenu processed tree: a root item holds columns, each column holds submenus (the group labels) and
// each submenu holds leaves. A column's position goes into the key ("0_1_2" is the third submenu of the second
// column of the first root), and every submenu and leaf carries the `columnIndex` its column sits at, which is what
// ArrowLeft and ArrowRight jump between inside an open panel. A root's own `columnIndex` is its index.
export interface MegaProcessedItem {
    item: MenuModelItem | MegaMenuItem;
    index: number;
    level: number;
    key: string;
    parent: MegaProcessedItem | null;
    parentKey: string;
    columnIndex: number;
    // A submenu's leaves; empty on roots and leaves.
    items: MegaProcessedItem[];
    // A root's columns; empty below the root.
    columns: MegaProcessedItem[][];
}

export interface MegaProcessedItemEvent {
    originalEvent: Event;
    processedItem: MegaProcessedItem;
    isFocus?: boolean;
}

function create(items: (MenuModelItem | MegaMenuItem)[] | undefined, level: number, parent: MegaProcessedItem | null, parentKey: string, columnIndex?: number): MegaProcessedItem[] {
    return (items ?? []).map((item, index) => {
        const key = (parentKey !== '' ? `${parentKey}_` : '') + (columnIndex !== undefined ? `${columnIndex}_` : '') + index;
        const processed: MegaProcessedItem = {
            item,
            index,
            level,
            key,
            parent,
            parentKey,
            columnIndex: columnIndex !== undefined ? columnIndex : parent ? parent.columnIndex : index,
            items: [],
            columns: []
        };
        const children = item.items as unknown[] | undefined;
        if (level === 0 && children && children.length > 0) processed.columns = (item as MegaMenuItem).items!.map((column, columnPosition) => create(column, level + 1, processed, key, columnPosition));
        else processed.items = create(item.items as MenuModelItem[] | undefined, level + 1, processed, key);
        return processed;
    });
}

export function createMegaProcessedItems(model: MegaMenuItem[] | undefined): MegaProcessedItem[] {
    return create(model, 0, null, '');
}

// PrimeVue's isProccessedItemGroup: a root with columns, or a submenu with leaves.
export const isMegaGroup = (p: MegaProcessedItem | null | undefined): boolean => !!p && (p.columns.length > 0 || p.items.length > 0);
