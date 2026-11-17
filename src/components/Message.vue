<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue';
    import { Alert, AlertDescription, type AlertVariants } from '@/components/ui/alert';
    import { Button } from '@/components/ui/button';
    import { IconTimes } from '@/components/icons';
    import { cn } from '@/lib/utils';

    type Severity = 'success' | 'info' | 'warn' | 'error' | 'secondary' | 'contrast';

    const variants: Record<Severity, NonNullable<AlertVariants['variant']>> = { success: 'success', info: 'info', warn: 'warning', error: 'destructive', secondary: 'secondary', contrast: 'contrast' };

    const props = withDefaults(defineProps<{ severity?: Severity; closable?: boolean; life?: number | null; icon?: Component; class?: string }>(), {
        severity: 'info',
        closable: false,
        life: null,
        icon: undefined,
        class: undefined
    });
    const emit = defineEmits<{ close: [event: Event]; 'life-end': [] }>();

    const visible = ref(true);
    const variant = computed(() => variants[props.severity]);
    let lifeTimer: ReturnType<typeof setTimeout> | null = null;

    // primevue/message hides itself and emits life-end when life runs out.
    onMounted(() => {
        if (props.life) {
            lifeTimer = setTimeout(() => {
                lifeTimer = null;
                visible.value = false;
                emit('life-end');
            }, props.life);
        }
    });

    // PrimeVue leaves its timer running past unmount, emitting from a gone component; this clears it.
    onBeforeUnmount(() => {
        if (lifeTimer) clearTimeout(lifeTimer);
    });

    function close(event: Event): void {
        visible.value = false;
        emit('close', event);
    }
</script>

<template>
    <!-- The close button is absolutely positioned, so the alert reserves room for it or long text runs underneath. -->
    <!-- PrimeVue's Message has no per-severity default icon and draws its text wrapper only for default slot content. -->
    <Alert v-if="visible" :variant="variant" :class="cn('items-center', props.closable && 'pr-9', props.class)" :data-variant="variant" aria-live="assertive" aria-atomic="true">
        <component :is="props.icon" v-if="props.icon" />
        <AlertDescription v-if="$slots.default" class="flex-1"><slot /></AlertDescription>
        <Button v-if="props.closable" variant="ghost" size="icon-xs" class="absolute top-1.5 right-1.5" aria-label="Close" @click="close"><IconTimes class="size-3.5" /></Button>
    </Alert>
</template>
