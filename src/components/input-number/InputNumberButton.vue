<script setup lang="ts">
    import { IconAngleDown, IconAngleUp } from '@/components/icons';

    // One of InputNumber's spin buttons: out of the tab order and hidden from assistive technology, as PrimeVue's
    // are, since the field itself spins with the arrow keys. The parent binds the press-and-hold listeners.
    const props = defineProps<{ kind: 'increment' | 'decrement'; disabled?: boolean; atBound?: boolean; icon?: string }>();
</script>

<template>
    <button type="button" :disabled="props.disabled" tabindex="-1" aria-hidden="true" :data-disabled="props.atBound || undefined" :data-slot="`input-number-${props.kind}`">
        <slot name="icon">
            <span v-if="props.icon" :class="props.icon" />
            <IconAngleUp v-else-if="props.kind === 'increment'" class="size-4" />
            <IconAngleDown v-else class="size-4" />
        </slot>
    </button>
</template>
