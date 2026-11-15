<script setup lang="ts">
    import { computed, nextTick, onMounted, ref, type Component } from 'vue';
    import { IconAngleDown, IconAngleRight } from '@/components/icons';
    import { resolveIcon } from '@/components/resolveIcon';
    import { cn } from '@/lib/utils';
    import TreeCheckbox from './TreeCheckbox.vue';
    import { isChecked, isLeaf, isPartialChecked, propagateDown, propagateUp, type CheckboxChange, type NodeClick, type TreeNodeLike, type TreeSelectionKeys, type TreeSelectionMode } from './model';
    import { findBeforeClickableNode, findLastVisibleDescendant, findNextSiblingOfAncestor, focusRowChange, parentNodeElement, setAllNodesTabIndexes, TREE_ITEM } from './treeFocus';

    // A port of PrimeVue 4.5.5's TreeNode: the nested list markup its keyboard handling walks, its click and key
    // rules, and its checkbox propagation, which runs up the chain of nodes as the change bubbles to the Tree.

    const props = defineProps<{
        node: TreeNodeLike;
        level: number;
        index: number;
        setSize: number;
        expandedKeys: Record<string, boolean>;
        selectionMode?: TreeSelectionMode;
        selectionKeys?: TreeSelectionKeys | null;
    }>();

    const emit = defineEmits<{ 'node-toggle': [node: TreeNodeLike]; 'node-click': [event: NodeClick]; 'checkbox-change': [event: CheckboxChange] }>();

    const currentNode = ref<HTMLElement | null>(null);
    // Instance flags, as on PrimeVue's component: not state any render depends on.
    let nodeTouched = false;
    let toggleClicked = false;

    const hasChildren = computed(() => (props.node.children?.length ?? 0) > 0);
    const expanded = computed(() => props.expandedKeys[props.node.key] === true);
    const leaf = computed(() => isLeaf(props.node));
    const selectable = computed(() => (props.node.selectable === false ? false : props.selectionMode != null));
    const selected = computed(() => (props.selectionMode && props.selectionKeys ? props.selectionKeys[props.node.key] === true : false));
    const checkboxMode = computed(() => props.selectionMode === 'checkbox' && props.node.selectable !== false);
    const checked = computed(() => isChecked(props.selectionKeys, props.node.key));
    const partialChecked = computed(() => isPartialChecked(props.selectionKeys, props.node.key));
    const rowSelectionMode = computed(() => props.selectionMode === 'single' || props.selectionMode === 'multiple');
    const icon = computed<Component | undefined>(() => (typeof props.node.icon === 'string' ? resolveIcon(props.node.icon) : props.node.icon));

    function toggle(): void {
        emit('node-toggle', props.node);
        toggleClicked = true;
    }

    function onClick(event: Event): void {
        if (toggleClicked) {
            toggleClicked = false;
            return;
        }
        if (checkboxMode.value) toggleCheckbox();
        else if (props.selectionMode !== 'checkbox') emit('node-click', { originalEvent: event, nodeTouched, node: props.node });
        nodeTouched = false;
    }

    function onTouchEnd(): void {
        nodeTouched = true;
    }

    function toggleCheckbox(): void {
        const selectionKeys = { ...props.selectionKeys };
        const check = !checked.value;
        propagateDown(props.node, check, selectionKeys);
        emit('checkbox-change', { node: props.node, check, selectionKeys });
    }

    function onChildCheckboxChange(event: CheckboxChange): void {
        emit('checkbox-change', { ...event, selectionKeys: propagateUp(props.node, event.check, event.selectionKeys) });
    }

    // PrimeVue's isSameNode: keys from this item or a control inside its own row, not from a nested item.
    function isSameNode(event: KeyboardEvent): boolean {
        const target = event.target as HTMLElement;
        return event.currentTarget === target || event.currentTarget === target.closest(TREE_ITEM);
    }

    // PrimeVue walks from the key's target, treating a focused toggle as its item. A clicked checkbox can hold focus
    // too; PrimeVue then walks from inside the checkbox and strands focus, so it counts as its item here.
    function nodeElementOf(event: KeyboardEvent, toggleCounts: boolean): HTMLElement {
        const target = event.target as HTMLElement;
        const control = target.closest('[data-slot=tree-checkbox]') ?? (toggleCounts ? target.closest('[data-slot=tree-node-toggle]') : null);
        return control ? control.closest<HTMLElement>(TREE_ITEM)! : target;
    }

    function onArrowDown(event: KeyboardEvent): void {
        const nodeElement = nodeElementOf(event, true);
        const listElement = nodeElement.children[1];
        if (listElement?.children[0]) focusRowChange(nodeElement, listElement.children[0] as HTMLElement);
        else if (nodeElement.nextElementSibling) focusRowChange(nodeElement, nodeElement.nextElementSibling as HTMLElement);
        else {
            const next = findNextSiblingOfAncestor(nodeElement);
            if (next) focusRowChange(nodeElement, next);
        }
        event.preventDefault();
    }

    function onArrowUp(event: KeyboardEvent): void {
        const nodeElement = nodeElementOf(event, false);
        const previous = nodeElement.previousElementSibling as HTMLElement | null;
        if (previous) focusRowChange(nodeElement, previous, findLastVisibleDescendant(previous));
        else {
            const parent = parentNodeElement(nodeElement);
            if (parent) focusRowChange(nodeElement, parent);
        }
        event.preventDefault();
    }

    // PrimeVue does not prevent the key's default here, and moves on once the children have rendered.
    function onArrowRight(event: KeyboardEvent): void {
        if (leaf.value || expanded.value) return;
        (event.currentTarget as HTMLElement).tabIndex = -1;
        emit('node-toggle', props.node);
        void nextTick(() => onArrowDown(event));
    }

    function onArrowLeft(event: KeyboardEvent): void {
        const item = event.currentTarget as HTMLElement;
        if (props.level === 0 && !expanded.value) return;
        if (expanded.value && !leaf.value) {
            item.querySelector<HTMLElement>('[data-slot=tree-node-toggle]')?.click();
            return;
        }
        const target = findBeforeClickableNode(item);
        if (target) focusRowChange(item, target);
    }

    // PrimeVue's setTabIndexForSelectionMode: Enter or Space takes the item out of the tab order, unless it came by touch.
    function setTabIndexForSelectionMode(event: KeyboardEvent): void {
        if (props.selectionMode == null || !currentNode.value?.parentElement) return;
        const elements = Array.from(currentNode.value.parentElement.querySelectorAll<HTMLElement>(TREE_ITEM));
        (event.currentTarget as HTMLElement).tabIndex = nodeTouched === false ? -1 : 0;
        if (elements.length > 0 && elements.every((element) => element.tabIndex === -1)) elements[0]!.tabIndex = 0;
    }

    function onKeyDown(event: KeyboardEvent): void {
        if (!isSameNode(event)) return;
        switch (event.code) {
            case 'Tab':
                if (currentNode.value) setAllNodesTabIndexes(currentNode.value);
                break;
            case 'ArrowDown':
                onArrowDown(event);
                break;
            case 'ArrowUp':
                onArrowUp(event);
                break;
            case 'ArrowRight':
                onArrowRight(event);
                break;
            case 'ArrowLeft':
                onArrowLeft(event);
                break;
            case 'Enter':
            case 'NumpadEnter':
            case 'Space':
                setTabIndexForSelectionMode(event);
                onClick(event);
                event.preventDefault();
                break;
        }
    }

    onMounted(() => {
        if (currentNode.value) setAllNodesTabIndexes(currentNode.value);
    });
