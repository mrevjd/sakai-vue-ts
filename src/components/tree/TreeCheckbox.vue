<script setup lang="ts">
    import { IconCheck, IconMinus } from '@/components/icons';
    import { Checkbox } from '@/components/ui/checkbox';

    const props = withDefaults(defineProps<{ checked: boolean; partial: boolean; disabled?: boolean }>(), { disabled: false });
</script>

<template>
    <!-- The node checkbox of PrimeVue's Tree and TreeTable: controlled by the selection record, out of the tab order,
         toggled by its row (a click bubbles to it, Enter and Space are the row's), and showing a minus when partial. -->
    <Checkbox :model-value="props.partial ? 'indeterminate' : props.checked" :disabled="props.disabled" tabindex="-1">
        <template #default="{ state }">
            <IconMinus v-if="state === 'indeterminate'" />
            <IconCheck v-else />
        </template>
    </Checkbox>
</template>
