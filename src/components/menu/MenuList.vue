<script setup lang="ts">
    import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
    import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
    import { cn } from '@/lib/utils';
    import MenuItemContent from './MenuItemContent.vue';
    import { isVisible, runCommand, type MenuModelItem } from './model';

    // Inline: a plain list. Popup: a DropdownMenu around the `trigger` slot, which replaces PrimeVue's
    // `menu.toggle(event)` call on a ref; the trigger button moves inside this component's slot.
    const props = withDefaults(defineProps<{ model: MenuModelItem[]; popup?: boolean; class?: string }>(), { popup: false, class: undefined });

    // The inline list follows PrimeVue 4.5.5's Menu (menu/index.mjs): the list is the one tab stop and points at the
    // focused item through aria-activedescendant, and the items stay out of the tab order. The popup keeps Reka's
    // DropdownMenu keyboard handling.
    const listId = useId();
    const list = ref<HTMLUListElement | null>(null);
    const focused = ref(false);
    // PrimeVue keeps the focused item's element id here, -1 for none.
    const focusedOptionIndex = ref<string | -1>(-1);

    const itemId = (...indexes: number[]) => [listId, ...indexes].join('_');
    const enabledItems = () => Array.from(list.value?.querySelectorAll<HTMLElement>('[role=menuitem][data-disabled=false]') ?? []);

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

    // MenuItemContent is the menuitem element itself, so Enter and Space on the list click it and one click
    // handler covers mouse and keyboard.
    function onItemClick(event: Event, item: MenuModelItem, id: string): void {
        if (item.disabled) return;
        runCommand(item, event);
        if (focusedOptionIndex.value !== id) focusedOptionIndex.value = id;
    }

    function onItemMouseMove(id: string): void {
        if (focused.value) focusedOptionIndex.value = id;
    }

    function onListFocus(): void {
        focused.value = true;
        changeFocusedOptionIndex(0);
    }

    function onListBlur(): void {
        focused.value = false;
        focusedOptionIndex.value = -1;
    }

    function onListKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                changeFocusedOptionIndex(findOptionIndex(1));
                event.preventDefault();
                break;
            case 'ArrowUp':
                changeFocusedOptionIndex(findOptionIndex(-1));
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
                list.value?.querySelector<HTMLElement>(`[id="${focusedOptionIndex.value}"]`)?.click();
                event.preventDefault();
                break;
        }
    }

    // PrimeVue's inline Menu forgets the clicked item when a click lands outside it.
    function onOutsideClick(event: MouseEvent): void {
        if (!props.popup && list.value && !list.value.contains(event.target as Node)) focusedOptionIndex.value = -1;
    }
    onMounted(() => document.addEventListener('click', onOutsideClick, true));
    onBeforeUnmount(() => document.removeEventListener('click', onOutsideClick, true));

    // The items are native buttons where PrimeVue's are anchors, and a button focused by a mouse click would still
    // click itself on the Space keyup after onListKeyDown has already clicked it.
    function onListKeyUp(event: KeyboardEvent): void {
        if (event.code === 'Space') event.preventDefault();
    }

    const inlineItemClass = 'cursor-pointer rounded-md px-3 py-2 text-sm hover:bg-muted data-[focused=true]:bg-muted focus-visible:outline-none';
</script>

<template>
    <DropdownMenu v-if="props.popup">
        <DropdownMenuTrigger as-child><slot name="trigger" /></DropdownMenuTrigger>
        <DropdownMenuContent align="start" :class="cn('min-w-40', props.class)" data-slot="menu-list-popup">
            <template v-for="(item, index) in props.model.filter(isVisible)" :key="index">
                <DropdownMenuSeparator v-if="item.separator" />
                <template v-else-if="item.items">
                    <DropdownMenuLabel data-slot="menu-group-label">{{ item.label }}</DropdownMenuLabel>
                    <DropdownMenuItem v-for="(child, childIndex) in item.items.filter(isVisible)" :key="childIndex" as-child :disabled="child.disabled" @select="runCommand(child, $event)"><MenuItemContent :item="child" /></DropdownMenuItem>
                </template>
                <DropdownMenuItem v-else as-child :disabled="item.disabled" @select="runCommand(item, $event)"><MenuItemContent :item="item" /></DropdownMenuItem>
            </template>
        </DropdownMenuContent>
    </DropdownMenu>
    <ul
        v-else
        :id="`${listId}_list`"
        ref="list"
        role="menu"
        tabindex="0"
        :aria-activedescendant="focused && focusedOptionIndex !== -1 ? focusedOptionIndex : undefined"
        :class="cn('flex min-w-40 flex-col gap-0.5 rounded-lg border border-border bg-card p-1 outline-none', props.class)"
        data-slot="menu-list"
        @focus="onListFocus"
        @blur="onListBlur"
        @keydown="onListKeyDown"
        @keyup="onListKeyUp"
    >
        <!-- Indexed over the whole model, as PrimeVue's ids are, so hiding an item does not renumber the rest. -->
        <template v-for="(item, index) in props.model" :key="index">
            <template v-if="isVisible(item)">
                <li v-if="item.separator" role="separator" class="my-1 border-t border-border" />
                <template v-else-if="item.items">
                    <li :id="itemId(index)" role="none" class="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase" data-slot="menu-group-label">{{ item.label }}</li>
                    <template v-for="(child, childIndex) in item.items" :key="childIndex">
                        <li v-if="isVisible(child) && child.separator" role="separator" class="my-1 border-t border-border" />
                        <li v-else-if="isVisible(child)" role="none">
                            <MenuItemContent
                                :id="itemId(index, childIndex)"
                                :item="child"
                                role="menuitem"
                                tabindex="-1"
                                :data-disabled="!!child.disabled"
                                :data-focused="focusedOptionIndex === itemId(index, childIndex)"
                                :class="inlineItemClass"
                                @click="onItemClick($event, child, itemId(index, childIndex))"
                                @mousemove="onItemMouseMove(itemId(index, childIndex))"
                            />
                        </li>
                    </template>
                </template>
                <li v-else role="none">
                    <MenuItemContent
                        :id="itemId(index)"
                        :item="item"
                        role="menuitem"
                        tabindex="-1"
                        :data-disabled="!!item.disabled"
                        :data-focused="focusedOptionIndex === itemId(index)"
                        :class="inlineItemClass"
                        @click="onItemClick($event, item, itemId(index))"
                        @mousemove="onItemMouseMove(itemId(index))"
                    />
                </li>
            </template>
        </template>
    </ul>
</template>
