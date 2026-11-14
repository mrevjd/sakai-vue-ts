import type { Component } from 'vue';

// One item shape for every menu, the same fields PrimeVue's MenuItem carried, with the icon as a component.
export interface MenuModelItem {
    // PanelMenu's expandedKeys refer to items by this key.
    key?: string;
    label?: string;
    icon?: Component;
    // Menu also passes the clicked item's element id, as PrimeVue's Menu does.
    command?: (event: { originalEvent: Event; item: MenuModelItem; id?: string }) => void;
    to?: string;
    url?: string;
    target?: string;
    items?: MenuModelItem[];
    separator?: boolean;
    disabled?: boolean;
    visible?: boolean;
    class?: string;
}

// MegaMenu columns: each root item holds columns, each column holds groups, each group holds items.
export interface MegaMenuItem extends Omit<MenuModelItem, 'items'> {
    items?: MenuModelItem[][];
}

// The classes the port draws an item's icon with; also what the itemicon slots receive as `class`.
export const ICON_CLASS = 'size-4 shrink-0';

export function isVisible(item: MenuModelItem): boolean {
    return item.visible !== false;
}

export function runCommand(item: MenuModelItem, event: Event): void {
    if (item.disabled) return;
    item.command?.({ originalEvent: event, item });
}
