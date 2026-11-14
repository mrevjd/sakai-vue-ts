<script setup lang="ts">
    import { onBeforeUnmount, onMounted, ref, shallowRef, useSlots, watch } from 'vue';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { absolutePosition, getOuterWidth, MENU_Z_INDEX, ZIndex } from '@/utils/overlay';
    import MenuListItem from './MenuListItem.vue';
    import { isMenuItemDisabled as isDisabled, isMenuItemVisible, menuItemLabel as itemLabel, type MenuModelItem } from './model';
    import { activationTarget, type MenuItemEvent } from './slotProps';
    import { useMenuId } from './useMenuId';

    // PrimeVue 4.5.5's Menu (menu/index.mjs), props, events, slots and keyboard model ported as is. Inline, the list
    // is the one tab stop and points at the focused item through aria-activedescendant. With `popup` it is an overlay
    // opened by `toggle(event)` on a ref, under `event.currentTarget` (or an explicit target), closed by an item
    // click, an outside click, Escape, Tab, Alt+ArrowUp, a scroll of the anchor's scrollable ancestors or a resize.
    defineOptions({ inheritAttrs: false });
    const props = withDefaults(
        defineProps<{
            model: MenuModelItem[];
            popup?: boolean;
            appendTo?: string | HTMLElement;
            autoZIndex?: boolean;
            baseZIndex?: number;
            tabindex?: number;
            ariaLabel?: string;
            ariaLabelledby?: string;
            class?: string;
        }>(),
        { popup: false, appendTo: 'body', autoZIndex: true, baseZIndex: 0, tabindex: 0, ariaLabel: undefined, ariaLabelledby: undefined, class: undefined }
    );
    const emit = defineEmits<{ show: []; hide: []; focus: [event: FocusEvent]; blur: [event: FocusEvent] }>();
    const slots = useSlots();

    const menuId = useMenuId();
    const container = ref<HTMLElement | null>(null);
    const list = ref<HTMLUListElement | null>(null);
    const overlayVisible = ref(false);
    const target = shallowRef<HTMLElement | null>(null);
    const focused = ref(false);
    // PrimeVue keeps the focused item's element id here, -1 for none.
    const focusedOptionIndex = ref<string | -1>(-1);

    const itemId = (...indexes: number[]) => [menuId.value, ...indexes].join('_');
    const enabledItems = () => Array.from(container.value?.querySelectorAll<HTMLElement>('[role=menuitem][data-disabled=false]') ?? []);

    // @primeuix/utils focus: a no-op when the element already has focus.
    function focusElement(element: HTMLElement | null | undefined): void {
        if (element && document.activeElement !== element) element.focus();
    }

    function changeFocusedOptionIndex(index: number): void {
        const links = enabledItems();
        const order = index >= links.length ? links.length - 1 : index < 0 ? 0 : index;
        const link = links[order];
        if (order > -1 && link) focusedOptionIndex.value = link.id;
    }

    // No wrap at either end: an unknown current item counts as the first, and changeFocusedOptionIndex clamps.
    function findOptionIndex(offset: 1 | -1): number {
        const matched = enabledItems().findIndex((link) => link.id === focusedOptionIndex.value);
        return matched > -1 ? matched + offset : 0;
    }

    function show(event: Event, explicitTarget?: HTMLElement): void {
        overlayVisible.value = true;
        target.value = explicitTarget ?? (event.currentTarget as HTMLElement | null);
    }

    function hide(): void {
        overlayVisible.value = false;
        target.value = null;
    }

    function toggle(event: Event, explicitTarget?: HTMLElement): void {
        if (overlayVisible.value) hide();
        else show(event, explicitTarget);
    }

    defineExpose({ toggle, show, hide });

    // PrimeVue's Menu calls the command with the Menuitem's event, so it carries the item's element id too.
    function onItemClick(event: MenuItemEvent): void {
        const { item } = event;
        // PrimeVue relies on pointer-events: none here, but an assistive-technology click still arrives, so a disabled
        // url item cancels it too and its href is never followed.
        if (isDisabled(item)) {
            event.originalEvent.preventDefault();
            return;
        }
        item.command?.(event);
        if (overlayVisible.value) hide();
        if (!props.popup && focusedOptionIndex.value !== event.id) focusedOptionIndex.value = event.id;
    }

    function onItemMouseMove(event: MenuItemEvent): void {
        if (focused.value) focusedOptionIndex.value = event.id;
    }

    function onListFocus(event: FocusEvent): void {
        focused.value = true;
        if (!props.popup) changeFocusedOptionIndex(0);
        emit('focus', event);
    }

    function onListBlur(event: FocusEvent): void {
        focused.value = false;
        focusedOptionIndex.value = -1;
        emit('blur', event);
    }

    function onEnterKey(event: KeyboardEvent): void {
        const element = list.value?.querySelector<HTMLElement>(`[id="${focusedOptionIndex.value}"]`);
        if (props.popup) focusElement(target.value);
        activationTarget(element)?.click();
        event.preventDefault();
    }

    function onListKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                changeFocusedOptionIndex(findOptionIndex(1));
                event.preventDefault();
                break;
            case 'ArrowUp':
                if (event.altKey && props.popup) {
                    focusElement(target.value);
                    hide();
                } else {
                    changeFocusedOptionIndex(findOptionIndex(-1));
                }
                event.preventDefault();
                break;
            case 'Home':
                changeFocusedOptionIndex(0);
                event.preventDefault();
                break;
            case 'End':
                changeFocusedOptionIndex(enabledItems().length - 1);
                event.preventDefault();
                break;
            case 'Enter':
            case 'NumpadEnter':
            case 'Space':
                onEnterKey(event);
                break;
            // PrimeVue's Escape falls through to its Tab case.
            case 'Escape':
                if (props.popup) {
                    focusElement(target.value);
                    hide();
                }
                if (overlayVisible.value) hide();
                break;
            case 'Tab':
                if (overlayVisible.value) hide();
                break;
        }
    }

    // The items are native buttons where PrimeVue's are anchors, and a button focused by a mouse click would still
    // click itself on the Space keyup after onListKeyDown has already clicked it.
    function onListKeyUp(event: KeyboardEvent): void {
        if (event.code === 'Space') event.preventDefault();
    }

    // Open popup: a click outside it and its anchor closes it. Inline: the same click forgets the clicked item.
    function onOutsideClick(event: MouseEvent): void {
        const clicked = event.target as Node;
        const isOutsideContainer = !!container.value && !container.value.contains(clicked);
        const isOutsideTarget = !(target.value && (target.value === clicked || target.value.contains(clicked)));
        if (overlayVisible.value && isOutsideContainer && isOutsideTarget) hide();
        else if (!props.popup && isOutsideContainer && isOutsideTarget) focusedOptionIndex.value = -1;
    }
    const bindOutsideClickListener = () => document.addEventListener('click', onOutsideClick, true);
    const unbindOutsideClickListener = () => document.removeEventListener('click', onOutsideClick, true);

    // PrimeVue's ConnectedOverlayScrollHandler and resize listener, both a plain hide for Menu.
    useHideOnScrollOrResize(target, () => props.popup && overlayVisible.value, hide);

    // PrimeVue's overlay enter and leave hooks, run once the popup is in or out of the DOM.
    let overlay: HTMLElement | null = null;
    watch(
        overlayVisible,
        (visible) => {
            if (!props.popup) return;
            if (visible && container.value) {
                overlay = container.value;
                overlay.style.position = 'absolute';
                overlay.style.top = '0';
                if (target.value) {
                    absolutePosition(overlay, target.value);
                    if (getOuterWidth(target.value) > getOuterWidth(overlay)) overlay.style.minWidth = `${getOuterWidth(target.value)}px`;
                }
                bindOutsideClickListener();
                if (props.autoZIndex) ZIndex.set('menu', overlay, props.baseZIndex || MENU_Z_INDEX);
                focusElement(list.value);
                emit('show');
            } else if (!visible) {
                unbindOutsideClickListener();
                emit('hide');
                if (props.autoZIndex) ZIndex.clear(overlay);
                overlay = null;
            }
        },
        { flush: 'post' }
    );

    onMounted(() => {
        if (!props.popup) bindOutsideClickListener();
    });
    onBeforeUnmount(() => {
        unbindOutsideClickListener();
        if (props.autoZIndex) ZIndex.clear(overlay);
    });
