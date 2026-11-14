<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useSlots, watch } from 'vue';
    import { isTouchDevice, useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { absolutePosition, getOuterWidth, MENU_Z_INDEX, ZIndex } from '@/utils/overlay';
    import TieredMenuSub from './TieredMenuSub.vue';
    import { itemLabel, isDisabled, isVisible, type MenuModelItem } from './model';
    import { createProcessedItems, findLastIndex, isPrintableCharacter, type ProcessedMenuItem, type ProcessedMenuItemEvent } from './processed';
    import { activationTarget } from './slotProps';
    import { useMenuId } from './useMenuId';

    // PrimeVue 4.5.5's TieredMenu (tieredmenu/index.mjs), props, events, state machine and keyboard model ported as
    // is: a submenu opens only on a click or a key, after which hover moves the open path (`dirty`); a leaf click, an
    // outside click, Tab and a window resize close it; the list is one tab stop driven through aria-activedescendant.
    // With `popup` it is an overlay opened by `toggle(event)` on a ref, positioned under `event.currentTarget`.
    defineOptions({ inheritAttrs: false });
    const props = withDefaults(
        defineProps<{
            model: MenuModelItem[];
            popup?: boolean;
            appendTo?: string | HTMLElement;
            breakpoint?: string;
            autoZIndex?: boolean;
            baseZIndex?: number;
            disabled?: boolean;
            tabindex?: number;
            ariaLabelledby?: string;
            ariaLabel?: string;
            class?: string;
        }>(),
        { popup: false, appendTo: 'body', breakpoint: '960px', autoZIndex: true, baseZIndex: 0, disabled: false, tabindex: 0, ariaLabelledby: undefined, ariaLabel: undefined, class: undefined }
    );
    const emit = defineEmits<{ focus: [event: FocusEvent]; blur: [event: FocusEvent]; 'before-show': []; 'before-hide': []; hide: []; show: [] }>();

    // `level` is left unset by PrimeVue's ArrowLeft and ArrowRight, which its Escape handler then reads as "not root".
    interface FocusedItemInfo {
        index: number;
        level?: number;
        parentKey: string;
    }

    const menuId = useMenuId();
    const slots = useSlots();
    const container = ref<HTMLElement | null>(null);
    const menubarRef = ref<InstanceType<typeof TieredMenuSub> | null>(null);
    const menubar = () => (menubarRef.value?.$el as HTMLElement | undefined) ?? null;

    const visible = ref(!props.popup);
    // The popup's anchor: the element whose event opened it.
    const target = shallowRef<HTMLElement | null>(null);
    let relatedTarget: HTMLElement | null = null;
    const focused = ref(false);
    const focusedItemInfo = ref<FocusedItemInfo>({ index: -1, level: 0, parentKey: '' });
    // Replaced, never mutated in place, so a shallowRef tracks it (and keeps the recursive item type out of UnwrapRef).
    const activeItemPath = shallowRef<ProcessedMenuItem[]>([]);
    const dirty = ref(false);
    const queryMatches = ref(false);
    let searchValue = '';
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;

    const processedItems = computed(() => createProcessedItems(props.model));
    const visibleItems = computed(() => activeItemPath.value.find((p) => p.key === focusedItemInfo.value.parentKey)?.items ?? processedItems.value);
    const focusedItemId = computed(() => {
        const { index, parentKey } = focusedItemInfo.value;
        return index !== -1 ? `${menuId.value}${parentKey ? `_${parentKey}` : ''}_${index}` : null;
    });

    const isGroup = (p: ProcessedMenuItem | undefined) => !!p && p.items.length > 0;
    const isValidItem = (p: ProcessedMenuItem | undefined) => !!p && !isDisabled(p.item) && !p.item.separator && isVisible(p.item);
    const isSelected = (p: ProcessedMenuItem) => activeItemPath.value.some((a) => a.key === p.key);
    const isItemMatched = (p: ProcessedMenuItem) => isValidItem(p) && !!itemLabel(p.item)?.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());

    // @primeuix/utils focus: a no-op when the element already has focus, so no second focus event fires.
    function focusElement(element: HTMLElement | null | undefined): void {
        if (element && document.activeElement !== element) element.focus();
    }
    const focusMenubar = () => focusElement(menubar());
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

    function show(event: Event, isFocus?: boolean): void {
        if (props.popup) {
            emit('before-show');
            visible.value = true;
            target.value = event.currentTarget as HTMLElement | null;
            relatedTarget = ((event as FocusEvent).relatedTarget as HTMLElement | null) || null;
        }
        if (isFocus) focusMenubar();
    }

    // `isFocus` sends focus back to the popup's anchor, or to the menubar inline (where there is no anchor).
    function hide(_event?: Event, isFocus?: boolean): void {
        if (props.popup) {
            emit('before-hide');
            visible.value = false;
        }
        activeItemPath.value = [];
        focusedItemInfo.value = { index: -1, level: 0, parentKey: '' };
        if (isFocus) focusElement(relatedTarget || target.value || menubar());
        dirty.value = false;
        target.value = null;
    }

    function toggle(event: Event): void {
        if (visible.value) hide(event, true);
        else show(event);
    }

    defineExpose({ toggle, show, hide });

    function onFocus(event: FocusEvent): void {
        focused.value = true;
        if (!props.popup && focusedItemInfo.value.index === -1) focusedItemInfo.value = { index: findFirstFocusedItemIndex(), level: 0, parentKey: '' };
        emit('focus', event);
    }

    function onBlur(event: FocusEvent): void {
        focused.value = false;
        focusedItemInfo.value = { index: -1, level: 0, parentKey: '' };
        searchValue = '';
        dirty.value = false;
        emit('blur', event);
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
            hide(event.originalEvent);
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
            if (props.popup) hide(event, true);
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
            if (id) activationTarget(menubar()?.querySelector<HTMLElement>(`[id="${id}"]`))?.click();
            // Read after the click, which may have closed the path and moved focus to the root item.
            if (!props.popup && !isGroup(visibleItems.value[focusedItemInfo.value.index])) focusedItemInfo.value.index = findFirstFocusedItemIndex();
        }
        event.preventDefault();
    }

    function onEscapeKey(event: KeyboardEvent): void {
        if (props.popup || focusedItemInfo.value.level !== 0) {
            const { parentKey } = focusedItemInfo.value;
            const anchor = target.value;
            hide(event, false);
            focusedItemInfo.value = { index: Number(parentKey.split('_')[0]), level: 0, parentKey: '' };
            // A ruled departure from PrimeVue: its Escape focuses `this.target` only after hide() has cleared it, so
            // the focus drops to the body. The anchor is kept from before the hide, so Escape returns focus to the
            // trigger, as PrimeVue's Menu does and its own code evidently intends.
            if (props.popup) focusElement(anchor);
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
        if (props.disabled) {
            event.preventDefault();
            return;
        }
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

    // The capture phase sees the click before any handler inside the page can stop it. A popup also ignores clicks
    // on its anchor, whose own handler toggles it.
    function onOutsideClick(event: MouseEvent): void {
        const clicked = event.target as Node;
        const isOutsideContainer = !!container.value && !container.value.contains(clicked);
        const isOutsideTarget = props.popup ? !(target.value && (target.value === clicked || target.value.contains(clicked))) : true;
        if (isOutsideContainer && isOutsideTarget) hide();
    }
    const bindOutsideClickListener = () => document.addEventListener('click', onOutsideClick, true);
    const unbindOutsideClickListener = () => document.removeEventListener('click', onOutsideClick, true);

    function onResize(event: Event): void {
        if (!isTouchDevice()) hide(event, true);
    }

    // Inline, the outside click and resize listeners live while a path is open.
    watch(activeItemPath, (path) => {
        if (props.popup) return;
        unbindOutsideClickListener();
        window.removeEventListener('resize', onResize);
        if (path.length > 0) {
            bindOutsideClickListener();
            window.addEventListener('resize', onResize);
        }
    });

    // A popup hides on a scroll of its anchor's scrollable ancestors and on a resize (not on touch), focusing the anchor.
    useHideOnScrollOrResize(
        target,
        () => props.popup && visible.value,
        () => hide(undefined, true)
    );

    // PrimeVue's overlay enter and leave hooks, run once the popup is in or out of the DOM.
    let overlay: HTMLElement | null = null;
    watch(
        visible,
        (isVisible) => {
            if (!props.popup) return;
            if (isVisible && container.value) {
                overlay = container.value;
                if (props.autoZIndex) ZIndex.set('menu', overlay, props.baseZIndex || MENU_Z_INDEX);
                overlay.style.position = 'absolute';
                overlay.style.top = '0';
                if (target.value) {
                    absolutePosition(overlay, target.value);
                    if (getOuterWidth(target.value) > getOuterWidth(overlay)) overlay.style.minWidth = `${getOuterWidth(target.value)}px`;
                }
                focusMenubar();
                scrollInView();
                bindOutsideClickListener();
                emit('show');
            } else if (!isVisible) {
                unbindOutsideClickListener();
                emit('hide');
                dirty.value = false;
                if (props.autoZIndex) ZIndex.clear(overlay);
                overlay = null;
            }
        },
        { flush: 'post' }
    );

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
        unbindOutsideClickListener();
        window.removeEventListener('resize', onResize);
        query?.removeEventListener('change', onQueryChange);
        clearTimeout(searchTimeout);
        if (props.autoZIndex) ZIndex.clear(overlay);
    });
