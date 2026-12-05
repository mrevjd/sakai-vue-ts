<script setup lang="ts">
    import { provide, ref, toRef, useId, useSlots, watch } from 'vue';
    import { type TabValue, TabsKey } from './context';

    // A port of PrimeVue's Tabs root: it holds the active value, uncontrolled unless the parent binds v-model:value.
    const props = withDefaults(defineProps<{ value?: TabValue; lazy?: boolean; scrollable?: boolean; showNavigators?: boolean; tabindex?: number; selectOnFocus?: boolean }>(), {
        value: undefined,
        lazy: false,
        scrollable: false,
        showNavigators: true,
        tabindex: 0,
        selectOnFocus: false
    });
    const emit = defineEmits<{ 'update:value': [value: TabValue | undefined] }>();
    defineSlots<{ default?: () => unknown; previcon?: () => unknown; nexticon?: () => unknown }>();

    const value = ref<TabValue | undefined>(props.value);
    watch(
        () => props.value,
        (next) => (value.value = next)
    );

    function updateValue(next: TabValue | undefined): void {
        if (value.value === next) return;
        value.value = next;
        emit('update:value', next);
    }

    provide(TabsKey, {
        id: useId(),
        value,
        updateValue,
        lazy: toRef(props, 'lazy'),
        scrollable: toRef(props, 'scrollable'),
        showNavigators: toRef(props, 'showNavigators'),
        tabindex: toRef(props, 'tabindex'),
        selectOnFocus: toRef(props, 'selectOnFocus'),
        slots: useSlots()
    });
</script>

<template>
    <div class="flex flex-col gap-2" data-slot="tabs" :data-scrollable="props.scrollable || undefined">
        <slot />
    </div>
</template>
