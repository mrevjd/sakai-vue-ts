import type { Component, StyleValue } from 'vue';

// A field PrimeVue also accepts as a function, which it calls (resolve()) every time it reads the field.
export type Resolvable<T> = T | (() => T);

// One item shape for every menu, the same fields PrimeVue's MenuItem carried, with the icon as a component.
export interface MenuModelItem {
    // PanelMenu's expandedKeys refer to items by this key.
    key?: string;
    label?: Resolvable<string>;
    icon?: Component;
    // Menu also passes the clicked item's element id, as PrimeVue's Menu does.
    command?: (event: { originalEvent: Event; item: MenuModelItem; id?: string }) => void;
    to?: string;
    url?: string;
    target?: string;
    items?: MenuModelItem[];
    separator?: boolean;
    disabled?: Resolvable<boolean>;
    visible?: Resolvable<boolean>;
    class?: string;
    // Bound on the item's li (Menu, TieredMenu, PanelMenu tree), panel (PanelMenu root) or separator, as PrimeVue does.
    style?: StyleValue;
    // PanelMenu only: extra classes for a root item's header.
    headerClass?: string;
}

// MegaMenu columns: each root item holds columns, each column holds groups, each group holds items.
export interface MegaMenuItem extends Omit<MenuModelItem, 'items'> {
    items?: MenuModelItem[][];
}

// The classes the port draws an item's icon with; also what the itemicon slots receive as `class`.
export const ICON_CLASS = 'size-4 shrink-0';

// @primeuix/utils resolve: call a function value with the given arguments, return anything else as it is.
export function resolve<T>(value: T | ((...params: unknown[]) => T), ...params: unknown[]): T {
    return typeof value === 'function' ? (value as (...params: unknown[]) => T)(...params) : value;
}

export const itemLabel = (item: Pick<MenuModelItem, 'label'>): string | undefined => resolve(item.label);
export const isDisabled = (item: Pick<MenuModelItem, 'disabled'>): boolean => !!resolve(item.disabled);
export const itemStyle = (item: Pick<MenuModelItem, 'style'>): StyleValue | undefined => resolve(item.style);

// TieredMenu and PanelMenu (`getItemProp(item, 'visible') !== false`): only an explicit false hides an item.
export function isVisible(item: Pick<MenuModelItem, 'visible'>): boolean {
    return resolve(item.visible) !== false;
}

// Menu's own visible(), label() and disabled() (also Breadcrumb's): each calls the item's own method, so `this`
// inside a function-valued field is the item, and a visible function's result is taken as it is, so one that
// returns nothing hides the item.
export function isMenuItemVisible(item: Pick<MenuModelItem, 'visible'>): boolean {
    return typeof item.visible === 'function' ? !!item.visible() : item.visible !== false;
}
export function menuItemLabel(item: Pick<MenuModelItem, 'label'>): string | undefined {
    return typeof item.label === 'function' ? item.label() : item.label;
}
export function isMenuItemDisabled(item: Pick<MenuModelItem, 'disabled'>): boolean {
    return typeof item.disabled === 'function' ? !!item.disabled() : !!item.disabled;
}

// A group item's own element. PrimeVue draws every item, groups included, as `<a :href="url" :target>`, so a group
// with a url is an anchor that navigates as well as opening its submenu; one without stays a native button.
export function groupElementAttrs(item: MenuModelItem): Record<string, unknown> {
    if (!item.url) return { type: 'button', disabled: isDisabled(item) };
    return { href: item.url, target: item.target, rel: item.target === '_blank' ? 'noopener noreferrer' : undefined, class: isDisabled(item) ? 'pointer-events-none opacity-50' : undefined };
}

export function runCommand(item: MenuModelItem, event: Event): void {
    if (isDisabled(item)) return;
    item.command?.({ originalEvent: event, item });
}
