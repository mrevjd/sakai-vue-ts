<script setup lang="ts">
    import { ref, shallowRef, useSlots } from 'vue';
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import { equals } from '@/utils/equals';
    import MenuItemContent from './MenuItemContent.vue';
    import PanelMenuList from './PanelMenuList.vue';
    import { itemLabel, isDisabled, isVisible, itemStyle, resolve, runCommand, type MenuModelItem } from './model';
    import type { PanelHeaderFocusEvent } from './processed';
    import { itemIconProps, itemLabelProps } from './slotProps';
    import { useMenuId } from './useMenuId';

    // PrimeVue 4.5.5's PanelMenu (panelmenu/index.mjs): an accordion by default, where opening one root panel closes
    // the open one, and `multiple` lets several stay open. Each enabled header is a tab stop with ArrowUp, ArrowDown,
    // Home and End between headers; ArrowDown on an open header enters its tree (PanelMenuList). With `expandedKeys`
    // (v-model:expandedKeys) the open panels and groups are the model items whose `key` is set there, and every
    // toggle asks for new keys through update:expandedKeys instead of opening anything itself.
    defineOptions({ name: 'PanelMenu' });
    const props = withDefaults(defineProps<{ model: MenuModelItem[]; expandedKeys?: Record<string, boolean> | null; multiple?: boolean; tabindex?: number; class?: string }>(), {
        expandedKeys: null,
        multiple: false,
        tabindex: 0,
        class: undefined
    });
    const emit = defineEmits<{
        'update:expandedKeys': [keys: Record<string, boolean>];
        'panel-open': [event: { originalEvent: Event; item: MenuModelItem }];
        'panel-close': [event: { originalEvent: Event; item: MenuModelItem }];
    }>();

    const menuId = useMenuId();
    const slots = useSlots();
    const root = ref<HTMLElement | null>(null);
    // Compared with PrimeVue's deep `equals`, not by identity, so a model rebuilt with equal content keeps the open
    // panels. shallowRef keeps the model's own objects rather than reactive copies of them.
    const activeItem = shallowRef<MenuModelItem | null>(null);
    const activeItems = shallowRef<MenuModelItem[]>([]);

    const panelId = (index: number) => `${menuId.value}_${index}`;
    const headerId = (index: number) => `${panelId(index)}_header`;
    const contentId = (index: number) => `${panelId(index)}_content`;
    // PrimeVue returns the expandedKeys entry as it is, so an unlisted key is `undefined`, not `false`.
    function isItemActive(item: MenuModelItem): boolean | undefined {
        if (props.expandedKeys) return item.key === undefined ? undefined : props.expandedKeys[item.key];
        return props.multiple ? activeItems.value.some((active) => equals(item, active)) : equals(item, activeItem.value);
    }

    function changeExpandedKeys({ item, expanded = false }: { item: MenuModelItem; expanded?: boolean }): void {
        if (!props.expandedKeys) return;
        const keys = { ...props.expandedKeys };
        // A kept departure: PrimeVue writes keys[item.key] even for an item with no key, storing keys['undefined'],
        // which then reads as open for every keyless item at once. The port leaves keyless items out of the keys.
        if (item.key !== undefined) {
            if (expanded) keys[item.key] = true;
            else delete keys[item.key];
        }
        emit('update:expandedKeys', keys);
    }

    function changeActiveItem(event: Event, item: MenuModelItem): void {
        if (isDisabled(item)) return;
        const active = isItemActive(item);
        activeItem.value = activeItem.value && equals(item, activeItem.value) ? null : item;
        if (props.multiple) activeItems.value = activeItems.value.some((active) => equals(item, active)) ? activeItems.value.filter((active) => !equals(item, active)) : [...activeItems.value, item];
        changeExpandedKeys({ item, expanded: !active });
        if (active) emit('panel-close', { originalEvent: event, item });
        else emit('panel-open', { originalEvent: event, item });
    }

    function onHeaderClick(event: Event, item: MenuModelItem): void {
        if (isDisabled(item)) {
            event.preventDefault();
            return;
        }
        runCommand(item, event);
        changeActiveItem(event, item);
        (event.currentTarget as HTMLElement).focus();
    }

    // Headers are native buttons where PrimeVue's are `div role="button"`; onHeaderKeyDown clicks on the Space
    // keydown, so the keyup must not let the button click itself a second time.
    function onHeaderKeyUp(event: KeyboardEvent): void {
        if (event.code === 'Space') event.preventDefault();
    }

    const PANEL = '[data-slot=panel-menu-panel]';
    const headerOf = (panel: Element | null | undefined) => panel?.querySelector<HTMLElement>(':scope > [data-slot=panel-menu-header]') ?? null;
    const isDisabledHeader = (header: HTMLElement) => header.dataset.disabled === 'true';
    const treeAfter = (header: HTMLElement | null) => (header?.dataset.active === 'true' ? (header.nextElementSibling?.querySelector<HTMLElement>('[role=tree]') ?? null) : null);

    function findNextHeader(panel: Element | null | undefined, selfCheck = false): HTMLElement | null {
        const header = headerOf(selfCheck ? panel : panel?.nextElementSibling);
        return header && isDisabledHeader(header) ? findNextHeader(header.parentElement) : header;
    }

    function findPrevHeader(panel: Element | null | undefined, selfCheck = false): HTMLElement | null {
        const header = headerOf(selfCheck ? panel : panel?.previousElementSibling);
        return header && isDisabledHeader(header) ? findPrevHeader(header.parentElement) : header;
    }

    const findFirstHeader = () => findNextHeader(root.value?.firstElementChild, true);
    const findLastHeader = () => findPrevHeader(root.value?.lastElementChild, true);

    // From a header or from a tree that ran off an end: the panel's own header, the next one or the previous one,
    // wrapping to the first or last.
    function updateFocusedHeader(from: HTMLElement, focusOnNext?: boolean, selfCheck?: boolean): void {
        const panel = from.closest(PANEL);
        const header = selfCheck ? headerOf(panel) : focusOnNext ? findNextHeader(panel) : findPrevHeader(panel);
        (header ?? (focusOnNext ? findFirstHeader() : findLastHeader()))?.focus();
    }

    function onTreeHeaderFocus(event: PanelHeaderFocusEvent): void {
        updateFocusedHeader(event.tree, event.focusOnNext, event.selfCheck);
    }

    function onHeaderKeyDown(event: KeyboardEvent, item: MenuModelItem): void {
        const header = event.currentTarget as HTMLElement;
        switch (event.code) {
            case 'ArrowDown': {
                const tree = treeAfter(header);
                if (tree) tree.focus();
                else updateFocusedHeader(header, true);
                event.preventDefault();
                break;
            }
            case 'ArrowUp': {
                const tree = treeAfter(findPrevHeader(header.closest(PANEL)) ?? findLastHeader());
                if (tree) tree.focus();
                else updateFocusedHeader(header, false);
                event.preventDefault();
                break;
            }
            case 'Home':
                findFirstHeader()?.focus();
                event.preventDefault();
                break;
            case 'End':
                findLastHeader()?.focus();
                event.preventDefault();
                break;
            case 'Enter':
            case 'NumpadEnter':
            case 'Space':
                // Default prevented first, so a button's own Enter or Space activation does not click a second time.
                // A slotted header has no link of its own to click, so it toggles directly, as PrimeVue's does.
                // A header with a url clicks its link, as PrimeVue's onHeaderEnterKey clicks its headerlink.
                event.preventDefault();
                if (slots.item) onHeaderClick(event, item);
                else (header.querySelector<HTMLElement>(':scope > [data-slot=panel-menu-header-link]') ?? header).click();
                break;
        }
    }

    // PrimeVue hands a root header's item slot only the icon and label bundles: the header itself is the action.
    const headerSlotProps = () => ({ icon: itemIconProps(), label: itemLabelProps() });
    const headerClass = 'flex w-full items-center gap-2 rounded-lg px-4 py-3 text-left text-sm font-semibold hover:bg-muted focus-visible:outline-none disabled:opacity-50';
