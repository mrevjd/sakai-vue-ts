<script setup lang="ts">
    import { provide, ref } from 'vue';
    import { SplitterPanelKey } from './context';

    // A port of PrimeVue's SplitterPanel. Its size and minSize are read off its vnode by the parent Splitter, which
    // also writes its flex-basis; flex-grow then shares out any space the sizes leave, as PrimeVue's styles do.
    defineProps<{ size?: number; minSize?: number }>();

    // A panel holding a Splitter lays it out as a flex item so the inner Splitter fills it.
    const nested = ref(false);
    provide(SplitterPanelKey, { setNested: (value: boolean) => (nested.value = value) });
</script>

<template>
    <div :class="['grow overflow-hidden', nested && 'flex']" data-slot="splitter-panel" :data-nested="nested || undefined">
        <slot />
    </div>
</template>
