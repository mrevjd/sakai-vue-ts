<script setup lang="ts">
    import { IconTimes } from '@/components/icons';

    // PrimeVue Select's showClear icon, placed inside a SelectTrigger beside its chevron. Like PrimeVue's it is
    // pointer-only (not focusable), and it stops the press reaching the trigger, which would open the list.
    // The inline pointer-events beats the trigger's [&_svg]:pointer-events-none, which would make it unclickable.
    const emit = defineEmits<{ clear: [] }>();
</script>

<template>
    <IconTimes class="ms-auto size-4 cursor-pointer text-muted-foreground" style="pointer-events: auto" aria-hidden="true" data-slot="select-clear" @pointerdown.stop.prevent @mousedown.stop.prevent @pointerup.stop @click.stop="emit('clear')" />
</template>
