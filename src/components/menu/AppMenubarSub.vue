<script setup lang="ts">
    import type { Slots } from 'vue';
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { groupElementAttrs, itemLabel, isDisabled, ICON_CLASS, isVisible, itemStyle, runCommand } from './model';
    import type { ProcessedMenuItem, ProcessedMenuItemEvent } from './processed';
    import { actionProps, itemIconProps, itemLabelProps, submenuIconProps } from './slotProps';

    // One level of PrimeVue's MenubarSub. It only renders and reports; AppMenubar owns the open path and focus.
    // Unlike TieredMenuSub every submenu stays rendered and is shown only while its item is on the open path (PrimeVue's
    // inline `display` style), level 0 is the horizontal root list, and below the breakpoint (`mobile`) the levels
    // stack in place instead of dropping down.
    defineOptions({ name: 'AppMenubarSub' });
    const props = withDefaults(defineProps<{ menuId: string; focusedItemId?: string | null; items: ProcessedMenuItem[]; level: number; activeItemPath: ProcessedMenuItem[]; templates: Slots; mobile?: boolean }>(), {
        focusedItemId: null,
        mobile: false
    });
    const emit = defineEmits<{ itemClick: [event: ProcessedMenuItemEvent]; itemMouseenter: [event: ProcessedMenuItemEvent]; itemMousemove: [event: ProcessedMenuItemEvent] }>();

    const root = () => props.level === 0;
    const itemId = (p: ProcessedMenuItem) => `${props.menuId}_${p.key}`;
    const isActive = (p: ProcessedMenuItem) => props.activeItemPath.some((path) => path.key === p.key);
    const isGroup = (p: ProcessedMenuItem) => p.items.length > 0;
    const isFocused = (p: ProcessedMenuItem) => props.focusedItemId === itemId(p);
    const setSize = () => props.items.filter((p) => isVisible(p.item) && !p.item.separator).length;
    const posInSet = (index: number) => index - props.items.slice(0, index).filter((p) => isVisible(p.item) && p.item.separator).length + 1;

    // PrimeVue's disabled items take no pointer events (its `.p-disabled` rule), so they report nothing here.
    function onClick(event: Event, p: ProcessedMenuItem): void {
        // PrimeVue relies on pointer-events: none here, but an assistive-technology click still arrives, so a disabled
        // url item cancels it too and its href is never followed.
        if (isDisabled(p.item)) {
            event.preventDefault();
            return;
        }
        runCommand(p.item, event);
        emit('itemClick', { originalEvent: event, processedItem: p, isFocus: true });
    }
    function onMouseenter(event: Event, p: ProcessedMenuItem): void {
        if (!isDisabled(p.item)) emit('itemMouseenter', { originalEvent: event, processedItem: p });
    }
    function onMousemove(event: Event, p: ProcessedMenuItem): void {
        if (!isDisabled(p.item)) emit('itemMousemove', { originalEvent: event, processedItem: p });
    }

    const stateClass = 'rounded-md hover:bg-muted data-[focused=true]:bg-muted data-[active=true]:bg-muted focus-visible:outline-none disabled:opacity-50';
    const layoutClass = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm';
    const itemClass = cn(layoutClass, stateClass);
    const slotProps = (p: ProcessedMenuItem) => ({ action: actionProps(cn(layoutClass, isGroup(p) && 'justify-between')), icon: itemIconProps(), label: itemLabelProps(), submenuicon: submenuIconProps() });

    function listClass(): string {
        if (root()) return props.mobile ? 'absolute top-full left-0 z-20 mt-1 w-full flex-col gap-0.5 rounded-lg border border-border bg-card p-1 shadow-md outline-none' : 'flex flex-wrap items-center gap-1 outline-none';
        if (props.mobile) return 'flex w-full flex-col gap-0.5 ps-4';
        return cn('absolute z-20 min-w-48 flex-col gap-0.5 rounded-lg border border-border bg-card p-1 shadow-md', props.level === 1 ? 'top-full left-0 mt-1' : 'top-0 left-full ml-1');
    }
