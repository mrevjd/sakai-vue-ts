<script setup lang="ts">
    import type { Slots } from 'vue';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { isMenuItemDisabled as isDisabled, menuItemLabel as itemLabel, type MenuModelItem } from './model';
    import { actionProps, itemIconProps, itemLabelProps, type MenuItemEvent } from './slotProps';

    // PrimeVue's Menuitem: one item of a Menu. MenuItemContent is the menuitem element itself by default; with an
    // `item` slot, a wrapper takes the menuitem role, the ids and the handlers (PrimeVue's item content element) and
    // the slot draws what is inside it.
    defineOptions({ name: 'MenuListItem' });
    const props = defineProps<{ item: MenuModelItem; id: string; focusedOptionId: string | null; templates: Slots }>();
    const emit = defineEmits<{ itemClick: [event: MenuItemEvent]; itemMousemove: [event: MenuItemEvent] }>();

    const stateClass = 'cursor-pointer rounded-md hover:bg-muted data-[focused=true]:bg-muted focus-visible:outline-none';
    const layoutClass = 'flex w-full items-center gap-2 px-3 py-2 text-sm';
    const slotProps = () => ({ action: actionProps(layoutClass), icon: itemIconProps(), label: itemLabelProps() });
</script>

<template>
    <li role="none" :style="props.item.style">
        <div
            v-if="props.templates.item"
            :id="props.id"
            role="menuitem"
            :aria-label="itemLabel(props.item)"
            :aria-disabled="isDisabled(props.item) || undefined"
            :data-focused="props.focusedOptionId === props.id"
            :data-disabled="!!isDisabled(props.item)"
            :class="cn(stateClass, isDisabled(props.item) && 'pointer-events-none opacity-50', props.item.class)"
            @click="emit('itemClick', { originalEvent: $event, item: props.item, id: props.id })"
            @mousemove="emit('itemMousemove', { originalEvent: $event, item: props.item, id: props.id })"
        >
            <component :is="props.templates.item" :item="props.item" :label="itemLabel(props.item)" :props="slotProps()" />
        </div>
        <MenuItemContent
            v-else
            :id="props.id"
            :item="props.item"
            bound
            role="menuitem"
            tabindex="-1"
            :data-disabled="!!isDisabled(props.item)"
            :data-focused="props.focusedOptionId === props.id"
            :class="cn(stateClass, 'px-3 py-2 text-sm')"
            @click="emit('itemClick', { originalEvent: $event, item: props.item, id: props.id })"
            @mousemove="emit('itemMousemove', { originalEvent: $event, item: props.item, id: props.id })"
        >
            <template v-if="props.templates.itemicon" #icon="iconProps">
                <component :is="props.templates.itemicon" v-bind="iconProps" />
            </template>
        </MenuItemContent>
    </li>
</template>
