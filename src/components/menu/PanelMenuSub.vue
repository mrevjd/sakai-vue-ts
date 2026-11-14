<script setup lang="ts">
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { isVisible, runCommand } from './model';
    import type { ProcessedMenuItem } from './processed';

    // One level of PrimeVue's PanelMenuSub. It only renders and reports; PanelMenuList owns the open path and focus.
    defineOptions({ name: 'PanelMenuSub' });
    // `tabindex` defaults to -1 as PrimeVue's does, so nested groups render tabindex="-1": focusable by a click on
    // their padding, never a Tab stop.
    const props = withDefaults(defineProps<{ panelId: string; focusedItemId?: string | null; items: ProcessedMenuItem[]; level: number; activeItemPath: ProcessedMenuItem[]; tabindex?: number }>(), {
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
        if (p.item.disabled) return;
        runCommand(p.item, event);
        emit('itemToggle', { processedItem: p, expanded: !isActive(p) });
    }
    function onItemMouseMove(event: Event, p: ProcessedMenuItem): void {
        if (!p.item.disabled) emit('itemMousemove', { originalEvent: event, processedItem: p });
    }

    const itemClass = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted data-[focused=true]:bg-muted focus-visible:outline-none disabled:opacity-50';
</script>

<template>
    <ul :tabindex="props.tabindex" class="flex flex-col gap-0.5 pl-4 outline-none" :data-slot="props.level === 0 ? 'panel-menu-tree' : 'panel-menu-group'">
        <template v-for="(p, index) in props.items" :key="itemId(p)">
            <!-- The treeitem is the active descendant; its aria-label keeps its name to its own label, not its subtree. -->
            <li
                v-if="isVisible(p.item) && !p.item.separator"
                :id="itemId(p)"
                role="treeitem"
                :aria-label="p.item.label"
                :aria-expanded="isGroup(p) ? isActive(p) : undefined"
                :aria-level="props.level + 1"
                :aria-setsize="setSize()"
                :aria-posinset="posInSet(index)"
                :aria-disabled="p.item.disabled || undefined"
                :data-focused="isFocused(p)"
            >
                <button
                    v-if="isGroup(p)"
                    type="button"
                    tabindex="-1"
                    :disabled="p.item.disabled"
                    :data-focused="isFocused(p)"
                    :class="cn(itemClass, 'justify-between')"
                    data-slot="panel-menu-item"
                    @click="onItemClick($event, p)"
                    @mousemove="onItemMouseMove($event, p)"
                >
                    <MenuItemContent :item="p.item" label-only />
                    <IconAngleDown v-if="isActive(p)" class="size-4 shrink-0" />
                    <IconAngleRight v-else class="size-4 shrink-0" />
                </button>
                <MenuItemContent v-else :item="p.item" tabindex="-1" :data-focused="isFocused(p)" :class="itemClass" data-slot="panel-menu-item" @click="onItemClick($event, p)" @mousemove="onItemMouseMove($event, p)" />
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
                    @item-toggle="emit('itemToggle', $event)"
                    @item-mousemove="emit('itemMousemove', $event)"
                />
            </li>
            <li v-else-if="isVisible(p.item) && p.item.separator" role="separator" class="my-1 border-t border-border" />
        </template>
    </ul>
</template>
