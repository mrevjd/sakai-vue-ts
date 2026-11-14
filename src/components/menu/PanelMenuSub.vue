<script setup lang="ts">
    import type { Slots } from 'vue';
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { groupElementAttrs, itemLabel, isDisabled, ICON_CLASS, isVisible, itemStyle, runCommand } from './model';
    import type { ProcessedMenuItem } from './processed';
    import { actionProps, itemIconProps, itemLabelProps, submenuIconProps } from './slotProps';

    // One level of PrimeVue's PanelMenuSub. It only renders and reports; PanelMenuList owns the open path and focus.
    // `templates` are the PanelMenu's slots, handed down every level as PrimeVue does; with an `item` slot the
    // slot draws inside a wrapper that keeps the handlers (PrimeVue's item content element).
    defineOptions({ name: 'PanelMenuSub' });
    // `tabindex` defaults to -1 as PrimeVue's does, so nested groups render tabindex="-1": focusable by a click on
    // their padding, never a Tab stop.
    const props = withDefaults(defineProps<{ panelId: string; focusedItemId?: string | null; items: ProcessedMenuItem[]; level: number; activeItemPath: ProcessedMenuItem[]; templates: Slots; tabindex?: number }>(), {
        focusedItemId: null,
        tabindex: -1
    });
    const emit = defineEmits<{ itemToggle: [event: { processedItem: ProcessedMenuItem; expanded: boolean }]; itemMousemove: [event: { originalEvent: Event; processedItem: ProcessedMenuItem }] }>();

    const itemId = (p: ProcessedMenuItem) => `${props.panelId}_${p.key}`;
    const isActive = (p: ProcessedMenuItem) => props.activeItemPath.some((path) => path.key === p.key);
    const isGroup = (p: ProcessedMenuItem) => p.items.length > 0;
    const isFocused = (p: ProcessedMenuItem) => props.focusedItemId === itemId(p);
    const setSize = () => props.items.filter((p) => isVisible(p.item) && !p.item.separator).length;
    const posInSet = (index: number) => index - props.items.slice(0, index).filter((p) => isVisible(p.item) && p.item.separator).length + 1;

    // PrimeVue's disabled items take no pointer events (its `.p-disabled` rule), so they report nothing here.
    function onItemClick(event: Event, p: ProcessedMenuItem): void {
        // PrimeVue relies on pointer-events: none here, but an assistive-technology click still arrives, so a disabled
        // url item cancels it too and its href is never followed.
        if (isDisabled(p.item)) {
            event.preventDefault();
            return;
        }
        runCommand(p.item, event);
        emit('itemToggle', { processedItem: p, expanded: !isActive(p) });
    }
    function onItemMouseMove(event: Event, p: ProcessedMenuItem): void {
        if (!isDisabled(p.item)) emit('itemMousemove', { originalEvent: event, processedItem: p });
    }

    const stateClass = 'rounded-md hover:bg-muted data-[focused=true]:bg-muted focus-visible:outline-none disabled:opacity-50';
    const layoutClass = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm';
    const itemClass = cn(layoutClass, stateClass);
    const slotProps = (p: ProcessedMenuItem) => ({ action: actionProps(cn(layoutClass, isGroup(p) && 'justify-between')), icon: itemIconProps(), label: itemLabelProps(), submenuicon: submenuIconProps() });
</script>

<template>
    <ul :tabindex="props.tabindex" class="flex flex-col gap-0.5 pl-4 outline-none" :data-slot="props.level === 0 ? 'panel-menu-tree' : 'panel-menu-group'">
        <template v-for="(p, index) in props.items" :key="itemId(p)">
            <!-- The treeitem is the active descendant; its aria-label keeps its name to its own label, not its subtree. -->
            <li
                v-if="isVisible(p.item) && !p.item.separator"
                :id="itemId(p)"
                role="treeitem"
                :style="itemStyle(p.item)"
                :aria-label="itemLabel(p.item)"
                :aria-expanded="isGroup(p) ? isActive(p) : undefined"
                :aria-level="props.level + 1"
                :aria-setsize="setSize()"
                :aria-posinset="posInSet(index)"
                :aria-disabled="isDisabled(p.item) || undefined"
                :data-focused="isFocused(p)"
            >
                <div
                    v-if="props.templates.item"
                    :data-focused="isFocused(p)"
                    :class="cn(stateClass, isDisabled(p.item) && 'pointer-events-none opacity-50', p.item.class)"
                    data-slot="panel-menu-item"
                    @click="onItemClick($event, p)"
                    @mousemove="onItemMouseMove($event, p)"
                >
                    <component :is="props.templates.item" :item="p.item" :root="false" :active="isActive(p)" :hasSubmenu="isGroup(p)" :label="itemLabel(p.item)" :props="slotProps(p)" />
                </div>
                <component
                    v-else-if="isGroup(p)"
                    :is="p.item.url ? 'a' : 'button'"
                    v-bind="groupElementAttrs(p.item)"
                    tabindex="-1"
                    :data-focused="isFocused(p)"
                    :class="cn(itemClass, 'justify-between')"
                    data-slot="panel-menu-item"
                    @click="onItemClick($event, p)"
                    @mousemove="onItemMouseMove($event, p)"
                >
                    <MenuItemContent :item="p.item" label-only>
                        <template v-if="props.templates.itemicon" #icon="iconProps">
                            <component :is="props.templates.itemicon" v-bind="iconProps" />
                        </template>
                    </MenuItemContent>
                    <component :is="props.templates.submenuicon" v-if="props.templates.submenuicon" :class="ICON_CLASS" :active="isActive(p)" />
                    <IconAngleDown v-else-if="isActive(p)" v-bind="submenuIconProps()" />
                    <IconAngleRight v-else v-bind="submenuIconProps()" />
                </component>
                <MenuItemContent v-else :item="p.item" tabindex="-1" :data-focused="isFocused(p)" :class="itemClass" data-slot="panel-menu-item" @click="onItemClick($event, p)" @mousemove="onItemMouseMove($event, p)">
                    <template v-if="props.templates.itemicon" #icon="iconProps">
                        <component :is="props.templates.itemicon" v-bind="iconProps" />
                    </template>
                </MenuItemContent>
                <!-- v-show, as in PrimeVue, so a closed group keeps the state of the groups open inside it. -->
                <PanelMenuSub
                    v-if="isGroup(p)"
                    v-show="isActive(p)"
                    :id="`${itemId(p)}_list`"
                    role="group"
                    :panel-id="props.panelId"
                    :focused-item-id="props.focusedItemId"
                    :items="p.items"
                    :level="props.level + 1"
                    :active-item-path="props.activeItemPath"
                    :templates="props.templates"
                    @item-toggle="emit('itemToggle', $event)"
                    @item-mousemove="emit('itemMousemove', $event)"
                />
            </li>
            <li v-else-if="isVisible(p.item) && p.item.separator" role="separator" :class="cn('my-1 border-t border-border', p.item.class)" :style="itemStyle(p.item)" />
        </template>
    </ul>
</template>
