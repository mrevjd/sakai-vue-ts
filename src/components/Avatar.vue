<script setup lang="ts">
    import type { Component, HTMLAttributes } from 'vue';
    import { cn } from '@/lib/utils';

    // primevue/avatar's props, with icon as a component. Not built on Reka's Avatar: its image shows only once loaded
    // and its fallback shows until then, where PrimeVue renders the img element alone from the start (so a failed
    // image is a broken image, not initials).
    const props = withDefaults(
        defineProps<{
            label?: string;
            icon?: Component;
            image?: string;
            size?: 'normal' | 'large' | 'xlarge';
            shape?: 'square' | 'circle';
            ariaLabel?: string;
            ariaLabelledby?: string;
            class?: HTMLAttributes['class'];
        }>(),
        { label: undefined, icon: undefined, image: undefined, size: 'normal', shape: 'square', ariaLabel: undefined, ariaLabelledby: undefined, class: undefined }
    );
    const emit = defineEmits<{ error: [event: Event] }>();
    defineSlots<{ default?: () => unknown; icon?: () => unknown }>();

    // The vendored Avatar's sizes and outline ring, so this looks as the port did until Plan 4c ports Aura's avatar.
    const sizes = { normal: 'size-8', large: 'size-10', xlarge: 'size-12' } as const;
    const shapes = { square: 'rounded-md after:rounded-md', circle: 'rounded-full after:rounded-full' } as const;
</script>

<template>
    <div
        data-slot="avatar"
        :data-size="props.size"
        :data-shape="props.shape"
        :aria-label="props.ariaLabel"
        :aria-labelledby="props.ariaLabelledby"
        :class="
            cn(
                'relative inline-flex shrink-0 items-center justify-center bg-muted text-sm text-muted-foreground select-none after:absolute after:inset-0 after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten',
                sizes[props.size],
                shapes[props.shape],
                props.image != null && !props.label && !props.icon && !$slots.icon && 'bg-transparent',
                props.class
            )
        "
    >
        <slot>
            <span v-if="props.label" data-slot="avatar-label">{{ props.label }}</span>
            <slot v-else-if="$slots.icon" name="icon" />
            <component :is="props.icon" v-else-if="props.icon" data-slot="avatar-icon" class="size-4" />
            <img v-else-if="props.image" :src="props.image" :alt="props.ariaLabel" data-slot="avatar-image" class="size-full rounded-[inherit]" @error="emit('error', $event)" />
        </slot>
    </div>
</template>
