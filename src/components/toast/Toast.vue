<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, ref, shallowRef, type CSSProperties } from 'vue';
    import { ToastEventBus, type ToastMessageOptions } from '@/composables/useToast';
    import { cn } from '@/lib/utils';
    import { MODAL_Z_INDEX, ZIndex } from '@/utils/overlay';
    import ToastMessage from './ToastMessage.vue';
    import type { ToastCloseParams, ToastMessageEvent, ToastPosition } from './types';

    defineOptions({ inheritAttrs: false });

    const props = withDefaults(
        defineProps<{
            group?: string;
            position?: ToastPosition;
            autoZIndex?: boolean;
            baseZIndex?: number;
            onMouseEnter?: (event: ToastMessageEvent) => void;
            onMouseLeave?: (event: ToastMessageEvent) => void;
            onClick?: (event: ToastMessageEvent) => void;
        }>(),
        { group: undefined, position: 'top-right', autoZIndex: true, baseZIndex: 0, onMouseEnter: undefined, onMouseLeave: undefined, onClick: undefined }
    );
    const emit = defineEmits<{ close: [event: { message: ToastMessageOptions }]; 'life-end': [event: { message: ToastMessageOptions }] }>();
    defineSlots<{
        message?: (props: { message: ToastMessageOptions }) => unknown;
        container?: (props: { message: ToastMessageOptions; closeCallback: () => void }) => unknown;
    }>();

    // Shallow, so emits and remove() see the caller's own message objects rather than reactive proxies of them.
    const messages = shallowRef<ToastMessageOptions[]>([]);
    const container = ref<HTMLElement | null>(null);

    // primevue/toast/style inlineStyles.root (the centring transforms come from its stylesheet).
    const positionStyle = computed<CSSProperties>(() => {
        const p = props.position;
        return {
            position: 'fixed',
            top: p === 'top-right' || p === 'top-left' || p === 'top-center' ? '20px' : p === 'center' ? '50%' : undefined,
            right: p === 'top-right' || p === 'bottom-right' ? '20px' : undefined,
            bottom: p === 'bottom-left' || p === 'bottom-right' || p === 'bottom-center' ? '20px' : undefined,
            left: p === 'top-left' || p === 'bottom-left' ? '20px' : p === 'center' || p === 'top-center' || p === 'bottom-center' ? '50%' : undefined
        };
    });

    function add(message: ToastMessageOptions): void {
        // PrimeVue writes the id onto the caller's object, which is how remove(message) finds it later.
        if (message.id == null) message.id = nextId();
        messages.value = [...messages.value, message];
    }

    function remove(params: ToastCloseParams): void {
        const index = messages.value.findIndex((m) => m.id === params.message.id);
        if (index === -1) return;
        messages.value = messages.value.filter((_, i) => i !== index);
        if (params.type === 'life-end') emit('life-end', { message: params.message });
        else emit('close', { message: params.message });
    }

    function onAdd(message: ToastMessageOptions): void {
        // PrimeVue compares with ==, so a missing group on either side matches a missing group on the other.
        if ((props.group ?? undefined) === (message.group ?? undefined)) add(message);
    }

    function onRemove(message: ToastMessageOptions): void {
        remove({ message, type: 'close' });
    }

    // PrimeVue clears a group without emitting close, unlike removeAllGroups.
    function onRemoveGroup(group: string): void {
        if (props.group === group) messages.value = [];
    }

    function onRemoveAllGroups(): void {
        for (const message of messages.value) emit('close', { message });
        messages.value = [];
    }

    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    function cancelClear(): void {
        if (clearTimer) {
            clearTimeout(clearTimer);
            clearTimer = null;
        }
    }

    // Each entering message lifts the container above whatever opened since, as PrimeVue's ZIndex.set on enter does.
    // PrimeVue pushes a new stack entry each time and later clears only the last, so a burst leaves entries behind
    // and every later overlay opens higher; here the previous entry goes first, so the toast holds one at a time. A
    // pending clear from the last leave is cancelled too, or it would strip the z-index from the message now showing.
    function onEnter(): void {
        if (!props.autoZIndex || !container.value) return;
        cancelClear();
        if (container.value.style.zIndex) ZIndex.clear(container.value);
        ZIndex.set('modal', container.value, props.baseZIndex || MODAL_Z_INDEX);
    }

    function onLeave(): void {
        if (container.value && props.autoZIndex && messages.value.length === 0) {
            const el = container.value;
            cancelClear();
            clearTimer = setTimeout(() => {
                clearTimer = null;
                ZIndex.clear(el);
            }, 200);
        }
    }

    onMounted(() => {
        ToastEventBus.on('add', onAdd);
        ToastEventBus.on('remove', onRemove);
        ToastEventBus.on('remove-group', onRemoveGroup);
        ToastEventBus.on('remove-all-groups', onRemoveAllGroups);
    });

    onBeforeUnmount(() => {
        cancelClear();
        if (container.value && props.autoZIndex) ZIndex.clear(container.value);
        ToastEventBus.off('add', onAdd);
        ToastEventBus.off('remove', onRemove);
        ToastEventBus.off('remove-group', onRemoveGroup);
        ToastEventBus.off('remove-all-groups', onRemoveAllGroups);
    });
</script>

<script lang="ts">
    // One counter for every Toast, as PrimeVue's module-level messageIdx, so ids stay unique across groups.
    let messageIdx = 0;

    function nextId(): number {
        return messageIdx++;
    }
</script>

<template>
    <Teleport to="body">
        <div
            ref="container"
            data-slot="toast"
            :data-position="props.position"
            :class="
                cn(
                    'w-100 break-words whitespace-pre-line',
                    (props.position === 'top-center' || props.position === 'bottom-center') && '-translate-x-1/2',
                    props.position === 'center' && 'min-w-[20vw] -translate-x-1/2 -translate-y-1/2',
                    $attrs.class as string
                )
            "
            :style="positionStyle"
            v-bind="{ ...$attrs, class: undefined }"
        >
            <TransitionGroup tag="div" @enter="onEnter" @leave="onLeave">
                <ToastMessage v-for="msg in messages" :key="msg.id" :message="msg" :on-mouse-enter="props.onMouseEnter" :on-mouse-leave="props.onMouseLeave" :on-click="props.onClick" @close="remove">
                    <template v-if="$slots.message" #message="slotProps"><slot name="message" v-bind="slotProps" /></template>
                    <template v-if="$slots.container" #container="slotProps"><slot name="container" v-bind="slotProps" /></template>
                </ToastMessage>
            </TransitionGroup>
        </div>
    </Teleport>
</template>
