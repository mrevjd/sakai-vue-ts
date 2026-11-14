import { ICON_CLASS, type MenuModelItem } from './model';

// The attribute bundles the menus hand their `item` slots as `props`, in PrimeVue's shape (`props.action`,
// `props.icon`, `props.label`, `props.submenuicon`). Each is what the port's own default rendering binds on that
// element, so `<a v-bind="props.action">` in a consumer template looks and behaves like the default item. Click and
// pointer handlers stay on the item's wrapper, as PrimeVue keeps them on its item content element: the action
// carries none, and a click on it bubbles to the wrapper, which is what Enter clicks when no action is bound.
export type AttributeBundle = Record<string, unknown>;

export interface MenuItemSlotBundles {
    action: AttributeBundle;
    icon: AttributeBundle;
    label: AttributeBundle;
    submenuicon?: AttributeBundle;
}

export const ACTION_SLOT = 'menu-item-link';
// Built fresh on every call, as PrimeVue's getMenuItemProps builds new mergeProps objects per item and render, so a
// slot that mutates or keeps its bundle cannot reach another item's.
export const itemIconProps = (): AttributeBundle => ({ class: ICON_CLASS, 'data-slot': 'menu-item-icon' });
export const itemLabelProps = (): AttributeBundle => ({ 'data-slot': 'menu-item-label' });
export const submenuIconProps = (): AttributeBundle => ({ class: ICON_CLASS, 'data-slot': 'menu-item-submenu-icon' });

export function actionProps(className: string): AttributeBundle {
    return { class: className, tabindex: -1, 'data-slot': ACTION_SLOT };
}

// What Enter clicks: the slot's bound action when there is one, so its own handlers (a router link's navigation)
// run too, else the item element itself, as PrimeVue clicks its itemlink or else the item.
export function activationTarget(element: HTMLElement | null | undefined): HTMLElement | null {
    if (!element) return null;
    return element.querySelector<HTMLElement>(`[data-slot=${ACTION_SLOT}]`) ?? element;
}

// What a Menu item reports to the Menu: PrimeVue's Menuitem `item-click` and `item-mousemove` payload.
export interface MenuItemEvent {
    originalEvent: Event;
    item: MenuModelItem;
    id: string;
}
