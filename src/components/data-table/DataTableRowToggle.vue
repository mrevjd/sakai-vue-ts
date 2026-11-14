<script setup lang="ts">
    import { IconAngleRight } from '@/components/icons';
    import { Button } from '@/components/ui/button';
    import { cn } from '@/lib/utils';

    const props = defineProps<{ expanded: boolean }>();
    const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
    <!-- The tree row keys find a row's toggle through this data-slot. -->
    <Button variant="ghost" size="icon-xs" data-slot="data-table-row-toggle" :aria-label="props.expanded ? 'Collapse row' : 'Expand row'" @click="emit('toggle')">
        <IconAngleRight :class="cn('transition-transform', props.expanded && 'rotate-90')" />
    </Button>
</template>
