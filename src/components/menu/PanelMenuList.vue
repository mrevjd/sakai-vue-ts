<script setup lang="ts">
    import { computed, onBeforeUnmount, ref, shallowRef, watch, type Slots } from 'vue';
    import PanelMenuSub from './PanelMenuSub.vue';
    import { itemLabel, isDisabled, isVisible, type MenuModelItem } from './model';
    import { createProcessedItems, isPrintableCharacter, type PanelHeaderFocusEvent, type ProcessedMenuItem } from './processed';
    import { activationTarget } from './slotProps';

    // The tree inside one PrimeVue PanelMenu panel (panelmenu/index.mjs, PanelMenuList), ported as is: not a tab
    // stop itself (the panel header's ArrowDown enters it), driven through aria-activedescendant, one open group per
    // level, and keys past either end handing focus back to the panel headers. Under `expandedKeys` the open
    // groups come from the keys and a click asks for new ones (itemToggle) instead of opening anything.
    const props = withDefaults(defineProps<{ panelId: string; items: MenuModelItem[]; templates: Slots; expandedKeys?: Record<string, boolean> | null }>(), { expandedKeys: null });
    const emit = defineEmits<{ headerFocus: [event: PanelHeaderFocusEvent]; itemToggle: [event: { item: MenuModelItem; expanded: boolean }] }>();

    const treeRef = ref<InstanceType<typeof PanelMenuSub> | null>(null);
    const tree = () => (treeRef.value?.$el as HTMLElement | undefined) ?? null;

    const focused = ref(false);
    const focusedItem = shallowRef<ProcessedMenuItem | null>(null);
    const activeItemPath = shallowRef<ProcessedMenuItem[]>([]);
    let searchValue = '';
    let searchTimeout: ReturnType<typeof setTimeout> | undefined;

    const processedItems = computed(() => createProcessedItems(props.items));
    const isParentActive = (p: ProcessedMenuItem) => activeItemPath.value.some((a) => a.key === p.parentKey);
    const isVisibleItem = (p: ProcessedMenuItem) => (p.level === 0 || isParentActive(p)) && isVisible(p.item);
    const isValidItem = (p: ProcessedMenuItem | undefined) => !!p && !isDisabled(p.item) && !p.item.separator;
    const isItemMatched = (p: ProcessedMenuItem) => isValidItem(p) && !!itemLabel(p.item)?.toLocaleLowerCase().startsWith(searchValue.toLocaleLowerCase());

    function flatItems(items: ProcessedMenuItem[], flat: ProcessedMenuItem[] = []): ProcessedMenuItem[] {
        for (const p of items) {
            if (!isVisibleItem(p)) continue;
            flat.push(p);
            flatItems(p.items, flat);
        }
        return flat;
    }
    const visibleItems = computed(() => flatItems(processedItems.value));
    const focusedItemId = computed(() => (focusedItem.value ? `${props.panelId}_${focusedItem.value.key}` : null));

    const findFirstItem = () => visibleItems.value.find(isValidItem);
    const findLastItem = () => [...visibleItems.value].reverse().find(isValidItem);
    const indexOf = (p: ProcessedMenuItem) => visibleItems.value.findIndex((v) => v.key === p.key);

    function findNextItem(p: ProcessedMenuItem): ProcessedMenuItem {
        const index = indexOf(p);
        const matched = index < visibleItems.value.length - 1 ? visibleItems.value.slice(index + 1).find(isValidItem) : undefined;
        return matched ?? p;
    }

    function findPrevItem(p: ProcessedMenuItem): ProcessedMenuItem {
        const index = indexOf(p);
        const matched = index > 0 ? [...visibleItems.value.slice(0, index)].reverse().find(isValidItem) : undefined;
        return matched ?? p;
    }

    function scrollInView(): void {
        const id = focusedItemId.value;
        if (id) tree()?.querySelector(`li[id="${id}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'start' });
    }

    // Moving onto the item already focused means the key ran off an end of the tree: the panel headers take over.
    function changeFocusedItem(processedItem: ProcessedMenuItem | undefined, options: { focusOnNext?: boolean; selfCheck?: boolean; allowHeaderFocus?: boolean } = {}): void {
        if (!processedItem) return;
        const { focusOnNext, selfCheck, allowHeaderFocus = true } = options;
        if (focusedItem.value && focusedItem.value.key !== processedItem.key) {
            focusedItem.value = processedItem;
            scrollInView();
        } else if (allowHeaderFocus) {
            const element = tree();
            if (element) emit('headerFocus', { tree: element, focusOnNext, selfCheck });
        }
    }

    function onFocus(event: FocusEvent): void {
        focused.value = true;
        // Entered from its own header (ArrowDown): start at the top. From anywhere else (the next header's ArrowUp):
        // start at the bottom.
        const panel = (event.currentTarget as HTMLElement).closest('[data-slot=panel-menu-panel]');
        const fromOwnPanel = !!panel && event.relatedTarget instanceof Node && panel.contains(event.relatedTarget);
        focusedItem.value = focusedItem.value ?? (fromOwnPanel ? findFirstItem() : findLastItem()) ?? null;
    }

    function onBlur(): void {
        focused.value = false;
        focusedItem.value = null;
        searchValue = '';
    }

    function onArrowLeftKey(): void {
        const current = focusedItem.value;
        if (!current) return;
        if (activeItemPath.value.some((p) => p.key === current.key)) activeItemPath.value = activeItemPath.value.filter((p) => p.key !== current.key);
        else focusedItem.value = current.parent ?? current;
    }

    function onArrowRightKey(event: KeyboardEvent): void {
        const current = focusedItem.value;
        if (!current || current.items.length === 0) return;
        if (activeItemPath.value.some((p) => p.key === current.key)) onArrowDownKey(event);
        else activeItemPath.value = [...activeItemPath.value.filter((p) => p.parentKey !== current.parentKey), current];
    }

    function onArrowDownKey(event: KeyboardEvent): void {
        changeFocusedItem(focusedItem.value ? findNextItem(focusedItem.value) : findFirstItem(), { focusOnNext: true });
        event.preventDefault();
    }

    function onEnterKey(): void {
        const id = focusedItemId.value;
        if (!focusedItem.value || !id) return;
        const element = tree()?.querySelector<HTMLElement>(`li[id="${id}"]`);
        // The item's own element (or the slot wrapper's bound action), never one inside its nested group.
        const action = activationTarget(element?.querySelector<HTMLElement>(':scope > [data-slot=panel-menu-item]'));
        (action ?? element)?.click();
    }

    function searchItems(char: string): void {
        searchValue = searchValue + char;
        let matched: ProcessedMenuItem | undefined;
        if (focusedItem.value) {
            const index = indexOf(focusedItem.value);
            matched = visibleItems.value.slice(index).find(isItemMatched) ?? visibleItems.value.slice(0, index).find(isItemMatched);
        } else {
            matched = visibleItems.value.find(isItemMatched);
        }
        if (!matched && !focusedItem.value) matched = findFirstItem();
        if (matched) changeFocusedItem(matched, { allowHeaderFocus: false });
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchValue = '';
            searchTimeout = undefined;
        }, 500);
    }

    function onKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                onArrowDownKey(event);
                break;
            case 'ArrowUp':
                changeFocusedItem(focusedItem.value ? findPrevItem(focusedItem.value) : findLastItem(), { selfCheck: true });
                event.preventDefault();
                break;
            case 'ArrowLeft':
                if (focusedItem.value) event.preventDefault();
                onArrowLeftKey();
                break;
            case 'ArrowRight':
                if (focusedItem.value) event.preventDefault();
                onArrowRightKey(event);
                break;
            case 'Home':
                changeFocusedItem(findFirstItem(), { allowHeaderFocus: false });
                event.preventDefault();
                break;
            case 'End':
                changeFocusedItem(findLastItem(), { focusOnNext: true, allowHeaderFocus: false });
                event.preventDefault();
                break;
            case 'Space':
            case 'Enter':
            case 'NumpadEnter':
                onEnterKey();
                event.preventDefault();
                break;
            case 'Escape':
            case 'Tab':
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

    // One open group per level: opening an item closes its siblings (a clicked leaf is recorded too, as in PrimeVue).
    function onItemToggle(event: { processedItem: ProcessedMenuItem; expanded: boolean }): void {
        const { processedItem, expanded } = event;
        if (props.expandedKeys) {
            emit('itemToggle', { item: processedItem.item, expanded });
        } else {
            const path = activeItemPath.value.filter((p) => p.parentKey !== processedItem.parentKey);
            activeItemPath.value = expanded ? [...path, processedItem] : path;
        }
        focusedItem.value = processedItem;
        tree()?.focus();
    }

    function onItemMouseMove(event: { processedItem: ProcessedMenuItem }): void {
        if (focused.value) focusedItem.value = event.processedItem;
    }

    function findProcessedItemByItemKey(key: string, items: ProcessedMenuItem[] = processedItems.value): ProcessedMenuItem | undefined {
        for (const p of items) {
            if (p.item.key === key) return p;
            const matched = findProcessedItemByItemKey(key, p.items);
            if (matched) return matched;
        }
        return undefined;
    }

    // PrimeVue rebuilds the open path from the keys when it is created and whenever a new keys object arrives.
    watch(
        () => props.expandedKeys,
        (keys) => {
            activeItemPath.value = Object.entries(keys ?? {}).flatMap(([key, value]) => {
                const p = value ? findProcessedItemByItemKey(key) : undefined;
                return p ? [p] : [];
            });
        },
        { immediate: true }
    );

    // The items are native buttons; should one hold focus, its Space keyup must not click it after onKeyDown has.
    function onKeyUp(event: KeyboardEvent): void {
        if (event.code === 'Space') event.preventDefault();
    }

    onBeforeUnmount(() => clearTimeout(searchTimeout));
</script>

<template>
    <PanelMenuSub
        :id="`${props.panelId}_list`"
        ref="treeRef"
        role="tree"
        :tabindex="-1"
        :aria-activedescendant="focused ? (focusedItemId ?? undefined) : undefined"
        :panel-id="props.panelId"
        :focused-item-id="focused ? focusedItemId : null"
        :items="processedItems"
        :level="0"
        :active-item-path="activeItemPath"
        :templates="props.templates"
        @focus="onFocus"
        @blur="onBlur"
        @keydown="onKeyDown"
        @keyup="onKeyUp"
        @item-toggle="onItemToggle"
        @item-mousemove="onItemMouseMove"
    />
</template>