</script>

<template>
    <div :id="menuId" ref="root" :class="cn('flex flex-col gap-2', props.class)" data-slot="panel-menu">
        <template v-for="(item, index) in props.model" :key="panelId(index)">
            <div v-if="isVisible(item)" class="rounded-lg border border-border bg-card" :style="itemStyle(item)" data-slot="panel-menu-panel">
                <!-- With an item slot the header is PrimeVue's own <div role="button">, holding the handlers, and the slot draws inside it. -->
                <div
                    v-if="slots.item"
                    :id="headerId(index)"
                    role="button"
                    :tabindex="isDisabled(item) ? -1 : props.tabindex"
                    :aria-label="itemLabel(item)"
                    :aria-expanded="isItemActive(item)"
                    :aria-controls="item.items ? contentId(index) : undefined"
                    :aria-disabled="isDisabled(item) || undefined"
                    :data-active="isItemActive(item)"
                    :data-disabled="!!isDisabled(item)"
                    :class="cn(headerClass, 'cursor-pointer', isDisabled(item) && 'pointer-events-none opacity-50', resolve(item.headerClass))"
                    data-slot="panel-menu-header"
                    @click="onHeaderClick($event, item)"
                    @keydown="onHeaderKeyDown($event, item)"
                >
                    <slot name="item" :item="item" :root="true" :active="isItemActive(item)" :hasSubmenu="!!item.items" :label="itemLabel(item)" :props="headerSlotProps()" />
                </div>
                <!-- PrimeVue's own header: a div role="button" tab stop holding <a :href="url" tabindex="-1"> (no target), group or leaf. A click on the link navigates and bubbles to the header's toggle; Enter and Space click the link. -->
                <div
                    v-else-if="item.url"
                    :id="headerId(index)"
                    role="button"
                    :tabindex="isDisabled(item) ? -1 : props.tabindex"
                    :aria-label="itemLabel(item)"
                    :aria-expanded="isItemActive(item)"
                    :aria-controls="item.items ? contentId(index) : undefined"
                    :aria-disabled="isDisabled(item) || undefined"
                    :data-active="isItemActive(item)"
                    :data-disabled="!!isDisabled(item)"
                    :class="cn(headerClass, 'cursor-pointer', isDisabled(item) && 'pointer-events-none opacity-50', resolve(item.headerClass))"
                    data-slot="panel-menu-header"
                    @click="onHeaderClick($event, item)"
                    @keydown="onHeaderKeyDown($event, item)"
                >
                    <a :href="item.url" tabindex="-1" :class="cn('flex w-full items-center gap-2', item.items && 'justify-between')" data-slot="panel-menu-header-link">
                        <MenuItemContent :item="item" label-only>
                            <template v-if="slots.headericon" #icon="iconProps"><slot name="headericon" v-bind="iconProps" /></template>
                        </MenuItemContent>
                        <slot v-if="item.items" name="submenuicon" :active="isItemActive(item)">
                            <IconAngleDown v-if="isItemActive(item)" class="size-4 shrink-0" />
                            <IconAngleRight v-else class="size-4 shrink-0" />
                        </slot>
                    </a>
                </div>
                <!-- Without a url a group header is a native button and the toggle; its to is ignored, as PrimeVue's header link only reads url, and its command runs once per click. -->
                <button
                    v-else-if="item.items"
                    :id="headerId(index)"
                    type="button"
                    :aria-expanded="isItemActive(item)"
                    :tabindex="isDisabled(item) ? -1 : props.tabindex"
                    :aria-controls="contentId(index)"
                    :aria-disabled="isDisabled(item) || undefined"
                    :disabled="isDisabled(item)"
                    :data-active="isItemActive(item)"
                    :data-disabled="!!isDisabled(item)"
                    :class="cn(headerClass, 'justify-between', resolve(item.headerClass))"
                    data-slot="panel-menu-header"
                    @click="onHeaderClick($event, item)"
                    @keydown="onHeaderKeyDown($event, item)"
                    @keyup="onHeaderKeyUp"
                >
                    <MenuItemContent :item="item" label-only>
                        <template v-if="slots.headericon" #icon="iconProps"><slot name="headericon" v-bind="iconProps" /></template>
                    </MenuItemContent>
                    <slot name="submenuicon" :active="isItemActive(item)">
                        <IconAngleDown v-if="isItemActive(item)" class="size-4 shrink-0" />
                        <IconAngleRight v-else class="size-4 shrink-0" />
                    </slot>
                </button>
                <MenuItemContent
                    v-else
                    :id="headerId(index)"
                    :item="item"
                    :tabindex="isDisabled(item) ? -1 : props.tabindex"
                    :data-active="isItemActive(item)"
                    :data-disabled="!!isDisabled(item)"
                    :class="cn(headerClass, resolve(item.headerClass))"
                    data-slot="panel-menu-header"
                    @click="onHeaderClick($event, item)"
                    @keydown="onHeaderKeyDown($event, item)"
                    @keyup="onHeaderKeyUp"
                >
                    <template v-if="slots.headericon" #icon="iconProps"><slot name="headericon" v-bind="iconProps" /></template>
                </MenuItemContent>
                <!-- v-show, as in PrimeVue, so a closed panel keeps the groups open inside it. -->
                <div v-if="item.items" v-show="isItemActive(item)" :id="contentId(index)" role="region" :aria-labelledby="headerId(index)" class="border-t border-border p-1" data-slot="panel-menu-content">
                    <PanelMenuList :panel-id="panelId(index)" :items="item.items" :templates="slots" :expanded-keys="props.expandedKeys" @item-toggle="changeExpandedKeys" @header-focus="onTreeHeaderFocus" />
                </div>
            </div>
        </template>
    </div>
</template>