</script>

<template>
    <!-- PrimeVue's Portal: a popup moves to `appendTo` ('body' by default); 'self' and the inline menu stay in place. -->
    <Teleport :to="props.appendTo === 'self' ? 'body' : props.appendTo" :disabled="!props.popup || props.appendTo === 'self'">
        <div v-if="visible" :id="menuId" ref="container" v-bind="$attrs" :class="cn('min-w-44 rounded-lg border border-border bg-card p-1', props.popup && 'shadow-md', props.class)" data-slot="tiered-menu">
            <div v-if="$slots.start" data-slot="tiered-menu-start"><slot name="start" /></div>
            <TieredMenuSub
                :id="`${menuId}_list`"
                ref="menubarRef"
                role="menubar"
                :tabindex="props.disabled ? -1 : props.tabindex"
                :aria-label="props.ariaLabel"
                :aria-labelledby="props.ariaLabelledby"
                :aria-disabled="props.disabled || undefined"
                aria-orientation="vertical"
                :aria-activedescendant="focused ? (focusedItemId ?? undefined) : undefined"
                :menu-id="menuId"
                :focused-item-id="focused ? focusedItemId : null"
                :items="processedItems"
                :level="0"
                :active-item-path="activeItemPath"
                :templates="slots"
                @focus="onFocus"
                @blur="onBlur"
                @keydown="onKeyDown"
                @item-click="onItemClick"
                @item-mouseenter="onItemMouseEnter"
                @item-mousemove="onItemMouseMove"
            />
            <div v-if="$slots.end" data-slot="tiered-menu-end"><slot name="end" /></div>
        </div>
    </Teleport>
</template>
