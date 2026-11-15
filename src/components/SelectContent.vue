<script setup lang="ts">
    import type { SelectContentEmits, SelectContentProps } from 'reka-ui';
    import type { HTMLAttributes } from 'vue';
    import { reactiveOmit } from '@vueuse/core';
    import { injectSelectRootContext, useForwardPropsEmits } from 'reka-ui';
    import { SelectContent as UiSelectContent } from '@/components/ui/select';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';

    // PrimeVue's Select overlay, over the vendored SelectContent: it opens below the field with left edges aligned,
    // it locks neither page scroll nor pointer events outside it (Reka's defaults do both), and it hides when a
    // scrolling ancestor of the field scrolls or, on a device without touch, when the window resizes. Every Reka
    // prop is still typed and forwarded, so a call site can override these defaults.
    defineOptions({ inheritAttrs: false });

    const props = withDefaults(defineProps<SelectContentProps & { class?: HTMLAttributes['class'] }>(), {
        position: 'popper',
        align: 'start',
        bodyLock: false,
        disableOutsidePointerEvents: false,
        class: undefined
    });
    const emits = defineEmits<SelectContentEmits>();
    const forwarded = useForwardPropsEmits(reactiveOmit(props, 'class'), emits);

    const root = injectSelectRootContext();
    useHideOnScrollOrResize(
        () => root.triggerElement.value,
        () => root.open.value,
        () => root.onOpenChange(false)
    );
</script>

<template>
    <UiSelectContent v-bind="{ ...$attrs, ...forwarded }" :class="props.class">
        <slot />
    </UiSelectContent>
</template>
