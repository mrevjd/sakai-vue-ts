<script setup lang="ts">
    import { injectSelectRootContext } from 'reka-ui';
    import { SelectContent as UiSelectContent } from '@/components/ui/select';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';

    // PrimeVue's Select overlay, over the vendored SelectContent: it opens below the field with left edges aligned,
    // it locks neither page scroll nor pointer events outside it (Reka's defaults do both), and it hides when a
    // scrolling ancestor of the field scrolls or, on a device without touch, when the window resizes.
    defineOptions({ inheritAttrs: false });

    const root = injectSelectRootContext();
    useHideOnScrollOrResize(
        () => root.triggerElement.value,
        () => root.open.value,
        () => root.onOpenChange(false)
    );
</script>

<template>
    <UiSelectContent position="popper" align="start" :body-lock="false" :disable-outside-pointer-events="false" v-bind="$attrs">
        <slot />
    </UiSelectContent>
</template>
