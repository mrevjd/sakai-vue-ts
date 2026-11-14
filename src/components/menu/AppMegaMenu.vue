<script setup lang="ts">
    import { computed, onBeforeUnmount, ref, shallowRef, useSlots, watch } from 'vue';
    import { IconBars } from '@/components/icons';
    import { isTouchDevice } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { MENU_Z_INDEX, ZIndex } from '@/utils/overlay';
    import AppMegaMenuSub from './AppMegaMenuSub.vue';
    import { createMegaProcessedItems, isMegaGroup, type MegaProcessedItem, type MegaProcessedItemEvent } from './megaProcessed';
    import { itemLabel, isDisabled, isVisible, type MegaMenuItem } from './model';
    import { findLastIndex, isPrintableCharacter } from './processed';
    import { activationTarget } from './slotProps';
    import { useMenuId } from './useMenuId';
    import { useBreakpointQuery } from './useMenuState';

    // PrimeVue 4.5.5's MegaMenu (megamenu/MegaMenu.vue), props, events, slots, state machine and keyboard model ported
    // as is. One root is open at a time (`activeItem`); a root opens on a click or a key, after which hover moves it
    // (`dirty`). Inside an open panel the vertical arrows walk every leaf in order and the horizontal arrows jump
    // between columns. At the `breakpoint` (960px) and narrower the list collapses behind a menu button.
    defineOptions({ inheritAttrs: false });
    const props = withDefaults(
        defineProps<{
            model: MegaMenuItem[];
            orientation?: 'horizontal' | 'vertical';
            breakpoint?: string;
            disabled?: boolean;
            tabindex?: number;
            scrollHeight?: string;
            ariaLabelledby?: string;
            ariaLabel?: string;
            class?: string;
        }>(),
        { orientation: 'horizontal', breakpoint: '960px', disabled: false, tabindex: 0, scrollHeight: '20rem', ariaLabelledby: undefined, ariaLabel: undefined, class: undefined }
    );
    const emit = defineEmits<{ focus: [event: FocusEvent]; blur: [event: FocusEvent] }>();

    // PrimeVue's MegaMenu keeps the focused item's key next to its index, and its Escape leaves parentKey unset.
    interface FocusedItemInfo {
        index: number;
        key: string;
        parentKey?: string;
    }

    const menuId = useMenuId();
    const slots = useSlots();
    const container = ref<HTMLElement | null>(null);
    const menubutton = ref<HTMLElement | null>(null);
    const menubarRef = ref<InstanceType<typeof AppMegaMenuSub> | null>(null);
    const menubar = () => (menubarRef.value?.$el as HTMLElement | undefined) ?? null;

    const mobileActive = ref(false);
    const focused = ref(false);
    const focusedItemInfo = ref<FocusedItemInfo>({ index: -1, key: '', parentKey: '' });
    const activeItem = shallowRef<MegaProcessedItem | null>(null);
    const dirty = ref(false);
    let searchValue = '';
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;
    const queryMatches = useBreakpointQuery(
        () => props.breakpoint,
        () => {
            mobileActive.value = false;
        }
    );

    const horizontal = computed(() => props.orientation === 'horizontal');
    const vertical = computed(() => props.orientation === 'vertical');
    const processedItems = computed(() => createMegaProcessedItems(props.model));
    // With a root open and focus inside its panel, the arrows walk every leaf of every submenu of every column.
    const visibleItems = computed<MegaProcessedItem[]>(() => {
        const open = activeItem.value;
        return open && open.key === focusedItemInfo.value.parentKey ? open.columns.flatMap((column) => column.flatMap((submenu) => submenu.items)) : processedItems.value;
    });
    const focusedItemId = computed(() => (focusedItemInfo.value.key ? `${menuId.value}_${focusedItemInfo.value.key}` : null));

    const isValidItem = (p: MegaProcessedItem | undefined) => !!p && !isDisabled(p.item) && !p.item.separator && isVisible(p.item);
    const isSelected = (p: MegaProcessedItem) => !!activeItem.value && activeItem.value.key === p.key;
    const isItemMatched = (p: MegaProcessedItem) => isValidItem(p) && !!itemLabel(p.item)?.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());
    const findVisibleItem = (index: number): MegaProcessedItem | undefined => visibleItems.value[index];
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

    const focusMenubar = (options?: FocusOptions) => {
        const element = menubar();
        if (element && document.activeElement !== element) element.focus(options);
    };
    const timers = new Set<ReturnType<typeof setTimeout>>();
    function later(run: () => void, delay: number): void {
        const timer = setTimeout(() => {
            timers.delete(timer);
            run();
        }, delay);
        timers.add(timer);
    }

    function scrollInView(): void {
        const id = focusedItemId.value;
        const element = id === null && queryMatches.value ? menubutton.value : id ? menubar()?.querySelector(`[id="${id}"]`) : null;
        element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }

    function changeFocusedItemInfo(index: number): void {
        const processedItem = findVisibleItem(index);
        focusedItemInfo.value.index = index;
        focusedItemInfo.value.key = processedItem ? processedItem.key : '';
        scrollInView();
    }

    function show(): void {
        focusedItemInfo.value = { index: findFirstFocusedItemIndex(), key: '', parentKey: '' };
        focusMenubar();
    }

    // `keepFocus` is a ruled departure for the outside click: PrimeVue refocuses the menu button there too, which pulls
    // focus off whatever the user just clicked. Tab, a leaf click and the toggle still refocus it, as in PrimeVue.
    function hide(_event?: Event, isFocus?: boolean, keepFocus = false): void {
        if (mobileActive.value) {
            mobileActive.value = false;
            if (!keepFocus) later(() => menubutton.value?.focus({ preventScroll: true }), 1);
        }
        activeItem.value = null;
        focusedItemInfo.value = { index: -1, key: '', parentKey: '' };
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
        if (focusedItemInfo.value.index === -1) {
            const index = findFirstFocusedItemIndex();
            const processedItem = findVisibleItem(index);
            focusedItemInfo.value = { index, key: processedItem?.key ?? '', parentKey: processedItem?.parentKey ?? '' };
        }
        emit('focus', event);
    }

    function onBlur(event: FocusEvent): void {
        focused.value = false;
        focusedItemInfo.value = { index: -1, key: '', parentKey: '' };
        searchValue = '';
        dirty.value = false;
        emit('blur', event);
    }

    function onItemChange(event: Pick<MegaProcessedItemEvent, 'processedItem' | 'isFocus'>): void {
        const { index, key, parentKey } = event.processedItem;
        const grouped = isMegaGroup(event.processedItem);
        if (grouped) activeItem.value = event.processedItem;
        focusedItemInfo.value = { index, key, parentKey };
        if (grouped) dirty.value = true;
        if (event.isFocus) focusMenubar();
    }

    function onItemClick(event: MegaProcessedItemEvent): void {
        const { processedItem } = event;
        if (isSelected(processedItem)) {
            const { index, key, parentKey } = processedItem;
            activeItem.value = null;
            focusedItemInfo.value = { index, key, parentKey };
            dirty.value = processedItem.parent !== null;
            if (!mobileActive.value) focusMenubar({ preventScroll: true });
        } else if (isMegaGroup(processedItem)) {
            onItemChange(event);
        } else {
            hide(event.originalEvent);
        }
    }

    function onItemMouseEnter(event: MegaProcessedItemEvent): void {
        if (!mobileActive.value && dirty.value) onItemChange(event);
    }

    function menuButtonKeydown(event: KeyboardEvent): void {
        if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') toggle(event);
    }

    // Horizontal: a first ArrowDown on a closed root opens it and stays on it, the next one enters the panel.
    function onArrowDownKey(event: KeyboardEvent): void {
        if (horizontal.value) {
            const open = activeItem.value;
            if (open && open.key === focusedItemInfo.value.key) {
                focusedItemInfo.value = { index: -1, key: '', parentKey: open.key };
            } else {
                const processedItem = findVisibleItem(focusedItemInfo.value.index);
                if (processedItem && isMegaGroup(processedItem)) {
                    onItemChange({ processedItem });
                    focusedItemInfo.value = { index: -1, key: processedItem.key, parentKey: processedItem.parentKey };
                    searchValue = '';
                }
            }
        }
        changeFocusedItemInfo(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
        event.preventDefault();
    }

    function onArrowUpKey(event: KeyboardEvent): void {
        if (event.altKey && horizontal.value) {
            if (focusedItemInfo.value.index !== -1) {
                const processedItem = findVisibleItem(focusedItemInfo.value.index);
                const open = activeItem.value;
                if (!isMegaGroup(processedItem) && open) {
                    if (focusedItemInfo.value.index === 0) {
                        focusedItemInfo.value = { index: open.index, key: open.key, parentKey: open.parentKey };
                        activeItem.value = null;
                    } else {
                        changeFocusedItemInfo(findFirstItemIndex());
                    }
                }
            }
        } else {
            changeFocusedItemInfo(focusedItemInfo.value.index !== -1 ? findPrevItemIndex(focusedItemInfo.value.index) : findLastFocusedItemIndex());
        }
        event.preventDefault();
    }

    function onArrowLeftKey(event: KeyboardEvent): void {
        const processedItem = findVisibleItem(focusedItemInfo.value.index);
        if (processedItem && isMegaGroup(processedItem)) {
            if (horizontal.value) changeFocusedItemInfo(focusedItemInfo.value.index !== -1 ? findPrevItemIndex(focusedItemInfo.value.index) : findLastFocusedItemIndex());
        } else if (processedItem) {
            const open = activeItem.value;
            // Vertical: ArrowLeft from the first column closes the panel back onto its root.
            if (vertical.value && open && processedItem.columnIndex === 0) {
                focusedItemInfo.value = { index: open.index, key: open.key, parentKey: open.parentKey };
                activeItem.value = null;
            }
            const itemIndex = visibleItems.value.findIndex((p) => p.columnIndex === processedItem.columnIndex - 1);
            if (itemIndex !== -1) changeFocusedItemInfo(itemIndex);
        }
        event.preventDefault();
    }

    // Vertical: a first ArrowRight on a closed root opens it and stays on it, the next one enters the panel.
    function onArrowRightKey(event: KeyboardEvent): void {
        const processedItem = findVisibleItem(focusedItemInfo.value.index);
        if (processedItem && isMegaGroup(processedItem)) {
            if (vertical.value) {
                const open = activeItem.value;
                if (open && open.key === processedItem.key) {
                    focusedItemInfo.value = { index: -1, key: '', parentKey: open.key };
                } else {
                    onItemChange({ processedItem });
                    focusedItemInfo.value = { index: -1, key: processedItem.key, parentKey: processedItem.parentKey };
                    searchValue = '';
                }
            }
            changeFocusedItemInfo(focusedItemInfo.value.index !== -1 ? findNextItemIndex(focusedItemInfo.value.index) : findFirstFocusedItemIndex());
        } else if (processedItem) {
            const itemIndex = visibleItems.value.findIndex((p) => p.columnIndex === processedItem.columnIndex + 1);
            if (itemIndex !== -1) changeFocusedItemInfo(itemIndex);
        }
        event.preventDefault();
    }

    function onEnterKey(event: KeyboardEvent): void {
        if (focusedItemInfo.value.index !== -1) {
            const id = focusedItemId.value;
            if (id) activationTarget(menubar()?.querySelector<HTMLElement>(`[id="${id}"]`))?.click();
            if (!isMegaGroup(visibleItems.value[focusedItemInfo.value.index])) changeFocusedItemInfo(findFirstFocusedItemIndex());
        }
        event.preventDefault();
    }

    function onEscapeKey(event: KeyboardEvent): void {
        const open = activeItem.value;
        if (open) {
            focusedItemInfo.value = { index: open.index, key: open.key };
            activeItem.value = null;
        }
        event.preventDefault();
    }

    function onTabKey(): void {
        if (focusedItemInfo.value.index !== -1) {
            const processedItem = findVisibleItem(focusedItemInfo.value.index);
            if (processedItem && !isMegaGroup(processedItem)) onItemChange({ processedItem });
        }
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
        if (itemIndex !== -1) changeFocusedItemInfo(itemIndex);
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
                changeFocusedItemInfo(findFirstItemIndex());
                event.preventDefault();
                break;
            case 'End':
                changeFocusedItemInfo(findLastItemIndex());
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

    // The outside click and resize listeners live while a root is open.
    watch(activeItem, (open) => {
        if (open) {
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
        clearTimeout(searchTimeout);
        ZIndex.clear(menubar());
    });

    const buttonClass = 'size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';
    const rootListClass = computed(() => {
        if (!queryMatches.value) return vertical.value ? 'w-full' : '';
        return 'absolute top-full left-0 z-20 mt-1 w-full rounded-lg border border-border bg-card p-1 shadow-md';
    });
</script>

<template>
    <div
        :id="menuId"
        ref="container"
        v-bind="$attrs"
        :class="cn('relative flex gap-2 rounded-lg border border-border bg-card p-1', vertical ? 'inline-flex w-56 flex-col items-stretch' : 'items-center', props.class)"
        data-slot="app-mega-menu"
        :data-orientation="props.orientation"
        :data-mobile="queryMatches"
        :data-mobile-active="mobileActive"
    >
        <div v-if="slots.start" class="flex items-center" data-slot="app-mega-menu-start"><slot name="start" /></div>
        <!-- PrimeVue's .p-megamenu-button is display none above the breakpoint, so a slotted button bound to this class hides too. -->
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
                data-slot="app-mega-menu-button"
                @click="toggle($event)"
                @keydown="menuButtonKeydown($event)"
            >
                <slot :name="slots.buttonicon ? 'buttonicon' : 'menubuttonicon'"><IconBars class="size-4" /></slot>
            </a>
        </slot>
        <AppMegaMenuSub
            :id="`${menuId}_list`"
            ref="menubarRef"
            v-show="!queryMatches || mobileActive"
            :tabindex="props.disabled ? -1 : props.tabindex"
            role="menubar"
            :aria-label="props.ariaLabel"
            :aria-labelledby="props.ariaLabelledby"
            :aria-disabled="props.disabled || undefined"
            :aria-orientation="props.orientation"
            :aria-activedescendant="focused ? (focusedItemId ?? undefined) : undefined"
            :menu-id="menuId"
            :focused-item-id="focused ? focusedItemId : null"
            :items="processedItems"
            :horizontal="horizontal"
            :templates="slots"
            :active-item="activeItem"
            :mobile="queryMatches"
            :mobile-active="mobileActive"
            :level="0"
            :class="rootListClass"
            :style="{ maxHeight: props.scrollHeight, overflow: 'auto' }"
            @focus="onFocus"
            @blur="onBlur"
            @keydown="onKeyDown"
            @item-click="onItemClick"
            @item-mouseenter="onItemMouseEnter"
        />
        <div v-if="slots.end" class="ml-auto flex items-center" data-slot="app-mega-menu-end"><slot name="end" /></div>
    </div>
</template>
