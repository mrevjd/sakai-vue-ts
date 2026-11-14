<script setup lang="ts">
    import { onBeforeUnmount, ref, useSlots, watch } from 'vue';
    import { IconBars } from '@/components/icons';
    import { isTouchDevice } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { MENU_Z_INDEX, ZIndex } from '@/utils/overlay';
    import AppMenubarSub from './AppMenubarSub.vue';
    import type { MenuModelItem } from './model';
    import { isPrintableCharacter, type ProcessedMenuItemEvent } from './processed';
    import { activationTarget } from './slotProps';
    import { useMenuId } from './useMenuId';
    import { focusElement, initialFocusedItemInfo, useBreakpointQuery, useMenuState } from './useMenuState';

    // PrimeVue 4.5.5's Menubar (menubar/Menubar.vue), props, events, slots, state machine and keyboard model ported
    // as is. The root items sit in one horizontal menubar list, the one tab stop, driven through
    // aria-activedescendant; a group opens on a click or a key, after which hover moves the open path. At the
    // `breakpoint` (960px) and narrower the list collapses behind a menu button and opens as a stack.
    defineOptions({ inheritAttrs: false });
    const props = withDefaults(defineProps<{ model: MenuModelItem[]; buttonProps?: Record<string, unknown>; breakpoint?: string; ariaLabelledby?: string; ariaLabel?: string; class?: string }>(), {
        buttonProps: undefined,
        breakpoint: '960px',
        ariaLabelledby: undefined,
        ariaLabel: undefined,
        class: undefined
    });
    const emit = defineEmits<{ focus: [event: FocusEvent]; blur: [event: FocusEvent] }>();

    const menuId = useMenuId();
    const slots = useSlots();
    const container = ref<HTMLElement | null>(null);
    const menubutton = ref<HTMLElement | null>(null);
    const menubarRef = ref<InstanceType<typeof AppMenubarSub> | null>(null);
    const menubar = () => (menubarRef.value?.$el as HTMLElement | undefined) ?? null;

    const mobileActive = ref(false);
    const focused = ref(false);
    const dirty = ref(false);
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
    } = useMenuState(() => props.model, menuId, menubar);
    // PrimeVue closes the stack whenever the breakpoint flips.
    const queryMatches = useBreakpointQuery(
        () => props.breakpoint,
        () => {
            mobileActive.value = false;
        }
    );

    const focusMenubar = () => focusElement(menubar());
    // PrimeVue's timers, kept so an unmount cancels them instead of focusing a detached element.
    const timers = new Set<ReturnType<typeof setTimeout>>();
    function later(run: () => void, delay: number): void {
        const timer = setTimeout(() => {
            timers.delete(timer);
            run();
        }, delay);
        timers.add(timer);
    }

    function show(): void {
        focusMenubar();
    }

    // `keepFocus` is a ruled departure for the outside click: PrimeVue refocuses the menu button there too, which pulls
    // focus off whatever the user just clicked. Tab, a leaf click and the toggle still refocus it, as in PrimeVue.
    function hide(_event?: Event, isFocus?: boolean, keepFocus = false): void {
        if (mobileActive.value) {
            mobileActive.value = false;
            if (!keepFocus) later(() => focusElement(menubutton.value), 0);
        }
        activeItemPath.value = [];
        focusedItemInfo.value = initialFocusedItemInfo();
        if (isFocus) focusMenubar();
        dirty.value = false;
    }

    function toggle(event: Event): void {
        if (mobileActive.value) {
            mobileActive.value = false;
            ZIndex.clear(menubar());
            hide();
        } else {
            mobileActive.value = true;
            ZIndex.set('menu', menubar(), MENU_Z_INDEX);
            later(show, 1);
        }
        bindOutsideClickListener();
        event.preventDefault();
    }

    function onFocus(event: FocusEvent): void {
        focused.value = true;
        if (focusedItemInfo.value.index === -1) focusedItemInfo.value = { index: findFirstFocusedItemIndex(), level: 0, parentKey: '' };
        emit('focus', event);
    }

    function onBlur(event: FocusEvent): void {
        focused.value = false;
        focusedItemInfo.value = initialFocusedItemInfo();
        resetSearch();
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
        // Below the breakpoint the pointer passing over other items leaves the clicked path alone.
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
            mobileActive.value = false;
            focusMenubar();
        }
    }

    function onItemMouseEnter(event: ProcessedMenuItemEvent): void {
        if (dirty.value) onItemChange(event, 'hover');
    }

    function onItemMouseMove(event: ProcessedMenuItemEvent): void {
        if (focused.value) changeFocusedItemIndex(event.processedItem.index);
    }

    function menuButtonKeydown(event: KeyboardEvent): void {
        if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') toggle(event);
    }

    // On a root item the vertical arrows open its group, ArrowDown onto the first item and ArrowUp onto the last.
    function onArrowDownKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (processedItem && processedItem.parent === null) {
            if (isGroup(processedItem)) {
                onItemChange({ processedItem });
                focusedItemInfo.value = { index: -1, parentKey: processedItem.key };
                onArrowRightKey(event);
            }
        } else {
            changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
        }
        event.preventDefault();
    }

    function onArrowUpKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        if (!processedItem || processedItem.parent === null) {
            if (isGroup(processedItem)) {
                onItemChange({ processedItem });
                focusedItemInfo.value = { index: -1, parentKey: processedItem.key };
                changeFocusedItemIndex(findLastItemIndex());
            }
        } else {
            const parentItem = activeItemPath.value.find((p) => p.key === processedItem.parentKey);
            // PrimeVue compares the raw index with 0, so a first item that is a separator or disabled does not count.
            if (focusedItemInfo.value.index === 0) {
                focusedItemInfo.value = { index: -1, parentKey: parentItem ? parentItem.parentKey : '' };
                resetSearch();
                onArrowLeftKey(event);
                activeItemPath.value = activeItemPath.value.filter((p) => p.parentKey !== focusedItemInfo.value.parentKey);
            } else {
                changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findPrevItemIndex(focusedItemInfo.value.index) : findLastFocusedItemIndex());
            }
        }
        event.preventDefault();
    }

    // Inside a submenu ArrowLeft closes it onto its parent; on the root list it moves to the previous root item.
    function onArrowLeftKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        const parentItem = processedItem ? activeItemPath.value.find((p) => p.key === processedItem.parentKey) : undefined;
        if (parentItem) {
            onItemChange({ processedItem: parentItem });
            activeItemPath.value = activeItemPath.value.filter((p) => p.parentKey !== focusedItemInfo.value.parentKey);
        } else {
            changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findPrevItemIndex(focusedItemInfo.value.index) : findLastFocusedItemIndex());
        }
        event.preventDefault();
    }

    // Inside a submenu ArrowRight opens a group onto its first item (and does nothing on a leaf, without even
    // preventing the default, as PrimeVue); on the root list it moves to the next root item.
    function onArrowRightKey(event: KeyboardEvent): void {
        const processedItem = visibleItems.value[focusedItemInfo.value.index];
        const parentItem = processedItem ? activeItemPath.value.find((p) => p.key === processedItem.parentKey) : undefined;
        if (parentItem) {
            if (isGroup(processedItem)) {
                onItemChange({ processedItem });
                focusedItemInfo.value = { index: -1, parentKey: processedItem.key };
                onArrowDownKey(event);
            }
        } else {
            changeFocusedItemIndex(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
            event.preventDefault();
        }
    }

    function onEnterKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.index !== -1) {
            const id = focusedItemId.value;
            if (id) activationTarget(menubar()?.querySelector<HTMLElement>(`[id="${id}"]`))?.click();
            if (!isGroup(visibleItems.value[focusedItemInfo.value.index])) focusedItemInfo.value.index = findFirstFocusedItemIndex();
        }
        event.preventDefault();
    }

    function onEscapeKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.level !== 0) {
            const { parentKey } = focusedItemInfo.value;
            hide(event, false);
            focusedItemInfo.value = { index: Number(parentKey.split('_')[0]), level: 0, parentKey: '' };
        }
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

    // The capture phase sees the click before any handler inside the page can stop it; the click still goes on.
    let outsideClickBound = false;
    function onOutsideClick(event: MouseEvent): void {
        if (container.value && !container.value.contains(event.target as Node)) hide(undefined, false, true);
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

    function onResize(event: Event): void {
        if (!isTouchDevice()) hide(event, true);
        mobileActive.value = false;
    }

    // The outside click and resize listeners live while a path is open.
    watch(activeItemPath, (path) => {
        if (path.length > 0) {
            bindOutsideClickListener();
            window.addEventListener('resize', onResize);
        } else {
            unbindOutsideClickListener();
            window.removeEventListener('resize', onResize);
        }
    });

    onBeforeUnmount(() => {
        mobileActive.value = false;
        unbindOutsideClickListener();
        window.removeEventListener('resize', onResize);
        for (const timer of timers) clearTimeout(timer);
        ZIndex.clear(menubar());
    });

    const buttonClass = 'size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';
</script>

<template>
    <div :id="menuId" ref="container" v-bind="$attrs" :class="cn('relative flex items-center gap-2 rounded-lg border border-border bg-card p-1', props.class)" data-slot="app-menubar" :data-mobile="queryMatches" :data-mobile-active="mobileActive">
        <div v-if="slots.start" class="flex items-center" data-slot="app-menubar-start"><slot name="start" /></div>
        <!-- PrimeVue's .p-menubar-button is display none above the breakpoint, so a slotted button bound to this class hides too. -->
        <slot :id="menuId" :name="slots.button ? 'button' : 'menubutton'" :class="cn(queryMatches ? 'flex' : 'hidden', buttonClass)" :toggleCallback="(event: Event) => toggle(event)">
            <a
                v-if="props.model && props.model.length > 0"
                v-show="queryMatches"
                ref="menubutton"
                role="button"
                tabindex="0"
                :class="cn('flex cursor-pointer', buttonClass)"
                :aria-haspopup="props.model.length > 0"
                :aria-expanded="mobileActive"
                :aria-controls="menuId"
                aria-label="Navigation"
                data-slot="app-menubar-button"
                v-bind="props.buttonProps"
                @click="toggle($event)"
                @keydown="menuButtonKeydown($event)"
            >
                <slot :name="slots.buttonicon ? 'buttonicon' : 'menubuttonicon'"><IconBars class="size-4" /></slot>
            </a>
        </slot>
        <AppMenubarSub
            :id="`${menuId}_list`"
            ref="menubarRef"
            v-show="!queryMatches || mobileActive"
            role="menubar"
            tabindex="0"
            :aria-activedescendant="focused ? (focusedItemId ?? undefined) : undefined"
            :aria-labelledby="props.ariaLabelledby"
            :aria-label="props.ariaLabel"
            :menu-id="menuId"
            :focused-item-id="focused ? focusedItemId : null"
            :items="processedItems"
            :level="0"
            :active-item-path="activeItemPath"
            :templates="slots"
            :mobile="queryMatches"
            @focus="onFocus"
            @blur="onBlur"
            @keydown="onKeyDown"
            @item-click="onItemClick"
            @item-mouseenter="onItemMouseEnter"
            @item-mousemove="onItemMouseMove"
        />
        <div v-if="slots.end" class="ml-auto flex items-center" data-slot="app-menubar-end"><slot name="end" /></div>
    </div>
</template>