</script>

<template>
    <li
        ref="currentNode"
        role="treeitem"
        :aria-label="props.node.label"
        :aria-selected="rowSelectionMode ? selected : undefined"
        :aria-checked="checkboxMode ? checked : undefined"
        :aria-expanded="hasChildren ? expanded : undefined"
        :aria-setsize="props.setSize"
        :aria-posinset="props.index + 1"
        :aria-level="props.level"
        :tabindex="props.index === 0 ? 0 : -1"
        class="outline-none [&:focus-visible>[data-slot=tree-node-content]]:ring-2 [&:focus-visible>[data-slot=tree-node-content]]:ring-ring"
        data-slot="tree-node"
        @keydown="onKeyDown"
    >
        <div
            :class="cn('flex items-center gap-1 rounded-md px-1 py-1 text-sm hover:bg-muted data-[highlighted]:bg-accent', selectable && 'cursor-pointer select-none')"
            :data-highlighted="selected || undefined"
            :data-selectable="selectable || undefined"
            data-slot="tree-node-content"
            @click="onClick"
            @touchend="onTouchEnd"
        >
            <button
                type="button"
                tabindex="-1"
                :class="cn('flex size-6 shrink-0 items-center justify-center rounded-sm hover:bg-muted', leaf && 'invisible')"
                :aria-label="`Toggle ${props.node.label}`"
                :data-leaf="leaf || undefined"
                data-slot="tree-node-toggle"
                @click="toggle"
            >
                <IconAngleDown v-if="expanded" class="size-4" />
                <IconAngleRight v-else class="size-4" />
            </button>
            <TreeCheckbox v-if="checkboxMode" :checked="checked" :partial="partialChecked" data-slot="tree-checkbox" />
            <component :is="icon" v-if="icon" class="size-4 shrink-0 text-muted-foreground" data-slot="tree-node-icon" />
            <!-- PrimeVue stops keys inside the label, so a node template's own inputs do not drive the tree. -->
            <span data-slot="tree-node-label" @keydown.stop>{{ props.node.label }}</span>
        </div>
        <ul v-if="hasChildren && expanded" role="group" class="flex flex-col gap-0.5 pl-5" data-slot="tree-node-children">
            <TreeNode
                v-for="(child, childIndex) in props.node.children"
                :key="child.key"
                :node="child"
                :level="props.level + 1"
                :index="childIndex"
                :set-size="props.node.children!.length"
                :expanded-keys="props.expandedKeys"
                :selection-mode="props.selectionMode"
                :selection-keys="props.selectionKeys"
                @node-toggle="emit('node-toggle', $event)"
                @node-click="emit('node-click', $event)"
                @checkbox-change="onChildCheckboxChange"
            />
        </ul>
    </li>
</template>
