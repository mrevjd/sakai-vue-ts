<script setup lang="ts">
    import { computed, onBeforeUnmount, provide, ref, useId, watch, type VNode } from 'vue';
    import { IconAngleDown } from '@/components/icons';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { isEmptyValue } from '@/utils/fieldSort';
    import { absolutePosition, getOuterWidth, OVERLAY_Z_INDEX, ZIndex } from '@/utils/overlay';
    import Tree from './Tree.vue';
    import { ancestorKeysOfSelected, findNode, IN_TREE_SELECT, selectedKeys, type TreeNodeLike, type TreeSelectionKeys, type TreeSelectionMode } from './model';

    // A port of PrimeVue 4.5.5's TreeSelect: a readonly combobox input holds focus and the keys, the panel is
    // teleported to the body and positioned under the field, and expansion lives here (d_expandedKeys), so it
    // outlives the tree, which unmounts with the panel.
    const props = withDefaults(
        defineProps<{
            options: TreeNodeLike[];
            selectionMode?: TreeSelectionMode;
            placeholder?: string;
            filter?: boolean;
            expandedKeys?: Record<string, boolean> | null;
            /** PrimeVue's scrollHeight: the tree scrolls inside the panel past this height. */
            scrollHeight?: string;
            class?: string;
        }>(),
        { selectionMode: 'single', placeholder: undefined, filter: false, expandedKeys: null, scrollHeight: '20rem', class: undefined }
    );

    const model = defineModel<TreeSelectionKeys | null>({ default: null });
    const emit = defineEmits<{
        'update:expandedKeys': [keys: Record<string, boolean>];
        'node-select': [node: TreeNodeLike];
        'node-unselect': [node: TreeNodeLike];
    }>();

    provide(IN_TREE_SELECT, true);

    const container = ref<HTMLElement | null>(null);
    const focusInput = ref<HTMLInputElement | null>(null);
    const overlay = ref<HTMLElement | null>(null);
    const overlayVisible = ref(false);
    const focused = ref(false);
    const listId = `${useId()}_list`;

    const dExpandedKeys = ref<Record<string, boolean>>({ ...props.expandedKeys });
    watch(
        () => props.expandedKeys,
        (keys) => {
            dExpandedKeys.value = keys ?? {};
        }
    );

    const label = computed(() => {
        const labels = selectedKeys(model.value)
            .map((key) => findNode(props.options ?? [], key)?.label)
            .filter((text): text is string => Boolean(text));
        return labels.length > 0 ? labels.join(', ') : props.placeholder;
    });
    // PrimeVue's label template shows `label || 'empty'`, kept hidden (p-treeselect-label-empty) while there is neither
    // a placeholder nor a value, so the field keeps its height; a value whose keys match no option shows it.
    const labelEmpty = computed(() => !props.placeholder && isEmptyValue(model.value));
    const emptyOptions = computed(() => !props.options || props.options.length === 0);

    // PrimeVue's updateTreeState: a value set from outside (not by a pick in the panel) opens the path to each
    // selected node, on mount, on a model change and when the options arrive.
    let selfChange = false;
    function updateTreeState(): void {
        if (!model.value || emptyOptions.value) return;
        const keys = ancestorKeysOfSelected(props.options, model.value, props.selectionMode === 'checkbox');
        if (keys.length === 0) return;
        const next = { ...dExpandedKeys.value };
        for (const key of keys) next[key] = true;
        dExpandedKeys.value = next;
        emit('update:expandedKeys', next);
    }
    watch(
        model,
        () => {
            if (!selfChange) updateTreeState();
            selfChange = false;
        },
        { immediate: true }
    );
    watch(() => props.options, updateTreeState);

    function show(): void {
        overlayVisible.value = true;
    }

    function hide(): void {
        overlayVisible.value = false;
        focusInput.value?.focus();
    }

    function onClick(event: MouseEvent): void {
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT') return;
        if (!overlay.value || !overlay.value.contains(target)) {
            if (overlayVisible.value) hide();
            else show();
            focusInput.value?.focus();
        }
    }

    function onSelectionChange(keys: TreeSelectionKeys | null): void {
        selfChange = true;
        model.value = keys;
    }

    function onNodeSelect(node: TreeNodeLike): void {
        emit('node-select', node);
        if (props.selectionMode === 'single') hide();
    }

    function onNodeToggle(keys: Record<string, boolean>): void {
        dExpandedKeys.value = keys;
        emit('update:expandedKeys', keys);
    }

    // PrimeVue's getFocusableElements, less its hidden focusable spans when asked.
    function focusableElements(withoutHidden: boolean): HTMLElement[] {
        if (!overlay.value) return [];
        const selector =
            'button:not([tabindex="-1"]):not([disabled]), [href]:not([tabindex="-1"]), input:not([tabindex="-1"]):not([disabled]), select:not([tabindex="-1"]):not([disabled]), textarea:not([tabindex="-1"]):not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled]), [contenteditable]:not([tabindex="-1"]):not([disabled])';
        return Array.from(overlay.value.querySelectorAll<HTMLElement>(selector)).filter((element) => !(withoutHidden && element.hasAttribute('data-hidden-focusable')) && !element.hidden);
    }

    // Focus that lands on a hidden span from the field enters the panel at that end; from inside the panel it
    // leaves for the field, so Tab cycles between the field and the panel while it is open.
    function onFirstHiddenFocus(event: FocusEvent): void {
        const target = event.relatedTarget === focusInput.value ? focusableElements(true)[0] : focusInput.value;
        target?.focus();
    }

    function onLastHiddenFocus(event: FocusEvent): void {
        const elements = focusableElements(true);
        const target = event.relatedTarget === focusInput.value ? elements[elements.length - 1] : focusInput.value;
        target?.focus();
    }

    // The focus moves itself once the panel is in (onOverlayEnter), so opening by key needs no focus of its own:
    // PrimeVue's onArrowDownKey also focuses a `[data-pc-section="treeitem"]`, which matches nothing in 4.5.5.
    function onArrowDownKey(event: KeyboardEvent): void {
        if (overlayVisible.value) return;
        show();
        event.preventDefault();
    }

    function onKeyDown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'ArrowDown':
                onArrowDownKey(event);
                break;
            case 'Space':
            case 'Enter':
            case 'NumpadEnter':
                if (overlayVisible.value) hide();
                else onArrowDownKey(event);
                event.preventDefault();
                break;
            case 'Escape':
                if (overlayVisible.value) {
                    hide();
                    event.preventDefault();
                }
                break;
            case 'Tab':
                // PrimeVue's hasFocusableElements counts no hidden span, so a panel with nothing to focus lets Tab go.
                if (overlayVisible.value && focusableElements(true).length > 0) {
                    overlay.value?.querySelector<HTMLElement>('[data-hidden-focusable]')?.focus();
                    event.preventDefault();
                }
                break;
        }
    }

    function onOverlayKeydown(event: KeyboardEvent): void {
        if (event.code === 'Escape') hide();
    }

    // PrimeVue closes on a click outside the field and the panel, and its hide() focuses the field even when the click
    // focused another control, taking focus from it. The field takes focus here only when the click left none.
    function onOutsideClick(event: MouseEvent): void {
        const target = event.target as Node;
        if (!overlayVisible.value || container.value?.contains(target) || overlay.value?.contains(target)) return;
        overlayVisible.value = false;
        if (!document.activeElement || document.activeElement === document.body) focusInput.value?.focus();
    }

    useHideOnScrollOrResize(container, overlayVisible, hide);

    // PrimeVue's onOverlayEnter and onOverlayAfterEnter, run as a vnode hook so the tree's nodes have set their tab
    // stops first; the first focusable element is the first hidden span, which forwards focus into the panel.
    function onOverlayMounted(vnode: VNode): void {
        const element = vnode.el as HTMLElement | null;
        if (!element || !container.value) return;
        ZIndex.set('overlay', element, OVERLAY_Z_INDEX);
        element.style.minWidth = `${getOuterWidth(container.value)}px`;
        absolutePosition(element, container.value);
        focusableElements(false)[0]?.focus();
        document.addEventListener('click', onOutsideClick, true);
        element.querySelector('[role=treeitem][aria-selected=true] > [data-slot=tree-node-content], [role=treeitem][aria-checked=true] > [data-slot=tree-node-content]')?.scrollIntoView({ block: 'nearest', inline: 'start' });
    }

    function onOverlayBeforeUnmount(vnode: VNode): void {
        document.removeEventListener('click', onOutsideClick, true);
        ZIndex.clear(vnode.el as HTMLElement | null);
    }

    onBeforeUnmount(() => {
        document.removeEventListener('click', onOutsideClick, true);
        ZIndex.clear(overlay.value);
    });
