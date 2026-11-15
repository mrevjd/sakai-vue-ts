<script setup lang="ts">
    import { injectPopoverRootContext } from 'reka-ui';

    // Fits the enclosing Reka popover to a field that opens it without being its PopoverTrigger.
    // - Gives the content a known id. Reka names the content itself when it mounts, and only a PopoverTrigger
    //   points aria-controls at it; the field needs the id up front. Reka keeps an id already set
    //   (`contentId ||= useId()`), so setting it before the content first mounts is enough.
    // - Drops the content's aria-labelledby. Reka points it at the trigger's id, which without a trigger is an
    //   empty string and renders as aria-labelledby=""; the content keeps its own aria-label, as PrimeVue's has.
    //   An attribute passed on the content cannot override it: Reka sets it on an inner component.
    const props = defineProps<{ id: string }>();
    const context = injectPopoverRootContext();
    context.contentId = props.id;
    // Reka types the id as a string, but Vue only leaves an aria attribute out when it is null or undefined.
    (context as { triggerId: string | undefined }).triggerId = undefined;
</script>

<template>
    <slot />
</template>
