<script setup lang="ts">
    import type { HTMLAttributes } from 'vue';
    import { onBeforeUnmount, onMounted, onUpdated, ref } from 'vue';
    import { Textarea as UiTextarea } from '@/components/ui/textarea';
    import { cn } from '@/lib/utils';

    // PrimeVue's Textarea: `rows` sets the height, and only `autoResize` makes it follow its content. The vendored
    // textarea's `field-sizing: content` ignores `rows` and always grows, so this switches it back to fixed sizing
    // and drops its 4rem minimum, which PrimeVue does not have, then resizes from script the way PrimeVue does.
    const props = withDefaults(defineProps<{ autoResize?: boolean; class?: HTMLAttributes['class'] }>(), { autoResize: false, class: undefined });
    const model = defineModel<string | number>();

    const textarea = ref<{ $el: HTMLTextAreaElement } | null>(null);
    let observer: ResizeObserver | null = null;

    // PrimeVue's resize(), kept as written: it grows straight to scrollHeight, and only resets to `auto` (so the
    // browser reports the content's height rather than the box's) when the content has become shorter.
    function resize(): void {
        const el = textarea.value?.$el;
        if (!el || !el.offsetParent) return;
        const currentHeightValue = parseInt(el.style.height, 10) || 0;
        const initialScrollHeight = el.scrollHeight;
        const needsExpanding = !currentHeightValue || initialScrollHeight > currentHeightValue;
        const needsShrinking = currentHeightValue && initialScrollHeight < currentHeightValue;
        if (needsShrinking) {
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
        } else if (needsExpanding) {
            el.style.height = `${initialScrollHeight}px`;
        }
    }

    function onInput(): void {
        if (props.autoResize) resize();
    }

    onMounted(() => {
        const el = textarea.value?.$el;
        if (!props.autoResize || !el) return;
        // PrimeVue sizes through a ResizeObserver rather than on mount, so the first size waits for layout, and a
        // width change that rewraps the text resizes too. The frame delay is PrimeVue's Firefox workaround.
        observer = new ResizeObserver(() => requestAnimationFrame(resize));
        observer.observe(el);
    });

    // A model change from outside re-renders this wrapper, as it re-renders PrimeVue's Textarea.
    onUpdated(() => {
        if (props.autoResize) resize();
    });

    onBeforeUnmount(() => {
        observer?.disconnect();
        observer = null;
    });
</script>

<template>
    <UiTextarea ref="textarea" v-model="model" :class="cn('field-sizing-fixed min-h-0', props.autoResize && 'resize-none overflow-hidden', props.class)" @input="onInput" />
</template>
