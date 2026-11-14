import { computed, onBeforeUnmount, onMounted, ref, shallowRef, type Ref } from 'vue';
import { itemLabel, isDisabled, isVisible, type MenuModelItem } from './model';
import { createProcessedItems, findLastIndex, type ProcessedMenuItem } from './processed';

// `level` is left unset by some of PrimeVue's arrow handlers, which its Escape handler then reads as "not root".
export interface FocusedItemInfo {
    index: number;
    level?: number;
    parentKey: string;
}

export const initialFocusedItemInfo = (): FocusedItemInfo => ({ index: -1, level: 0, parentKey: '' });

/**
 * The state and lookups PrimeVue's TieredMenu, Menubar and ContextMenu share, line for line: the processed item
 * tree, the open path (`activeItemPath`), the focused item as an index into the level it sits in, the item finders
 * the arrow keys use and the 500ms type-ahead. Each component keeps its own event handlers, which is where the
 * three differ.
 */
export function useMenuState(model: () => MenuModelItem[], menuId: Ref<string>, list: () => HTMLElement | null) {
    const processedItems = computed(() => createProcessedItems(model()));
    // Replaced, never mutated in place, so a shallowRef tracks it (and keeps the recursive item type out of UnwrapRef).
    const activeItemPath = shallowRef<ProcessedMenuItem[]>([]);
    const focusedItemInfo = ref<FocusedItemInfo>(initialFocusedItemInfo());
    let searchValue = '';
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;

    const visibleItems = computed(() => activeItemPath.value.find((p) => p.key === focusedItemInfo.value.parentKey)?.items ?? processedItems.value);
    const focusedItemId = computed(() => {
        const { index, parentKey } = focusedItemInfo.value;
        return index !== -1 ? `${menuId.value}${parentKey ? `_${parentKey}` : ''}_${index}` : null;
    });

    const isGroup = (p: ProcessedMenuItem | undefined): p is ProcessedMenuItem => !!p && p.items.length > 0;
    const isValidItem = (p: ProcessedMenuItem | undefined) => !!p && !isDisabled(p.item) && !p.item.separator && isVisible(p.item);
    const isSelected = (p: ProcessedMenuItem) => activeItemPath.value.some((a) => a.key === p.key);
    const isItemMatched = (p: ProcessedMenuItem) => isValidItem(p) && !!itemLabel(p.item)?.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());

    const findFirstItemIndex = () => visibleItems.value.findIndex(isValidItem);
    const findLastItemIndex = () => findLastIndex(visibleItems.value, isValidItem);
    const findSelectedItemIndex = () => visibleItems.value.findIndex((p) => isValidItem(p) && isSelected(p));
    const findFirstFocusedItemIndex = () => (findSelectedItemIndex() < 0 ? findFirstItemIndex() : findSelectedItemIndex());
    const findLastFocusedItemIndex = () => (findSelectedItemIndex() < 0 ? findLastItemIndex() : findSelectedItemIndex());

    function findNextItemIndex(index: number): number {
        const matched = index < visibleItems.value.length - 1 ? visibleItems.value.slice(index + 1).findIndex(isValidItem) : -1;
        return matched > -1 ? matched + index + 1 : index;
    }

    function findPrevItemIndex(index: number): number {
        const matched = index > 0 ? findLastIndex(visibleItems.value.slice(0, index), isValidItem) : -1;
        return matched > -1 ? matched : index;
    }

    function scrollInView(): void {
        const id = focusedItemId.value;
        if (id) list()?.querySelector(`[id="${id}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'start' });
    }

    function changeFocusedItemIndex(index: number): void {
        if (focusedItemInfo.value.index !== index) {
            focusedItemInfo.value.index = index;
            scrollInView();
        }
    }

    function resetSearch(): void {
        searchValue = '';
    }

    function searchItems(char: string): void {
        searchValue = searchValue + char;
        const { index } = focusedItemInfo.value;
        let itemIndex: number;
        if (index !== -1) {
            itemIndex = visibleItems.value.slice(index).findIndex(isItemMatched);
            itemIndex = itemIndex === -1 ? visibleItems.value.slice(0, index).findIndex(isItemMatched) : itemIndex + index;
        } else {
            itemIndex = visibleItems.value.findIndex(isItemMatched);
        }
        if (itemIndex === -1 && index === -1) itemIndex = findFirstFocusedItemIndex();
        if (itemIndex !== -1) changeFocusedItemIndex(itemIndex);
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchValue = '';
            searchTimeout = undefined;
        }, 500);
    }

    onBeforeUnmount(() => clearTimeout(searchTimeout));

    return {
        processedItems,
        activeItemPath,
        focusedItemInfo,
        visibleItems,
        focusedItemId,
        isGroup,
        isValidItem,
        isSelected,
        findFirstItemIndex,
        findLastItemIndex,
        findFirstFocusedItemIndex,
        findLastFocusedItemIndex,
        findNextItemIndex,
        findPrevItemIndex,
        scrollInView,
        changeFocusedItemIndex,
        resetSearch,
        searchItems
    };
}

// @primeuix/utils focus: a no-op when the element already has focus, so no second focus event fires.
export function focusElement(element: HTMLElement | null | undefined): void {
    if (element && document.activeElement !== element) element.focus();
}

// PrimeVue's matchMedia listener on `(max-width: breakpoint)`, bound on mount and removed on unmount.
export function useBreakpointQuery(breakpoint: () => string, onChange?: () => void): Ref<boolean> {
    const queryMatches = ref(false);
    let query: MediaQueryList | undefined;
    const listener = () => {
        queryMatches.value = query?.matches ?? false;
        onChange?.();
    };
    onMounted(() => {
        query = window.matchMedia(`(max-width: ${breakpoint()})`);
        queryMatches.value = query.matches;
        query.addEventListener('change', listener);
    });
    onBeforeUnmount(() => query?.removeEventListener('change', listener));
    return queryMatches;
}
