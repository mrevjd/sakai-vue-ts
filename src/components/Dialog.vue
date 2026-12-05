<script setup lang="ts">
    import { computed, onBeforeUnmount, onMounted, ref, useAttrs, useId, watch, type Component, type HTMLAttributes, type StyleValue } from 'vue';
    import { DialogContent, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
    import { Button } from '@/components/ui/button';
    import type { ShadcnButtonProps } from '@/components/buttonProps';
    import { DialogOverlay } from '@/components/ui/dialog';
    import { IconTimes, IconWindowMaximize, IconWindowMinimize } from '@/components/icons';
    import { useDialogDrag } from '@/composables/useDialogDrag';
    import { cn } from '@/lib/utils';
    import { blockBodyScroll, tabbableEdges, unblockBodyScroll } from '@/utils/overlay';

    // PrimeVue 4.5.5's Dialog (dialog/Dialog.vue, BaseDialog.vue) on Reka's Dialog primitives, which keep focus
    // inside a modal dialog, hide the page from assistive technology and give focus back on close. On top of them:
    // the mask closes the dialog only with dismissableMask, after a press that starts on the mask; an outside press
    // never closes a non-modal one; the header drags the dialog; opening focuses an [autofocus] element in the footer,
    // header or content, else the maximize or close button; and the header, close and maximize controls, emits and
    // slots are PrimeVue's. Attributes, class and style land on the dialog element, as PrimeVue binds them on its root.
    defineOptions({ inheritAttrs: false });

    type Position = 'center' | 'top' | 'bottom' | 'left' | 'right' | 'topleft' | 'topright' | 'bottomleft' | 'bottomright';

    const props = withDefaults(
        defineProps<{
            header?: string;
            footer?: string;
            visible?: boolean;
            modal?: boolean;
            contentStyle?: StyleValue;
            contentClass?: HTMLAttributes['class'];
            contentProps?: Record<string, unknown>;
            maximizable?: boolean;
            dismissableMask?: boolean;
            closable?: boolean;
            closeOnEscape?: boolean;
            showHeader?: boolean;
            blockScroll?: boolean;
            position?: Position;
            breakpoints?: Record<string, string>;
            draggable?: boolean;
            keepInViewport?: boolean;
            minX?: number;
            minY?: number;
            appendTo?: string | HTMLElement;
            closeIcon?: Component;
            maximizeIcon?: Component;
            minimizeIcon?: Component;
            closeButtonProps?: ShadcnButtonProps;
            maximizeButtonProps?: ShadcnButtonProps;
        }>(),
        {
            header: undefined,
            footer: undefined,
            visible: false,
            modal: false,
            contentStyle: undefined,
            contentClass: undefined,
            contentProps: undefined,
            maximizable: false,
            dismissableMask: false,
            closable: true,
            closeOnEscape: true,
            showHeader: true,
            blockScroll: false,
            position: 'center',
            breakpoints: undefined,
            draggable: true,
            keepInViewport: true,
            minX: 0,
            minY: 0,
            appendTo: 'body',
            closeIcon: undefined,
            maximizeIcon: undefined,
            minimizeIcon: undefined,
            // PrimeVue's default is a secondary, text, rounded Button.
            closeButtonProps: () => ({ variant: 'ghost', size: 'icon-sm' }),
            maximizeButtonProps: () => ({ variant: 'ghost', size: 'icon-sm' })
        }
    );

    const emit = defineEmits<{
        'update:visible': [value: boolean];
        show: [];
        hide: [];
        'after-hide': [];
        maximize: [event: Event];
        unmaximize: [event: Event];
        dragstart: [event: MouseEvent];
        dragend: [event: MouseEvent | undefined];
    }>();

    const slots = defineSlots<{
        default?: () => unknown;
        header?: (props: { class: string }) => unknown;
        footer?: () => unknown;
        container?: (props: { closeCallback: () => void; maximizeCallback: (event: Event) => void; initDragCallback: (event: MouseEvent) => void }) => unknown;
        closebutton?: (props: { closeCallback: () => void }) => unknown;
        maximizebutton?: (props: { maximized: boolean; maximizeCallback: (event: Event) => void }) => unknown;
        closeicon?: () => unknown;
        maximizeicon?: (props: { maximized: boolean }) => unknown;
    }>();

    const attrs = useAttrs();
    const dialogId = useId();
    const maximized = ref(false);
    const titleClass = 'text-base leading-none font-medium';

    const drag = useDialogDrag({
        draggable: () => props.draggable,
        keepInViewport: () => props.keepInViewport,
        minX: () => props.minX,
        minY: () => props.minY,
        onDragStart: (event) => emit('dragstart', event),
        onDragEnd: (event) => emit('dragend', event)
    });

    const placements: Record<Position, string> = {
        center: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
        top: 'top-3 left-1/2 -translate-x-1/2',
        bottom: 'bottom-3 left-1/2 -translate-x-1/2',
        left: 'left-3 top-1/2 -translate-y-1/2',
        right: 'right-3 top-1/2 -translate-y-1/2',
        topleft: 'top-3 left-3',
        topright: 'top-3 right-3',
        bottomleft: 'bottom-3 left-3',
        bottomright: 'bottom-3 right-3'
    };

    // Bound before data-slot="dialog-content" in the template, which the drag code finds the dialog by, so an attribute
    // passed in cannot rename it.
    const contentAttrs = computed(() => {
        const { class: _class, ...rest } = attrs;
        return {
            // Reka points these at a title and description that may not exist; PrimeVue describes nothing and labels by its header.
            'aria-describedby': undefined,
            ...(props.header ? {} : { 'aria-labelledby': undefined }),
            ...rest
        };
    });

    const rootClass = computed(() =>
        cn(
            'bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 ring-foreground/10 fixed z-50 flex max-w-[calc(100%-2rem)] w-full flex-col gap-4 rounded-xl p-4 text-sm ring-1 duration-100 outline-none sm:max-w-sm',
            placements[props.position] ?? placements.center,
            // PrimeVue's .p-dialog max-height, so in a short window the content scrolls and the footer stays on screen.
            // Before the passed class, which can replace it; a maximized dialog fills the screen instead.
            !maximized.value && 'max-h-[90%]',
            attrs.class as HTMLAttributes['class'],
            // Important, as PrimeVue's maximized rules are, so they win over a position a drag left inline.
            maximized.value && 'top-0! left-0! right-auto! bottom-auto! translate-none! w-screen! h-screen! max-w-none! max-h-none! rounded-none!'
        )
    );

    const portalTo = computed(() => (props.appendTo === 'self' ? undefined : props.appendTo));
    const scrollBlocked = ref(false);

    function close(): void {
        emit('update:visible', false);
    }

    function maximize(event: Event): void {
        maximized.value = !maximized.value;
        if (maximized.value) emit('maximize', event);
        else emit('unmaximize', event);
        // Reka locks the page under a modal dialog; PrimeVue also blocks it under a maximized non-modal one.
        if (!props.modal) updateScrollBlock();
    }

    function updateScrollBlock(): void {
        const shouldBlock = props.visible && !props.modal && (props.blockScroll || (props.maximizable && maximized.value));
        if (shouldBlock === scrollBlocked.value) return;
        scrollBlocked.value = shouldBlock;
        if (shouldBlock) blockBodyScroll();
        else unblockBodyScroll();
    }

    watch(
        () => props.visible,
        (visible, wasVisible) => {
            if (visible) {
                emit('show');
                drag.bind();
            } else if (wasVisible) {
                emit('hide');
                drag.end();
                removeMaskRelease();
            }
            updateScrollBlock();
        },
        { immediate: true, flush: 'post' }
    );

    function onOpenChange(open: boolean): void {
        if (!open) close();
    }

    // dialog/Dialog.vue focus(): an [autofocus] element in the footer, then the header, then the content (each only
    // when that slot is used), else the maximize button, else the close button.
    function onOpenAutoFocus(event: Event): void {
        const container = event.target as HTMLElement;
        const part = (slot: string) => container.querySelector<HTMLElement>(`:scope > [data-slot=${slot}]`);
        const autofocused = (element: HTMLElement | null) => element?.querySelector<HTMLElement>('[autofocus]') ?? null;
        let target = (slots.footer && autofocused(part('dialog-footer'))) || (slots.header && autofocused(part('dialog-header'))) || (slots.default && autofocused(part('dialog-body'))) || null;
        if (!target) target = part('dialog-header')?.querySelector<HTMLElement>(props.maximizable ? '[data-slot=dialog-maximize]' : '[data-slot=dialog-close]') ?? null;
        // With neither, PrimeVue focuses nothing and leaves focus behind the dialog; Reka's first tabbable is kept instead.
        if (!target) return;
        event.preventDefault();
        target.focus({ focusVisible: true } as FocusOptions);
    }

    // closeAutoFocus fires once the content has unmounted, after its exit animation: PrimeVue's after-leave. It also fires
    // when the whole component unmounts while open, where PrimeVue emits neither hide nor after-hide.
    let unmounting = false;

    function onCloseAutoFocus(): void {
        drag.unbind();
        if (!unmounting) emit('after-hide');
    }

    // PrimeVue's focus trap is off for a non-modal dialog, but Reka gives every dialog's FocusScope `loop`
    // (DialogContentImpl.js), which wraps Tab at the first and last tabbable element. At those edges the Tab keydown is
    // stopped on its way down, before FocusScope's own handler on the same element can see it, so the browser moves
    // focus out as it would from any element. Only that one keydown at the edge is held back from the focused element.
    function onKeydownCapture(event: KeyboardEvent): void {
        if (props.modal || event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
        const container = event.currentTarget as HTMLElement;
        const [first, last] = tabbableEdges(container);
        const edge = event.shiftKey ? first : last;
        const active = document.activeElement;
        if (active === container || (edge && active === edge)) event.stopPropagation();
    }

    function onEscapeKeyDown(event: KeyboardEvent): void {
        if (!props.closeOnEscape || event.isComposing) event.preventDefault();
    }

    // PrimeVue closes only through the mask's own mouse up handler, never on a press outside the dialog.
    function preventDismiss(event: Event): void {
        event.preventDefault();
    }

    // Reka's overlay cancels its own pointerdown, which suppresses the compatibility mousedown and mouseup PrimeVue
    // listens for, so the same press and release is followed with pointer events. The release closes wherever it lands:
    // PrimeVue's mask is the dialog's parent, so a release over the dialog still reaches its mask handler.
    // A cancelled press (the browser took the pointer for a scroll or gesture) and a close before the release both forget
    // the press, so a later release inside the dialog cannot close it.
    let maskPressed = false;

    function onMaskRelease(): void {
        const pressed = maskPressed;
        removeMaskRelease();
        if (pressed && props.dismissableMask && props.modal) close();
    }

    function onMaskPointerDown(event: PointerEvent): void {
        if (event.target !== event.currentTarget) return;
        removeMaskRelease();
        maskPressed = true;
        document.addEventListener('pointerup', onMaskRelease);
        document.addEventListener('pointercancel', removeMaskRelease);
    }

    function removeMaskRelease(): void {
        maskPressed = false;
        document.removeEventListener('pointerup', onMaskRelease);
        document.removeEventListener('pointercancel', removeMaskRelease);
    }

    let breakpointStyle: HTMLStyleElement | null = null;

    onMounted(() => {
        if (!props.breakpoints) return;
        breakpointStyle = document.createElement('style');
        breakpointStyle.setAttribute('data-dialog-breakpoints', '');
        breakpointStyle.textContent = Object.entries(props.breakpoints)
            .map(([breakpoint, width]) => `@media screen and (max-width: ${breakpoint}) { [data-dialog-id="${dialogId}"] { width: ${width} !important; } }`)
            .join('\n');
        document.head.appendChild(breakpointStyle);
    });

    onBeforeUnmount(() => {
        unmounting = true;
        removeMaskRelease();
        breakpointStyle?.remove();
        breakpointStyle = null;
        if (scrollBlocked.value) unblockBodyScroll();
        scrollBlocked.value = false;
    });
</script>

<template>
    <DialogRoot :open="visible" :modal="modal" @update:open="onOpenChange">
        <DialogPortal :to="portalTo" :disabled="appendTo === 'self'">
            <DialogOverlay v-if="modal" @pointerdown="onMaskPointerDown" />
            <DialogContent
                :data-dialog-id="dialogId"
                :data-position="position"
                :data-maximized="maximized || undefined"
                :aria-modal="modal || undefined"
                v-bind="contentAttrs"
                data-slot="dialog-content"
                :class="rootClass"
                @open-auto-focus="onOpenAutoFocus"
                @close-auto-focus="onCloseAutoFocus"
                @keydown.capture="onKeydownCapture"
                @escape-key-down="onEscapeKeyDown"
                @pointer-down-outside="preventDismiss"
                @focus-outside="preventDismiss"
            >
                <slot v-if="$slots.container" name="container" :close-callback="close" :maximize-callback="maximize" :init-drag-callback="drag.initDrag" />
                <template v-else>
                    <div v-if="showHeader" data-slot="dialog-header" class="flex shrink-0 items-center justify-between gap-2" @mousedown="drag.initDrag">
                        <slot name="header" :class="titleClass">
                            <DialogTitle v-if="header" data-slot="dialog-title" :class="titleClass">{{ header }}</DialogTitle>
                        </slot>
                        <div data-slot="dialog-header-actions" class="ml-auto flex items-center gap-2">
                            <slot v-if="maximizable" name="maximizebutton" :maximized="maximized" :maximize-callback="maximize">
                                <Button data-slot="dialog-maximize" :aria-label="maximized ? 'Restore' : 'Maximize'" v-bind="maximizeButtonProps" @click="maximize">
                                    <slot name="maximizeicon" :maximized="maximized">
                                        <component :is="maximized ? (minimizeIcon ?? IconWindowMinimize) : (maximizeIcon ?? IconWindowMaximize)" />
                                    </slot>
                                </Button>
                            </slot>
                            <slot v-if="closable" name="closebutton" :close-callback="close">
                                <Button data-slot="dialog-close" aria-label="Close" v-bind="closeButtonProps" @click="close">
                                    <slot name="closeicon"><component :is="closeIcon ?? IconTimes" /></slot>
                                </Button>
                            </slot>
                        </div>
                    </div>
                    <div data-slot="dialog-body" :class="cn('min-h-0 overflow-y-auto', maximized && 'grow', props.contentClass)" :style="contentStyle" v-bind="contentProps"><slot /></div>
                    <div v-if="footer || $slots.footer" data-slot="dialog-footer" class="flex shrink-0 justify-end gap-2">
                        <slot name="footer">{{ footer }}</slot>
                    </div>
                </template>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>
