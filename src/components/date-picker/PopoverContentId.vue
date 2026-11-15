<script setup lang="ts">
    import { injectPopoverRootContext } from 'reka-ui';

    // Gives the enclosing Reka popover's content a known id. Reka names the content itself when it mounts, and
    // only a PopoverTrigger points aria-controls at it; a field that opens the popover without being its trigger
    // needs the id up front. Reka keeps an id already set (`contentId ||= useId()`), so setting it before the
    // content first mounts is enough.
    const props = defineProps<{ id: string }>();
    injectPopoverRootContext().contentId = props.id;
</script>

<template>
    <slot />
</template>
