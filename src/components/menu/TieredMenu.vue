<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
    import { isTouchDevice } from '@/composables/useHideOnScrollOrResize';
    import TieredMenuSub from './TieredMenuSub.vue';
    import { isVisible, type MenuModelItem } from './model';
    import { createProcessedItems, findLastIndex, isPrintableCharacter, type ProcessedMenuItem, type ProcessedMenuItemEvent } from './processed';

    // The inline TieredMenu of PrimeVue 4.5.5 (tieredmenu/index.mjs), state machine and keyboard model ported as is:
    // a submenu opens only on a click or a key, after which hover moves the open path (`dirty`); a leaf click, an
    // outside click, Tab and a window resize close it; the list is one tab stop driven through aria-activedescendant.
    const props = withDefaults(defineProps<{ model: MenuModelItem[]; breakpoint?: string; class?: string }>(), { breakpoint: '960px', class: undefined });

    // `level` is left unset by PrimeVue's ArrowLeft and ArrowRight, which its Escape handler then reads as "not root".
    interface FocusedItemInfo {
        index: number;
        level?: number;
        parentKey: string;
    }

    const menuId = useId();
    const menubarRef = ref<InstanceType<typeof TieredMenuSub> | null>(null);
    const menubar = () => (menubarRef.value?.$el as HTMLElement | undefined) ?? null;

    const focused = ref(false);
    const focusedItemInfo = ref<FocusedItemInfo>({ index: -1, level: 0, parentKey: '' });
    const activeItemPath = ref<ProcessedMenuItem[]>([]);
    const dirty = ref(false);
    const queryMatches = ref(false);
    let searchValue = '';
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;

    const processedItems = computed(() => createProcessedItems(props.model));
    const visibleItems = computed(() => activeItemPath.value.find((p) => p.key === focusedItemInfo.value.parentKey)?.items ?? processedItems.value);
    const focusedItemId = computed(() => {
        const { index, parentKey } = focusedItemInfo.value;
        return index !== -1 ? `${menuId}${parentKey ? `_${parentKey}` : ''}_${index}` : null;
    });

    const isGroup = (p: ProcessedMenuItem | undefined) => !!p && p.items.length > 0;
    const isValidItem = (p: ProcessedMenuItem | undefined) => !!p && !p.item.disabled && !p.item.separator && isVisible(p.item);
    const isSelected = (p: ProcessedMenuItem) => activeItemPath.value.some((a) => a.key === p.key);
    const isItemMatched = (p: ProcessedMenuItem) => isValidItem(p) && !!p.item.label?.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());

    const focusMenubar = () => menubar()?.focus();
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
        if (id) menubar()?.querySelector(`[id="${id}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'start' });
    }

    function changeFocusedItemIndex(index: number): void {
        if (focusedItemInfo.value.index !== index) {
            focusedItemInfo.value.index = index;
            scrollInView();
        }
    }

    function hide(): void {
        activeItemPath.value = [];
        focusedItemInfo.value = { index: -1, level: 0, parentKey: '' };
        dirty.value = false;
    }

    function onFocus(): void {
        focused.value = true;
        if (focusedItemInfo.value.index === -1) focusedItemInfo.value = { index: findFirstFocusedItemIndex(), level: 0, parentKey: '' };
    }

    function onBlur(): void {
        focused.value = false;
        focusedItemInfo.value = { index: -1, level: 0, parentKey: '' };
        searchValue = '';
        dirty.value = false;
    }

    function onItemChange(event: Pick<ProcessedMenuItemEvent, 'processedItem' | 'isFocus'>, type?: 'hover'): void {
        const { index, key, level, parentKey } = event.processedItem;
        const grouped = isGroup(event.processedItem);
        const path = activeItemPath.value.filter((p) => p.parentKey !== parentKey && p.parentKey !== key);
        if (grouped) path.push(event.processedItem);
        focusedItemInfo.value = { index, level, parentKey };
        if (grouped) dirty.value = true;
        if (event.isFocus) focusMenubar();
        // Below the breakpoint PrimeVue keeps the clicked path when the pointer passes over other items.
        if (type === 'hover' && queryMatches.value) return;
        activeItemPath.value = path;
    }

    function onItemClick(event: ProcessedMenuItemEvent): void {
        const { processedItem } = event;
        const root = processedItem.parent === null;
        if (isSelected(processedItem)) {
            const { index, key, level, parentKey } = processedItem;
            activeItemPath.value = activeItemPath.value.filter((p) => key !== p.key && key.startsWith(p.key));
            focusedItemInfo.value = { index, level, parentKey };
            dirty.value = !root;
            focusMenubar();
        } else if (isGroup(processedItem)) {
            onItemChange(event);
        } else {
            const rootItem = root ? processedItem : activeItemPath.value.find((p) => p.parentKey === '');
            hide();
            changeFocusedItemIndex(rootItem ? rootItem.index : -1);
            focusMenubar();
        }
    }

    function onItemMouseEnter(event: ProcessedMenuItemEvent): void {
        if (dirty.value) onItemChange(event, 'hover');
    }

    function onItemMouseMove(event: ProcessedMenuItemEvent): void {
        if (focused.value) changeFocusedItemIndex(event.processedItem.index);
    }

    function onArrowDownKey(event: KeyboardEvent): void {
        changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
        event.preventDefault();
    }

    function onArrowUpKey(event: KeyboardEvent): void {
        if (event.altKey) {
            const processedItem = visibleItems.value[focusedItemInfo.value.index];
            if (focusedItemInfo.value.index !== -1 && processedItem && !isGroup(processedItem)) onItemChange({ processedItem });
        } else {
            changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findPrevItemIndex(focusedItemInfo.value.index) : findLastFocusedItemIndex());
        }
        event.preventDefault();
    }

    function onArrowLeftKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (processedItem && processedItem.parent !== null) {
            const parentItem = activeItemPath.value.find((p) => p.key === processedItem.parentKey);
            focusedItemInfo.value = { index: -1, parentKey: parentItem ? parentItem.parentKey : '' };
            searchValue = '';
            onArrowDownKey(event);
        }
        activeItemPath.value = activeItemPath.value.filter((p) => p.parentKey !== focusedItemInfo.value.parentKey);
        event.preventDefault();
    }

    function onArrowRightKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (processedItem && isGroup(processedItem)) {
            onItemChange({ processedItem });
            focusedItemInfo.value = { index: -1, parentKey: processedItem.key };
            searchValue = '';
            onArrowDownKey(event);
        }
        event.preventDefault();
    }

    function onEnterKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.index !== -1) {
            const id = focusedItemId.value;
            if (id) menubar()?.querySelector<HTMLElement>(`[id="${id}"]`)?.click();
            // Read after the click, which may have closed the path and moved focus to the root item.
            if (!isGroup(visibleItems.value[focusedItemInfo.value.index])) focusedItemInfo.value.index = findFirstFocusedItemIndex();
        }
        event.preventDefault();
    }

    function onEscapeKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.level !== 0) {
            const { parentKey } = focusedItemInfo.value;
            hide();
            focusedItemInfo.value = { index: Number(parentKey.split('_')[0]), level: 0, parentKey: '' };
        }
        event.preventDefault();
    }

    function onTabKey(): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (focusedItemInfo.value.index !== -1 && processedItem && !isGroup(processedItem)) onItemChange({ processedItem });
        hide();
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

    function onKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                onArrowDownKey(event);
                break;
            case 'ArrowUp':
                onArrowUpKey(event);
                break;
            case 'ArrowLeft':
                onArrowLeftKey(event);
                break;
            case 'ArrowRight':
                onArrowRightKey(event);
                break;
            case 'Home':
                changeFocusedItemIndex(findFirstItemIndex());
                event.preventDefault();
                break;
            case 'End':
                changeFocusedItemIndex(findLastItemIndex());
                event.preventDefault();
                break;
            case 'Space':
            case 'Enter':
            case 'NumpadEnter':
                onEnterKey(event);
                break;
            case 'Escape':
                onEscapeKey(event);
                break;
            case 'Tab':
                onTabKey();
                break;
            case 'PageDown':
            case 'PageUp':
            case 'Backspace':
            case 'ShiftLeft':
            case 'ShiftRight':
                break;
            default:
                if (!(event.metaKey || event.ctrlKey) && isPrintableCharacter(event.key)) searchItems(event.key);
                break;
        }
    }

    // Bound only while a path is open, as PrimeVue's inline menu does; the capture phase sees the click before any
    // handler inside the page can stop it.
    function onOutsideClick(event: MouseEvent): void {
        const container = menubar();
        if (container && !container.contains(event.target as Node)) hide();
    }
    function onResize(): void {
        if (!isTouchDevice()) hide();
    }
    function unbindPathListeners(): void {
        document.removeEventListener('click', onOutsideClick, true);
        window.removeEventListener('resize', onResize);
    }
    watch(activeItemPath, (path) => {
        unbindPathListeners();
        if (path.length > 0) {
            document.addEventListener('click', onOutsideClick, true);
            window.addEventListener('resize', onResize);
        }
    });

    let query: MediaQueryList | undefined;
    const onQueryChange = () => {
        queryMatches.value = query?.matches ?? false;
    };
    onMounted(() => {
        query = window.matchMedia(`(max-width: ${props.breakpoint})`);
        queryMatches.value = query.matches;
        query.addEventListener('change', onQueryChange);
    });
    onBeforeUnmount(() => {
        unbindPathListeners();
        query?.removeEventListener('change', onQueryChange);
        clearTimeout(searchTimeout);
    });
</script>

<template>
    <TieredMenuSub
        :id="`${menuId}_list`"
        ref="menubarRef"
        :class="props.class"
        role="menubar"
        tabindex="0"
        aria-orientation="vertical"
        :aria-activedescendant="focused ? (focusedItemId ?? undefined) : undefined"
        :menu-id="menuId"
        :focused-item-id="focused ? focusedItemId : null"
        :items="processedItems"
        :level="0"
        :active-item-path="activeItemPath"
        @focus="onFocus"
        @blur="onBlur"
        @keydown="onKeyDown"
        @item-click="onItemClick"
        @item-mouseenter="onItemMouseEnter"
        @item-mousemove="onItemMouseMove"
    />
</template>
