<script setup lang="ts">
    import { IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { isVisible, runCommand } from './model';
    import type { ProcessedMenuItem, ProcessedMenuItemEvent } from './processed';

    // One level of PrimeVue's TieredMenuSub. It only renders and reports; TieredMenu owns the open path and focus.
    defineOptions({ name: 'TieredMenuSub' });
    // `tabindex` defaults to 0 as PrimeVue's does, and only the root list is passed one, so every open nested list
    // renders tabindex="0" exactly as PrimeVue's do.
    const props = withDefaults(defineProps<{ menuId: string; focusedItemId?: string | null; items: ProcessedMenuItem[]; level: number; activeItemPath: ProcessedMenuItem[]; tabindex?: number; class?: string }>(), {
        focusedItemId: null,
        tabindex: 0,
        class: undefined
    });
    const emit = defineEmits<{ itemClick: [event: ProcessedMenuItemEvent]; itemMouseenter: [event: ProcessedMenuItemEvent]; itemMousemove: [event: ProcessedMenuItemEvent] }>();

    const itemId = (p: ProcessedMenuItem) => `${props.menuId}_${p.key}`;
    const isActive = (p: ProcessedMenuItem) => props.activeItemPath.some((path) => path.key === p.key);
    const isGroup = (p: ProcessedMenuItem) => p.items.length > 0;
    const isFocused = (p: ProcessedMenuItem) => props.focusedItemId === itemId(p);
    const setSize = () => props.items.filter((p) => isVisible(p.item) && !p.item.separator).length;
    const posInSet = (index: number) => index - props.items.slice(0, index).filter((p) => isVisible(p.item) && p.item.separator).length + 1;

    // PrimeVue's disabled items take no pointer events (its `.p-disabled` rule), so they report nothing here.
    function onClick(event: Event, p: ProcessedMenuItem): void {
        if (p.item.disabled) return;
        runCommand(p.item, event);
        emit('itemClick', { originalEvent: event, processedItem: p, isFocus: true });
    }
    function onMouseenter(event: Event, p: ProcessedMenuItem): void {
        if (!p.item.disabled) emit('itemMouseenter', { originalEvent: event, processedItem: p });
    }
    function onMousemove(event: Event, p: ProcessedMenuItem): void {
        if (!p.item.disabled) emit('itemMousemove', { originalEvent: event, processedItem: p });
    }

    const itemClass = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted data-[focused=true]:bg-muted focus-visible:outline-none disabled:opacity-50';
</script>

<template>
    <ul
        :tabindex="props.tabindex"
        :class="cn('flex flex-col gap-0.5', props.level === 0 ? 'relative outline-none' : 'absolute top-0 left-full z-20 ml-1 min-w-44 rounded-lg border border-border bg-card p-1 shadow-md', props.class)"
        :data-slot="props.level === 0 ? 'tiered-menu-list' : 'tiered-menu-submenu'"
    >
        <template v-for="(p, index) in props.items" :key="itemId(p)">
            <li v-if="isVisible(p.item) && !p.item.separator" role="none" class="relative">
                <button
                    v-if="isGroup(p)"
                    :id="itemId(p)"
                    type="button"
                    role="menuitem"
                    tabindex="-1"
                    :aria-haspopup="p.item.to ? undefined : 'menu'"
                    :aria-expanded="isActive(p)"
                    :aria-level="props.level + 1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :aria-disabled="p.item.disabled || undefined"
                    :disabled="p.item.disabled"
                    :data-active="isActive(p)"
                    :data-focused="isFocused(p)"
                    :class="cn(itemClass, 'justify-between')"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                    @mousemove="onMousemove($event, p)"
                >
                    <MenuItemContent :item="p.item" label-only />
                    <IconAngleRight class="size-4 shrink-0" />
                </button>
                <MenuItemContent
                    v-else
                    :id="itemId(p)"
                    :item="p.item"
                    role="menuitem"
                    tabindex="-1"
                    :aria-level="props.level + 1"
                    :aria-setsize="setSize()"
                    :aria-posinset="posInSet(index)"
                    :data-focused="isFocused(p)"
                    :class="itemClass"
                    @click="onClick($event, p)"
                    @mouseenter="onMouseenter($event, p)"
                    @mousemove="onMousemove($event, p)"
                />
                <!-- Only a level on the active path is rendered, as PrimeVue's `v-if` on TieredMenuSub does. -->
                <TieredMenuSub
                    v-if="isGroup(p) && isActive(p)"
                    :id="`${itemId(p)}_list`"
                    role="menu"
                    :aria-labelledby="itemId(p)"
                    :menu-id="props.menuId"
                    :focused-item-id="props.focusedItemId"
                    :items="p.items"
                    :level="props.level + 1"
                    :active-item-path="props.activeItemPath"
                    @item-click="emit('itemClick', $event)"
                    @item-mouseenter="emit('itemMouseenter', $event)"
                    @item-mousemove="emit('itemMousemove', $event)"
                />
            </li>
            <li v-else-if="isVisible(p.item) && p.item.separator" role="separator" class="my-1 border-t border-border" />
        </template>
    </ul>
</template>
