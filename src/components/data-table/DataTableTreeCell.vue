<script setup lang="ts">
    import TreeCheckbox from '@/components/tree/TreeCheckbox.vue';
    import DataTableRowToggle from './DataTableRowToggle.vue';

    // PrimeVue 4.5.5 TreeTable's expander BodyCell: the toggle carries the level's indent as its left margin and is
    // kept, hidden, on a leaf so every label lines up; in checkbox mode the node checkbox sits between it and the label.
    // Both controls are out of the tab order (tabindex -1): the row takes the keys.
    const props = defineProps<{ level: number; indentation: number; leaf: boolean; expanded: boolean; checkbox: boolean; checked: boolean; partial: boolean }>();
    const emit = defineEmits<{ toggle: []; 'checkbox-toggle': [] }>();
</script>

<template>
    <span class="inline-flex items-center gap-1">
        <DataTableRowToggle :expanded="props.expanded" tabindex="-1" :style="{ marginLeft: `${props.level * props.indentation}rem`, visibility: props.leaf ? 'hidden' : 'visible' }" @toggle="emit('toggle')" />
        <TreeCheckbox v-if="props.checkbox" :checked="props.checked" :partial="props.partial" @toggle="emit('checkbox-toggle')" />
        <slot />
    </span>
</template>
