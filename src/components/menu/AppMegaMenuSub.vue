<script setup lang="ts">
    import type { Slots } from 'vue';
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { groupElementAttrs, itemLabel, isDisabled, ICON_CLASS, isVisible, itemStyle, runCommand, type MenuModelItem } from './model';
    import { isMegaGroup, type MegaProcessedItem, type MegaProcessedItemEvent } from './megaProcessed';
    import { actionProps, itemIconProps, itemLabelProps, submenuIconProps } from './slotProps';

    // One list of PrimeVue's MegaMenuSub: the root list (level 0), or one submenu of a column (level 1, headed by
    // its label). It only renders and reports; AppMegaMenu owns the open root and focus. Every root's panel stays
    // rendered and shows only while that root is the active one, as PrimeVue's CSS does.
    defineOptions({ name: 'AppMegaMenuSub' });
    const props = withDefaults(
        defineProps<{
            menuId: string;
            focusedItemId?: string | null;
            items: MegaProcessedItem[];
            level: number;
            templates: Slots;
            activeItem?: MegaProcessedItem | null;
            submenu?: MegaProcessedItem | null;
            horizontal?: boolean;
            mobile?: boolean;
            mobileActive?: boolean;
            tabindex?: number;
        }>(),
        { focusedItemId: null, activeItem: null, submenu: null, horizontal: false, mobile: false, mobileActive: false, tabindex: 0 }
    );
    const emit = defineEmits<{ itemClick: [event: MegaProcessedItemEvent]; itemMouseenter: [event: MegaProcessedItemEvent] }>();

    const itemId = (p: MegaProcessedItem) => `${props.menuId}_${p.key}`;
    const isActive = (p: MegaProcessedItem) => !!props.activeItem && props.activeItem.key === p.key;
    const isFocused = (p: MegaProcessedItem) => props.focusedItemId === itemId(p);
    const setSize = () => props.items.filter((p) => isVisible(p.item) && !p.item.separator).length;
    const posInSet = (index: number) => index - props.items.slice(0, index).filter((p) => isVisible(p.item) && p.item.separator).length + 1;
    const leaf = (p: MegaProcessedItem) => p.item as MenuModelItem;

    // PrimeVue's disabled items take no pointer events (its `.p-disabled` rule), so they report nothing here.
    function onClick(event: Event, p: MegaProcessedItem): void {
        // PrimeVue relies on pointer-events: none here, but an assistive-technology click still arrives, so a disabled
        // url item cancels it too and its href is never followed.
        if (isDisabled(p.item)) {
            event.preventDefault();
            return;
        }
        runCommand(leaf(p), event);
        emit('itemClick', { originalEvent: event, processedItem: p, isFocus: true });
    }
    function onMouseenter(event: Event, p: MegaProcessedItem): void {
        if (!isDisabled(p.item)) emit('itemMouseenter', { originalEvent: event, processedItem: p });
    }

    // PrimeVue's p-megamenu-col-* classes: the columns share the panel width by their count, and stack when narrow.
    function columnClass(p: MegaProcessedItem): string {
        if (props.mobile) return 'w-full';
        return { 2: 'w-1/2', 3: 'w-1/3', 4: 'w-1/4', 6: 'w-1/6' }[p.columns.length] ?? 'w-full';
    }

    function overlayClass(): string {
        if (props.mobile) return 'static w-full p-1';
        return cn('absolute z-20 rounded-lg border border-border bg-card p-3 shadow-md', props.horizontal ? 'left-0 mt-1 min-w-full' : 'top-0 left-full ml-1 w-max');
    }

    const stateClass = 'rounded-md hover:bg-muted data-[focused=true]:bg-muted data-[active=true]:bg-muted focus-visible:outline-none disabled:opacity-50';
    const layoutClass = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm';
    const itemClass = cn(layoutClass, stateClass);
    const slotProps = (p: MegaProcessedItem) => ({ action: actionProps(cn(layoutClass, isMegaGroup(p) && 'justify-between')), icon: itemIconProps(), label: itemLabelProps(), submenuicon: submenuIconProps() });
</script>