</script>

<template>
    <ul :class="cn('flex', listClass())" :data-slot="root() ? 'app-menubar-list' : 'app-menubar-submenu'">
        <template v-for="(p, index) in props.items" :key="itemId(p)">
            <li v-if="isVisible(p.item) && !p.item.separator" role="none" :class="cn(!props.mobile && 'relative', props.mobile && 'w-full')" :style="itemStyle(p.item)">
                <div
                    v-if="props.templates.item"
                    :id="itemId(p)"
                    role="menuitem"
                    tabindex="-1"
                    :aria-label="itemLabel(p.item)"
                    :aria-haspopup="isGroup(p) && !p.item.to ? 'menu' : undefined"
                    :aria-expanded="isGroup(p) ? isActive(p) : undefined"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :aria-disabled="isDisabled(p.item) || undefined"
                    :data-active="isActive(p)"
                    :data-focused="isFocused(p)"
                    :class="cn(stateClass, isDisabled(p.item) && 'pointer-events-none opacity-50', p.item.class)"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                    @mousemove="onMousemove($event, p)"
                >
                    <component :is="props.templates.item" :item="p.item" :root="root()" :hasSubmenu="isGroup(p)" :label="itemLabel(p.item)" :props="slotProps(p)" />
                </div>
                <component
                    v-else-if="isGroup(p)"
                    :id="itemId(p)"
                    :is="p.item.url ? 'a' : 'button'"
                    v-bind="groupElementAttrs(p.item)"
                    role="menuitem"
                    tabindex="-1"
                    :aria-haspopup="p.item.to ? undefined : 'menu'"
                    :aria-expanded="isActive(p)"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :aria-disabled="isDisabled(p.item) || undefined"
                    :data-active="isActive(p)"
                    :data-focused="isFocused(p)"
                    :class="cn(itemClass, 'justify-between')"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                    @mousemove="onMousemove($event, p)"
                >
                    <MenuItemContent :item="p.item" label-only>
                        <template v-if="props.templates.itemicon" #icon="iconProps">
                            <component :is="props.templates.itemicon" v-bind="iconProps" />
                        </template>
                    </MenuItemContent>
                    <component :is="props.templates.submenuicon" v-if="props.templates.submenuicon" :class="ICON_CLASS" :root="root()" :active="isActive(p)" />
                    <IconAngleDown v-else-if="root()" v-bind="submenuIconProps()" />
                    <IconAngleRight v-else v-bind="submenuIconProps()" />
                </component>
                <MenuItemContent
                    v-else
                    :id="itemId(p)"
                    :item="p.item"
                    role="menuitem"
                    tabindex="-1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :data-focused="isFocused(p)"
                    :class="itemClass"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                    @mousemove="onMousemove($event, p)"
                >
                    <template v-if="props.templates.itemicon" #icon="iconProps">
                        <component :is="props.templates.itemicon" v-bind="iconProps" />
                    </template>
                </MenuItemContent>
                <AppMenubarSub
                    v-if="isGroup(p)"
                    v-show="isActive(p)"
                    :id="`${itemId(p)}_list`"
                    role="menu"
                    :aria-labelledby="itemId(p)"
                    :menu-id="props.menuId"
                    :focused-item-id="props.focusedItemId"
                    :items="p.items"
                    :level="props.level + 1"
                    :active-item-path="props.activeItemPath"
                    :templates="props.templates"
                    :mobile="props.mobile"
                    @item-click="emit('itemClick', $event)"
                    @item-mouseenter="emit('itemMouseenter', $event)"
                    @item-mousemove="emit('itemMousemove', $event)"
                />
            </li>
            <li v-else-if="isVisible(p.item) && p.item.separator" :id="itemId(p)" role="separator" :class="cn('my-1 border-t border-border', p.item.class)" :style="itemStyle(p.item)" />
        </template>
    </ul>
</template>
