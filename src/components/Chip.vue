<script setup lang="ts">
    import { ref, type Component } from 'vue';
    import { Button } from '@/components/ui/button';
    import { IconTimes } from '@/components/icons';
    import { cn } from '@/lib/utils';

    const props = withDefaults(defineProps<{ label?: string; icon?: Component; image?: string; removable?: boolean; class?: string }>(), { label: undefined, icon: undefined, image: undefined, removable: false, class: undefined });
    const emit = defineEmits<{ remove: [event: Event] }>();

    // primevue/chip keeps its own visible state: removing hides the chip whether or not the parent listens.
    const visible = ref(true);

    function close(event: Event): void {
        visible.value = false;
        emit('remove', event);
    }

    // PrimeVue's remove icon closes on Enter or Backspace. Its icon is an svg nobody can focus; this is a button, which
    // also clicks itself on Enter, so the default is cancelled to close once.
    function onKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === 'Backspace') {
            event.preventDefault();
            close(event);
        }
    }
</script>

<template>
    <div v-if="visible" :class="cn('inline-flex items-center gap-2 rounded-full bg-secondary py-1 pr-3 pl-3 text-sm text-secondary-foreground has-[img]:pl-1', props.class)" :aria-label="props.label" data-slot="chip">
        <!-- As in primevue/chip, the default slot replaces the image, icon and label together. -->
        <slot>
            <img v-if="props.image" :src="props.image" :alt="props.label ?? ''" class="size-6 rounded-full object-cover" />
            <component :is="props.icon" v-else-if="props.icon" class="size-4" />
            <div v-if="props.label != null" data-slot="chip-label">{{ props.label }}</div>
        </slot>
        <Button v-if="props.removable" variant="ghost" size="icon-xs" class="-mr-2 size-5 rounded-full" :aria-label="`Remove ${props.label ?? 'chip'}`" data-slot="chip-remove" @click="close" @keydown="onKeydown"><IconTimes class="size-3" /></Button>
    </div>
</template>