<template>
    <ul
        :tabindex="props.tabindex"
        :class="cn('flex flex-col gap-0.5 outline-none', props.level === 0 && props.horizontal && !props.mobile && 'flex-row flex-wrap items-center gap-1', props.level > 0 && 'min-w-48')"
        :data-slot="props.level === 0 ? 'app-mega-menu-list' : 'app-mega-menu-submenu'"
    >
        <li v-if="props.submenu" role="presentation" :class="cn('px-3 py-2 text-sm font-semibold', leaf(props.submenu).class)" :style="itemStyle(props.submenu.item)" data-slot="app-mega-menu-submenu-label">{{ itemLabel(props.submenu.item) }}</li>
        <template v-for="(p, index) in props.items" :key="itemId(p)">
            <li v-if="isVisible(p.item) && !p.item.separator" role="none" :class="cn(props.mobile && 'w-full')" :style="itemStyle(p.item)">
                <div
                    v-if="props.templates.item"
                    :id="itemId(p)"
                    role="menuitem"
                    tabindex="-1"
                    :aria-label="itemLabel(p.item)"
                    :aria-haspopup="isMegaGroup(p) && !p.item.to ? 'menu' : undefined"
                    :aria-expanded="isMegaGroup(p) ? isActive(p) : undefined"
                    :aria-level="props.level + 1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :aria-disabled="isDisabled(p.item) || undefined"
                    :data-active="isActive(p)"
                    :data-focused="isFocused(p)"
                    :class="cn(stateClass, isDisabled(p.item) && 'pointer-events-none opacity-50', p.item.class)"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                >
                    <component :is="props.templates.item" :item="p.item" :hasSubmenu="isMegaGroup(p)" :label="itemLabel(p.item)" :props="slotProps(p)" />
                </div>
                <component
                    v-else-if="isMegaGroup(p)"
                    :id="itemId(p)"
                    :is="p.item.url ? 'a' : 'button'"
                    v-bind="groupElementAttrs(leaf(p))"
                    role="menuitem"
                    tabindex="-1"
                    :aria-haspopup="p.item.to ? undefined : 'menu'"
                    :aria-expanded="isActive(p)"
                    :aria-level="props.level + 1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :aria-disabled="isDisabled(p.item) || undefined"
                    :data-active="isActive(p)"
                    :data-focused="isFocused(p)"
                    :class="cn(itemClass, 'justify-between')"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                >
                    <MenuItemContent :item="leaf(p)" label-only>
                        <template v-if="props.templates.itemicon" #icon="iconProps">
                            <component :is="props.templates.itemicon" v-bind="iconProps" />
                        </template>
                    </MenuItemContent>
                    <component :is="props.templates.submenuicon" v-if="props.templates.submenuicon" :class="ICON_CLASS" :active="isActive(p)" />
                    <IconAngleDown v-else-if="props.horizontal || props.mobileActive" v-bind="submenuIconProps()" />
                    <IconAngleRight v-else v-bind="submenuIconProps()" />
                </component>
                <MenuItemContent
                    v-else
                    :id="itemId(p)"
                    :item="leaf(p)"
                    role="menuitem"
                    tabindex="-1"
                    :aria-level="props.level + 1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :data-focused="isFocused(p)"
                    :class="itemClass"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                >
                    <template v-if="props.templates.itemicon" #icon="iconProps">
                        <component :is="props.templates.itemicon" v-bind="iconProps" />
                    </template>
                </MenuItemContent>
                <div v-if="p.columns.length > 0" v-show="isActive(p)" :class="overlayClass()" :data-root="itemLabel(p.item)" data-slot="app-mega-menu-panel">
                    <div :class="cn('flex', props.mobile ? 'flex-wrap' : 'gap-4')">
                        <div v-for="(column, columnIndex) in p.columns" :key="`${itemId(p)}_${columnIndex}`" :class="columnClass(p)" data-slot="app-mega-menu-column">
                            <AppMegaMenuSub
                                v-for="group in column"
                                :id="`${itemId(group)}_list`"
                                :key="`${itemId(group)}_list`"
                                role="menu"
                                :menu-id="props.menuId"
                                :focused-item-id="props.focusedItemId"
                                :submenu="group"
                                :items="group.items"
                                :templates="props.templates"
                                :level="props.level + 1"
                                :horizontal="props.horizontal"
                                :mobile="props.mobile"
                                :mobile-active="props.mobileActive"
                                @item-click="emit('itemClick', $event)"
                                @item-mouseenter="emit('itemMouseenter', $event)"
                            />
                        </div>
                    </div>
                </div>
            </li>
            <li v-else-if="isVisible(p.item) && p.item.separator" :id="itemId(p)" role="separator" :class="cn('my-1 border-t border-border', p.item.class)" :style="itemStyle(p.item)" />
        </template>
    </ul>
</template>
