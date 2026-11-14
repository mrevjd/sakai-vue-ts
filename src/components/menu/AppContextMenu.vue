<script setup lang="ts">
    import { onBeforeUnmount, onMounted, ref, useSlots, watch } from 'vue';
    import { isTouchDevice } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { MENU_Z_INDEX, pointerPosition, ZIndex } from '@/utils/overlay';
    import TieredMenuSub from './TieredMenuSub.vue';
    import type { MenuModelItem } from './model';
    import { isPrintableCharacter, type ProcessedMenuItemEvent } from './processed';
    import { activationTarget } from './slotProps';
    import { useMenuId } from './useMenuId';
    import { focusElement, initialFocusedItemInfo, useBreakpointQuery, useMenuState } from './useMenuState';

    // PrimeVue 4.5.5's ContextMenu (contextmenu/ContextMenu.vue), props, events, slots, exposed methods, state machine
    // and keyboard model ported as is. `show(event)` opens it at the pointer of a contextmenu event (or anywhere in the
    // document with `global`); hovering an item opens its submenu at once. It is not modal: the page stays live and
    // scrollable, and an outside click closes it and still reaches what was clicked. Its levels are drawn by the
    // TieredMenu's level component, as PrimeVue's ContextMenuSub renders the same markup.
    defineOptions({ inheritAttrs: false });
    const props = withDefaults(
        defineProps<{
            model: MenuModelItem[];
            appendTo?: string | HTMLElement;
            autoZIndex?: boolean;
            baseZIndex?: number;
            global?: boolean;
            breakpoint?: string;
            tabindex?: number;
            ariaLabelledby?: string;
            ariaLabel?: string;
            class?: string;
        }>(),
        { appendTo: 'body', autoZIndex: true, baseZIndex: 0, global: false, breakpoint: '960px', tabindex: 0, ariaLabelledby: undefined, ariaLabel: undefined, class: undefined }
    );
    const emit = defineEmits<{ focus: [event: FocusEvent]; blur: [event: FocusEvent]; show: []; hide: []; 'before-show': []; 'before-hide': [] }>();

    const menuId = useMenuId();
    const slots = useSlots();
    const container = ref<HTMLElement | null>(null);
    const listRef = ref<InstanceType<typeof TieredMenuSub> | null>(null);
    const list = () => (listRef.value?.$el as HTMLElement | undefined) ?? null;

    const visible = ref(false);
    const focused = ref(false);
    let pageX = 0;
    let pageY = 0;
    const {
        processedItems,
        activeItemPath,
        focusedItemInfo,
        visibleItems,
        focusedItemId,
        isGroup,
        isSelected,
        findFirstItemIndex,
        findLastItemIndex,
        findFirstFocusedItemIndex,
        findLastFocusedItemIndex,
        findNextItemIndex,
        findPrevItemIndex,
        changeFocusedItemIndex,
        resetSearch,
        searchItems
    } = useMenuState(() => props.model, menuId, list);
    const queryMatches = useBreakpointQuery(() => props.breakpoint);

    const focusList = () => focusElement(list());

    function position(): void {
        if (container.value) pointerPosition(container.value, pageX, pageY);
    }

    function show(event: Event): void {
        emit('before-show');
        activeItemPath.value = [];
        focusedItemInfo.value = initialFocusedItemInfo();
        focusList();
        pageX = (event as MouseEvent).pageX ?? 0;
        pageY = (event as MouseEvent).pageY ?? 0;
        if (visible.value) position();
        else visible.value = true;
        event.stopPropagation();
        event.preventDefault();
    }

    function hide(): void {
        emit('before-hide');
        visible.value = false;
        activeItemPath.value = [];
        focusedItemInfo.value = initialFocusedItemInfo();
    }

    function toggle(event: Event): void {
        if (visible.value) hide();
        else show(event);
    }

    defineExpose({ toggle, show, hide });

    function onFocus(event: FocusEvent): void {
        focused.value = true;
        if (focusedItemInfo.value.index === -1) focusedItemInfo.value = initialFocusedItemInfo();
        emit('focus', event);
    }

    function onBlur(event: FocusEvent): void {
        focused.value = false;
        focusedItemInfo.value = initialFocusedItemInfo();
        resetSearch();
        emit('blur', event);
    }

    // PrimeVue's onItemChange returns at once on an empty item (`isEmpty(processedItem)`).
    function onItemChange(event: { processedItem?: ProcessedMenuItemEvent['processedItem'] | null; isFocus?: boolean }, type?: 'hover'): void {
        if (!event.processedItem) return;
        const { index, key, level, parentKey } = event.processedItem;
        const path = activeItemPath.value.filter((p) => p.parentKey !== parentKey && p.parentKey !== key);
        if (isGroup(event.processedItem)) path.push(event.processedItem);
        focusedItemInfo.value = { index, level, parentKey };
        if (event.isFocus) focusList();
        // Below the breakpoint the pointer passing over other items leaves the open path alone.
        if (type === 'hover' && queryMatches.value) return;
        activeItemPath.value = path;
    }

    function onItemClick(event: ProcessedMenuItemEvent): void {
        const { processedItem } = event;
        if (isSelected(processedItem)) {
            const { index, key, level, parentKey } = processedItem;
            activeItemPath.value = activeItemPath.value.filter((p) => key !== p.key && key.startsWith(p.key));
            focusedItemInfo.value = { index, level, parentKey };
            focusList();
        } else if (isGroup(processedItem)) {
            onItemChange(event);
        } else {
            hide();
        }
    }

    function onItemMouseEnter(event: ProcessedMenuItemEvent): void {
        onItemChange(event, 'hover');
    }

    function onItemMouseMove(event: ProcessedMenuItemEvent): void {
        if (focused.value) changeFocusedItemIndex(event.processedItem.index);
    }

    function onArrowDownKey(event: KeyboardEvent): void {
        changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
        event.preventDefault();
    }

    // PrimeVue's Alt+ArrowUp also hides when `popup` is set, a prop ContextMenu does not have, so it never hides here.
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
            resetSearch();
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
            resetSearch();
            onArrowDownKey(event);
        }
        event.preventDefault();
    }

    function onEnterKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.index !== -1) {
            const id = focusedItemId.value;
            if (id) activationTarget(list()?.querySelector<HTMLElement>(`[id="${id}"]`))?.click();
            if (!isGroup(visibleItems.value[focusedItemInfo.value.index])) focusedItemInfo.value.index = findFirstFocusedItemIndex();
        }
        event.preventDefault();
    }

    function onEscapeKey(event: KeyboardEvent): void {
        hide();
        focusedItemInfo.value.index = findFirstFocusedItemIndex();
        event.preventDefault();
    }

    function onTabKey(): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (focusedItemInfo.value.index !== -1 && processedItem && !isGroup(processedItem)) onItemChange({ processedItem });
        hide();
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

    // The capture phase sees the click before any handler inside the page can stop it; it only hides, so the click
    // goes on to whatever was clicked.
    let outsideClickBound = false;
    function onOutsideClick(event: MouseEvent): void {
        if (container.value && !container.value.contains(event.target as Node)) hide();
    }
    function bindOutsideClickListener(): void {
        if (outsideClickBound) return;
        document.addEventListener('click', onOutsideClick, true);
        outsideClickBound = true;
    }
    function unbindOutsideClickListener(): void {
        document.removeEventListener('click', onOutsideClick, true);
        outsideClickBound = false;
    }

    function onResize(): void {
        if (visible.value && !isTouchDevice()) hide();
    }
    let resizeBound = false;
    function bindResizeListener(): void {
        if (resizeBound) return;
        window.addEventListener('resize', onResize);
        resizeBound = true;
    }
    function unbindResizeListener(): void {
        window.removeEventListener('resize', onResize);
        resizeBound = false;
    }

    function onDocumentContextMenu(event: MouseEvent): void {
        if (event.button === 2) show(event);
    }

    watch(activeItemPath, (path) => {
        if (path.length > 0) {
            bindOutsideClickListener();
            bindResizeListener();
        } else if (!visible.value) {
            unbindOutsideClickListener();
            unbindResizeListener();
        }
    });

    // PrimeVue's overlay enter and leave hooks, run once the menu is in or out of the DOM.
    let overlay: HTMLElement | null = null;
    watch(
        visible,
        (isVisible) => {
            if (isVisible && container.value) {
                overlay = container.value;
                overlay.style.position = 'absolute';
                position();
                if (props.autoZIndex) ZIndex.set('menu', overlay, props.baseZIndex || MENU_Z_INDEX);
                bindOutsideClickListener();
                bindResizeListener();
                emit('show');
                focusList();
            } else if (!isVisible) {
                emit('hide');
                if (props.autoZIndex) ZIndex.clear(overlay);
                overlay = null;
                unbindOutsideClickListener();
                unbindResizeListener();
            }
        },
        { flush: 'post' }
    );

    onMounted(() => {
        if (props.global) document.addEventListener('contextmenu', onDocumentContextMenu);
    });
    onBeforeUnmount(() => {
        unbindResizeListener();
        unbindOutsideClickListener();
        document.removeEventListener('contextmenu', onDocumentContextMenu);
        if (props.autoZIndex) ZIndex.clear(overlay);
    });
</script>

<template>
    <!-- PrimeVue's Portal: the menu moves to `appendTo` ('body' by default); 'self' keeps it in place. -->
    <Teleport :to="props.appendTo === 'self' ? 'body' : props.appendTo" :disabled="props.appendTo === 'self'">
        <div v-if="visible" :id="menuId" ref="container" v-bind="$attrs" :class="cn('min-w-44 rounded-lg border border-border bg-card p-1 shadow-md', props.class)" data-slot="app-context-menu">
            <TieredMenuSub
                :id="`${menuId}_list`"
                ref="listRef"
                role="menubar"
                :tabindex="props.tabindex"
                aria-orientation="vertical"
                :aria-label="props.ariaLabel"
                :aria-labelledby="props.ariaLabelledby"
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
        </div>
    </Teleport>
</template>
