<script setup lang="ts">
    import { computed, type HTMLAttributes } from 'vue';
    import { cn } from '@/lib/utils';

    // primevue/progressbar's props. The vendored Progress cannot carry the label: its indicator is a full-width bar
    // shifted left, so text inside it would be cut off rather than sitting in the filled part.
    const props = withDefaults(defineProps<{ value?: number | null; mode?: 'determinate' | 'indeterminate'; showValue?: boolean; class?: HTMLAttributes['class'] }>(), {
        value: null,
        mode: 'determinate',
        showValue: true,
        class: undefined
    });

    const determinate = computed(() => props.mode === 'determinate');
    const showLabel = computed(() => props.value != null && props.value !== 0 && props.showValue);
</script>

<template>
    <!-- 1.25rem tall, Aura's progressbar height, so the label fits inside the bar. -->
    <div role="progressbar" aria-valuemin="0" :aria-valuenow="props.value ?? undefined" aria-valuemax="100" data-slot="progressbar" :data-mode="props.mode" :class="cn('relative h-5 w-full overflow-hidden rounded-md bg-muted', props.class)">
        <div v-if="determinate" data-slot="progressbar-value" class="absolute inset-y-0 left-0 flex items-center justify-center overflow-hidden bg-primary transition-[width] duration-1000 ease-in-out" :style="{ width: `${props.value}%` }">
            <div v-if="showLabel" data-slot="progressbar-label" class="inline-flex items-center justify-center text-xs font-semibold text-primary-foreground">
                <slot>{{ props.value }}%</slot>
            </div>
        </div>
        <div v-else data-slot="progressbar-value" class="absolute inset-0 animate-pulse bg-primary" />
    </div>
</template>
