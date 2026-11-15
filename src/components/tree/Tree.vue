<script setup lang="ts">
    import { computed, inject, ref, watch } from 'vue';
    import { Input } from '@/components/ui/input';
    import { IconSearch } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import TreeNode from './TreeNode.vue';
    import { filterNodes, IN_TREE_SELECT, toggleNodeSelection, type CheckboxChange, type NodeClick, type TreeNodeLike, type TreeSelectionKeys, type TreeSelectionMode } from './model';

    // A port of PrimeVue 4.5.5's Tree. selectionKeys is a model that keeps its own state when the page binds none (the
    // TreeDoc filter card relies on that); expandedKeys is PrimeVue's d_expandedKeys, a local copy the prop resets.
    const props = withDefaults(
        defineProps<{
            value: TreeNodeLike[];
            selectionMode?: TreeSelectionMode;
            expandedKeys?: Record<string, boolean> | null;
            filter?: boolean;
            filterPlaceholder?: string;
            class?: string;
        }>(),
        { selectionMode: undefined, expandedKeys: null, filter: false, filterPlaceholder: undefined, class: undefined }
    );

    const selectionKeysModel = defineModel<TreeSelectionKeys | null>('selectionKeys', { default: null });
    const emit = defineEmits<{
        'update:expandedKeys': [keys: Record<string, boolean>];
        'node-expand': [node: TreeNodeLike];
        'node-collapse': [node: TreeNodeLike];
        'node-select': [node: TreeNodeLike];
        'node-unselect': [node: TreeNodeLike];
    }>();

    const inTreeSelect = inject(IN_TREE_SELECT, false);

    const dExpandedKeys = ref<Record<string, boolean>>({ ...props.expandedKeys });
    watch(
        () => props.expandedKeys,
        (keys) => {
            dExpandedKeys.value = keys ?? {};
        }
    );

    const filterValue = ref('');
    const valueToRender = computed(() => filterNodes(props.value ?? [], props.filter ? filterValue.value : ''));
    const empty = computed(() => valueToRender.value.length === 0);

    function onNodeToggle(node: TreeNodeLike): void {
        const keys = { ...dExpandedKeys.value };
        if (keys[node.key]) {
            delete keys[node.key];
            emit('node-collapse', node);
        } else {
            keys[node.key] = true;
            emit('node-expand', node);
        }
        dExpandedKeys.value = keys;
        emit('update:expandedKeys', keys);
    }

    function onNodeClick(event: NodeClick): void {
        if (props.selectionMode == null || props.selectionMode === 'checkbox' || event.node.selectable === false) return;
        const { keys, selected } = toggleNodeSelection(props.selectionMode, selectionKeysModel.value, event.node);
        if (selected) emit('node-select', event.node);
        else emit('node-unselect', event.node);
        selectionKeysModel.value = keys;
    }

    function onCheckboxChange(event: CheckboxChange): void {
        selectionKeysModel.value = event.selectionKeys;
        if (event.check) emit('node-select', event.node);
        else emit('node-unselect', event.node);
    }

    // PrimeVue's filter keyup cancels Enter, so a tree inside a form does not submit it.
    function onFilterKeyup(event: KeyboardEvent): void {
        if (event.code === 'Enter' || event.code === 'NumpadEnter') event.preventDefault();
    }

    watch(
        () => props.selectionMode,
        () => {
            selectionKeysModel.value = null;
        }
    );
</script>

<template>
    <div :class="cn('flex flex-col gap-2', props.class)" data-slot="tree">
        <div v-if="props.filter" class="relative">
            <IconSearch class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input v-model="filterValue" autocomplete="off" :placeholder="props.filterPlaceholder" class="pl-8" data-slot="tree-filter" @keyup="onFilterKeyup" />
        </div>
        <div data-slot="tree-wrapper">
            <ul v-if="!empty" role="tree" class="flex flex-col gap-0.5" data-slot="tree-root">
                <TreeNode
                    v-for="(node, index) in valueToRender"
                    :key="node.key"
                    :node="node"
                    :level="1"
                    :index="index"
                    :set-size="valueToRender.length"
                    :expanded-keys="dExpandedKeys"
                    :selection-mode="props.selectionMode"
                    :selection-keys="selectionKeysModel"
                    @node-toggle="onNodeToggle"
                    @node-click="onNodeClick"
                    @checkbox-change="onCheckboxChange"
                />
            </ul>
            <!-- PrimeVue's locale.emptyMessage default; inside a TreeSelect the select shows its own. -->
            <div v-else-if="!inTreeSelect" class="p-2 text-sm text-muted-foreground" data-slot="tree-empty"><slot name="empty">No available options</slot></div>
        </div>
    </div>
</template>