</script>

<template>
    <!-- PrimeVue's Portal: a popup moves to `appendTo` ('body' by default); 'self' and the inline menu stay in place. -->
    <Teleport :to="props.appendTo === 'self' ? 'body' : props.appendTo" :disabled="!props.popup || props.appendTo === 'self'">
        <div v-if="props.popup ? overlayVisible : true" :id="menuId" ref="container" v-bind="$attrs" :class="cn('min-w-40 rounded-lg border border-border bg-card p-1', props.popup && 'shadow-md', props.class)" data-slot="menu">
            <div v-if="slots.start" data-slot="menu-start"><slot name="start" /></div>
            <ul
                :id="`${menuId}_list`"
                ref="list"
                role="menu"
                :tabindex="props.tabindex"
                :aria-activedescendant="focused && focusedOptionIndex !== -1 ? focusedOptionIndex : undefined"
                :aria-label="props.ariaLabel"
                :aria-labelledby="props.ariaLabelledby"
                class="flex flex-col gap-0.5 outline-none"
                data-slot="menu-list"
                @focus="onListFocus"
                @blur="onListBlur"
                @keydown="onListKeyDown"
                @keyup="onListKeyUp"
            >
                <!-- Indexed over the whole model, as PrimeVue's ids are, so hiding an item does not renumber the rest. -->
                <template v-for="(item, index) in props.model" :key="`${itemLabel(item)}${index}`">
                    <template v-if="item.items && isMenuItemVisible(item) && !item.separator">
                        <li :id="itemId(index)" role="none" :class="cn('px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase', item.class)" data-slot="menu-group-label">
                            <slot :name="slots.submenulabel ? 'submenulabel' : 'submenuheader'" :item="item">{{ itemLabel(item) }}</slot>
                        </li>
                        <template v-for="(child, childIndex) in item.items" :key="`${itemLabel(child)}${index}_${childIndex}`">
                            <MenuListItem
                                v-if="isMenuItemVisible(child) && !child.separator"
                                :id="itemId(index, childIndex)"
                                :item="child"
                                :templates="slots"
                                :focused-option-id="focusedOptionIndex === -1 ? null : focusedOptionIndex"
                                @item-click="onItemClick"
                                @item-mousemove="onItemMouseMove"
                            />
                            <!-- PrimeVue's template gives a child separator its own style but its group's class. -->
                            <li v-else-if="isMenuItemVisible(child) && child.separator" role="separator" :class="cn('my-1 border-t border-border', item.class)" :style="child.style" />
                        </template>
                    </template>
                    <li v-else-if="isMenuItemVisible(item) && item.separator" role="separator" :class="cn('my-1 border-t border-border', item.class)" :style="item.style" />
                    <MenuListItem
                        v-else-if="isMenuItemVisible(item)"
                        :id="itemId(index)"
                        :item="item"
                        :templates="slots"
                        :focused-option-id="focusedOptionIndex === -1 ? null : focusedOptionIndex"
                        @item-click="onItemClick"
                        @item-mousemove="onItemMouseMove"
                    />
                </template>
            </ul>
            <div v-if="slots.end" data-slot="menu-end"><slot name="end" /></div>
        </div>
    </Teleport>
</template>
