import type { MenuModelItem } from './model';

// PrimeVue's TieredMenu and PanelMenu walk a "processed" copy of the model: each item keeps its position as a key
// ("0_1_2" is the third child of the second child of the first root), so the open path, the focused item and the
// DOM ids can all be derived from keys instead of object identity.
export interface ProcessedMenuItem {
    item: MenuModelItem;
    index: number;
    level: number;
    key: string;
    parent: ProcessedMenuItem | null;
    parentKey: string;
    items: ProcessedMenuItem[];
}

// What a rendered level reports up to the component that owns the state; `isFocus` asks it to refocus its list.
export interface ProcessedMenuItemEvent {
    originalEvent: Event;
    processedItem: ProcessedMenuItem;
    isFocus?: boolean;
}

// A PanelMenu tree asking the panel headers to take focus: the next header, the previous one, or its own (`selfCheck`).
export interface PanelHeaderFocusEvent {
    tree: HTMLElement;
    focusOnNext?: boolean;
    selfCheck?: boolean;
}

export function createProcessedItems(items: MenuModelItem[] | undefined, level = 0, parent: ProcessedMenuItem | null = null, parentKey = ''): ProcessedMenuItem[] {
    return (items ?? []).map((item, index) => {
        const key = (parentKey !== '' ? `${parentKey}_` : '') + index;
        const processed: ProcessedMenuItem = { item, index, level, key, parent, parentKey, items: [] };
        processed.items = createProcessedItems(item.items, level + 1, processed, key);
        return processed;
    });
}

// @primeuix/utils isPrintableCharacter: one character that is not whitespace, or a plain space.
export function isPrintableCharacter(char = ''): boolean {
    return char.length === 1 && /\S| /.test(char);
}

export function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
    for (let index = items.length - 1; index >= 0; index--) if (predicate(items[index]!)) return index;
    return -1;
}
