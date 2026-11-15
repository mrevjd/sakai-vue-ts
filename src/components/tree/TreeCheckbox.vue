<script setup lang="ts">
    import { IconCheck, IconMinus } from '@/components/icons';
    import { Checkbox } from '@/components/ui/checkbox';

    const props = withDefaults(defineProps<{ checked: boolean; partial: boolean; disabled?: boolean }>(), { disabled: false });
    // The box's own change, PrimeVue's Checkbox change event: TreeTable toggles on it, Tree on the row click instead.
    const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
    <!-- The node checkbox of PrimeVue's Tree and TreeTable: controlled by the selection, out of the tab order (Enter
         and Space are the row's), and showing a minus when partial. -->
    <Checkbox :model-value="props.partial ? 'indeterminate' : props.checked" :disabled="props.disabled" tabindex="-1" @update:model-value="emit('toggle')">
        <template #default="{ state }">
            <IconMinus v-if="state === 'indeterminate'" />
            <IconCheck v-else />
        </template>
    </Checkbox>
</template>
