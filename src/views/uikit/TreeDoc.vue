<script setup lang="ts">
    import { onMounted, ref } from 'vue';
    import { createColumns, DataTable } from '@/components/data-table';
    import { Tree, type TreeSelectionKeys } from '@/components/tree';
    import { NodeService } from '@/service/NodeService';
    import type { TreeNode, TreeTableNode } from '@/service/types';

    // The nodes go in as NodeService gives them, as main's TreeTable :value; the columns read their fields under `data`.
    type TreeRow = TreeTableNode & Record<string, unknown>;

    const treeValue = ref<TreeNode[]>([]);
    const selectedTreeValue = ref<TreeSelectionKeys | null>(null);
    const treeTableValue = ref<TreeRow[]>([]);
    const selectedTreeTableValue = ref<TreeSelectionKeys | null>(null);

    const columnHelper = createColumns<TreeRow>();

    // TanStack makes every accessor column sortable unless told otherwise; the upstream TreeTable sorted nothing.
    const columns = columnHelper.columns([
        columnHelper.accessor((node) => node.data.name, { id: 'name', header: 'Name', enableSorting: false, meta: { expander: true } }),
        columnHelper.accessor((node) => node.data.size, { id: 'size', header: 'Size', enableSorting: false }),
        columnHelper.accessor((node) => node.data.type, { id: 'type', header: 'Type', enableSorting: false })
    ]);

    onMounted(() => {
        NodeService.getTreeNodes().then((data: TreeNode[]) => (treeValue.value = data));
        NodeService.getTreeTableNodes().then((data: TreeTableNode[]) => (treeTableValue.value = data as TreeRow[]));
    });
</script>

<template>
    <div class="card">
        <div class="font-semibold text-xl mb-4">Tree</div>
        <Tree :value="treeValue" selection-mode="checkbox" v-model:selection-keys="selectedTreeValue" />
    </div>

    <div class="card">
        <div class="font-semibold text-xl mb-4">Tree with Filter</div>
        <Tree :value="treeValue" selection-mode="single" filter filter-placeholder="Search" />
    </div>

    <div class="card">
        <div class="font-semibold text-xl mb-4">TreeTable</div>
        <DataTable :columns="columns" :data="treeTableValue" row-key="key" sub-rows-key="children" selectable v-model:selection-keys="selectedTreeTableValue" />
    </div>
</template>