</script>

<template>
    <div
        ref="container"
        :class="cn('relative flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 text-left text-sm', focused && 'ring-3 ring-ring/50', props.class)"
        data-slot="tree-select-trigger"
        @click="onClick"
    >
        <div class="sr-only">
            <input
                ref="focusInput"
                type="text"
                role="combobox"
                readonly
                aria-haspopup="tree"
                :aria-expanded="overlayVisible"
                :aria-controls="overlayVisible ? listId : undefined"
                data-slot="tree-select-input"
                @focus="focused = true"
                @blur="focused = false"
                @keydown="onKeyDown"
            />
        </div>
        <span
            :class="cn('truncate', label === props.placeholder && 'text-muted-foreground', labelEmpty && 'invisible overflow-hidden')"
            :data-placeholder="(label === props.placeholder && label !== undefined) || undefined"
            :data-empty="labelEmpty || undefined"
            data-slot="tree-select-label"
            >{{ label || 'empty' }}</span
        >
        <div role="button" aria-haspopup="tree" :aria-expanded="overlayVisible" class="flex shrink-0 items-center" data-slot="tree-select-dropdown">
            <IconAngleDown class="size-4 opacity-50" />
        </div>
        <Teleport to="body">
            <div
                v-if="overlayVisible"
                ref="overlay"
                class="absolute top-0 left-0 flex flex-col rounded-lg bg-popover p-2 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
                data-slot="tree-select-content"
                @vue:mounted="onOverlayMounted"
                @vue:before-unmount="onOverlayBeforeUnmount"
                @keydown="onOverlayKeydown"
            >
                <span role="presentation" class="sr-only" tabindex="0" data-hidden-focusable @focus="onFirstHiddenFocus" />
                <div class="overflow-auto" :style="{ maxHeight: props.scrollHeight }" data-slot="tree-select-tree-container">
                    <Tree
                        v-if="!emptyOptions"
                        :id="listId"
                        :value="props.options"
                        :selection-mode="props.selectionMode"
                        :selection-keys="model"
                        :expanded-keys="dExpandedKeys"
                        :filter="props.filter"
                        @update:selection-keys="onSelectionChange"
                        @update:expanded-keys="onNodeToggle"
                        @node-select="onNodeSelect"
                        @node-unselect="emit('node-unselect', $event)"
                    />
                    <div v-else class="p-2 text-muted-foreground" data-slot="tree-select-empty">No available options</div>
                </div>
                <span role="presentation" class="sr-only" tabindex="0" data-hidden-focusable @focus="onLastHiddenFocus" />
            </div>
        </Teleport>
    </div>
</template>
