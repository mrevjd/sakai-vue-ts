<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, type Component } from 'vue';
    import { IconCheck, IconExclamationTriangle, IconInfoCircle, IconTimes, IconTimesCircle } from '@/components/icons';
    import type { ToastMessageOptions, ToastSeverity } from '@/composables/useToast';
    import { cn } from '@/lib/utils';
    import type { ToastCloseParams, ToastMessageEvent } from './types';

    const props = defineProps<{
        message: ToastMessageOptions;
        onMouseEnter?: (event: ToastMessageEvent) => void;
        onMouseLeave?: (event: ToastMessageEvent) => void;
        onClick?: (event: ToastMessageEvent) => void;
    }>();
    const emit = defineEmits<{ close: [params: ToastCloseParams] }>();
    defineSlots<{
        message?: (props: { message: ToastMessageOptions }) => unknown;
        container?: (props: { message: ToastMessageOptions; closeCallback: () => void }) => unknown;
    }>();

    // primevue/toast iconComponent: success is the plain check, and secondary and contrast have no icon.
    const icons: Partial<Record<ToastSeverity, Component>> = { info: IconInfoCircle, success: IconCheck, warn: IconExclamationTriangle, error: IconTimesCircle };

    // The look is a stand-in until Plan 4c ports the Aura toast tokens.
    const severityClasses: Record<ToastSeverity, string> = {
        info: 'border-sky-500/30 bg-sky-50/95 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
        success: 'border-green-600/30 bg-green-50/95 text-green-700 dark:bg-green-950/80 dark:text-green-400',
        warn: 'border-amber-500/30 bg-amber-50/95 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300',
        error: 'border-red-500/30 bg-red-50/95 text-red-700 dark:bg-red-950/80 dark:text-red-400',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        contrast: 'border-foreground bg-foreground text-background'
    };

    // PrimeVue treats a missing severity as info in its classes, but picks no icon for it.
    const severityClass = computed(() => severityClasses[props.message.severity ?? 'info']);
    const icon = computed(() => (props.message.severity ? icons[props.message.severity] : undefined));

    // Plain variables, as in PrimeVue's ToastMessage: timer state is not rendered.
    let closeTimeout: ReturnType<typeof setTimeout> | null = null;
    let createdAt: number | null = null;
    let lifeRemaining = 0;

    onMounted(() => {
        if (props.message.life) {
            lifeRemaining = props.message.life;
            startTimeout();
        }
    });

    onBeforeUnmount(clearCloseTimeout);

    function startTimeout(): void {
        createdAt = Date.now();
        closeTimeout = setTimeout(() => emit('close', { message: props.message, type: 'life-end' }), lifeRemaining);
    }

    function clearCloseTimeout(): void {
        if (closeTimeout) {
            clearTimeout(closeTimeout);
            closeTimeout = null;
        }
    }

    function onCloseClick(): void {
        clearCloseTimeout();
        emit('close', { message: props.message, type: 'close' });
    }

    function onMessageClick(event: MouseEvent): void {
        props.onClick?.({ originalEvent: event, message: props.message });
    }

    // PrimeVue pauses the life timer on hover only when an onMouseEnter handler is bound (and resumes it only with
    // onMouseLeave), and a handler can keep the timer running by preventing the event's default.
    function handleMouseEnter(event: MouseEvent): void {
        if (!props.onMouseEnter) return;
        props.onMouseEnter({ originalEvent: event, message: props.message });
        if (event.defaultPrevented) return;
        if (props.message.life) {
            lifeRemaining = (createdAt ?? 0) + lifeRemaining - Date.now();
            createdAt = null;
            clearCloseTimeout();
        }
    }

    function handleMouseLeave(event: MouseEvent): void {
        if (!props.onMouseLeave) return;
        props.onMouseLeave({ originalEvent: event, message: props.message });
        if (event.defaultPrevented) return;
        if (props.message.life) startTimeout();
    }
</script>

<template>
    <div
        data-slot="toast-message"
        :data-severity="props.message.severity"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        :class="cn('mb-4 rounded-md border shadow-md backdrop-blur-sm', severityClass, props.message.styleClass as string)"
        @click="onMessageClick"
        @mouseenter="handleMouseEnter"
        @mouseleave="handleMouseLeave"
    >
        <slot v-if="$slots.container" name="container" :message="props.message" :close-callback="onCloseClick" />
        <div v-else data-slot="toast-content" :class="cn('flex items-start gap-2 p-3', props.message.contentStyleClass as string)">
            <template v-if="!$slots.message">
                <component :is="icon" v-if="icon" class="size-4.5 shrink-0" />
                <span v-else class="size-4.5 shrink-0" aria-hidden="true" />
                <div data-slot="toast-text" class="flex flex-1 flex-col gap-2">
                    <span data-slot="toast-summary" class="font-medium">{{ props.message.summary }}</span>
                    <div v-if="props.message.detail" data-slot="toast-detail" class="text-sm">{{ props.message.detail }}</div>
                </div>
            </template>
            <slot v-else name="message" :message="props.message" />
            <div v-if="props.message.closable !== false">
                <button
                    type="button"
                    aria-label="Close"
                    autofocus
                    data-slot="toast-close"
                    class="inline-flex size-7 cursor-pointer items-center justify-center rounded-full outline-none hover:bg-black/5 focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:hover:bg-white/10"
                    @click="onCloseClick"
                >
                    <IconTimes class="size-4" />
                </button>
            </div>
        </div>
    </div>
</template>
