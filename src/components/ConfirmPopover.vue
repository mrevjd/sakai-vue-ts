<script setup lang="ts">
    import { computed, nextTick, onScopeDispose, ref, shallowRef, useId, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
    import { autofocusesAccept, confirmButton } from '@/components/confirmButton';
    import { acceptConfirm, closeConfirm, confirmState, hideConfirm, rejectConfirm, type ConfirmOptions } from '@/composables/useConfirm';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';

    // PrimeVue 4.5.5's ConfirmPopup (confirmpopup/ConfirmPopup.vue) for confirmations that name a target. Reka's Popover
    // places it and wraps Tab inside it; Reka's own dismissing is turned off, because PrimeVue's differs: a click
    // outside the popup and its target hides it and runs only onHide, Escape inside it closes it running nothing, a
    // click on the target leaves it open, and only the two buttons accept or reject.
    const props = withDefaults(defineProps<{ group?: string }>(), { group: undefined });

    defineSlots<{
        container?: (props: { message: ConfirmOptions; acceptCallback: () => void; rejectCallback: () => void }) => unknown;
        message?: (props: { message: ConfirmOptions }) => unknown;
        icon?: () => unknown;
        accepticon?: () => unknown;
        rejecticon?: () => unknown;
    }>();

    const isMine = (options: ConfirmOptions | null): options is ConfirmOptions & { target: HTMLElement } => Boolean(options?.target) && options?.group === props.group;

    // Settling nulls the shared options before the popover has animated out, so the last request this popover took is
    // kept here for the anchor and the content until the exit animation is over (see onCloseAutoFocus).
    const shown = shallowRef<ConfirmOptions | null>(isMine(confirmState.options) ? confirmState.options : null);
    watch(
        () => confirmState.options,
        (options) => {
            if (!isMine(options)) return;
            shown.value = options;
            options.onShow?.();
        }
    );

    const open = computed(() => confirmState.visible && isMine(confirmState.options));
    const accept = computed(() => confirmButton(shown.value, 'accept', 'sm'));
    const reject = computed(() => confirmButton(shown.value, 'reject', 'sm'));

    // PrimeVue gives focus back to the target whenever the popup leaves, even after a click that put focus elsewhere,
    // pulling it away from what the user clicked; that one case leaves focus where the click put it.
    let restoreFocus = true;

    function focusTarget(): void {
        const target = shown.value?.target;
        if (target && document.activeElement !== target) target.focus();
    }

    // PrimeVue's ConfirmPopup only sets visible false on these, calling neither accept nor reject.
    useHideOnScrollOrResize(() => shown.value?.target, open, closeConfirm);

    // The element Reka's FocusScope reports on opening: the positioned wrapper holding the popup.
    let contentElement: HTMLElement | null = null;

    function onDocumentClick(event: MouseEvent): void {
        const element = event.target as Node | null;
        // The shared state, not `shown`: a click that opens another confirmation in the same task has already changed it,
        // while `shown` waits for the watcher.
        const target = confirmState.options?.target;
        if (!open.value || !element || contentElement?.contains(element) || target === element || target?.contains(element)) return;
        restoreFocus = false;
        hideConfirm();
    }

    watch(
        open,
        (isOpen) => {
            document.removeEventListener('click', onDocumentClick);
            if (!isOpen) return;
            restoreFocus = true;
            document.addEventListener('click', onDocumentClick);
        },
        { immediate: true }
    );

    onScopeDispose(() => document.removeEventListener('click', onDocumentClick));

    // Reka would dismiss on a pointer down or focus outside and on Escape anywhere; PrimeVue does neither.
    function preventDismiss(event: Event): void {
        event.preventDefault();
    }

    const popup = () => (contentElement?.matches('[data-slot=confirm-popover]') ? contentElement : (contentElement?.querySelector<HTMLElement>('[data-slot=confirm-popover]') ?? null));

    // @primeuix/utils absolutePosition(container, target, false): left edges aligned, right edges aligned only when the
    // popup would pass the viewport's right edge. Reka's own collision handling keeps it on screen from there.
    const align = ref<'start' | 'end'>('start');

    function alignToTarget(): void {
        const element = popup();
        const target = shown.value?.target;
        if (!element || !target) return;
        align.value = target.getBoundingClientRect().left + element.offsetWidth > (window.innerWidth || document.documentElement.clientWidth) ? 'end' : 'start';
    }

    // PrimeVue's root: role alertdialog and aria-modal. Reka's PopoverContentImpl writes role dialog and an
    // aria-labelledby naming the trigger (there is none here) after every attribute handed down, so these are set on the
    // element itself; Vue rewrites them only if Reka's values change, which they do not. The description is the message,
    // which PrimeVue leaves unlinked.
    const messageId = useId();

    function applyAria(): void {
        const element = popup();
        if (!element) return;
        element.setAttribute('role', 'alertdialog');
        element.setAttribute('aria-modal', 'true');
        element.removeAttribute('aria-labelledby');
        if (document.getElementById(messageId)) element.setAttribute('aria-describedby', messageId);
        else element.removeAttribute('aria-describedby');
    }

    watch(
        () => shown.value,
        async () => {
            if (!contentElement) return;
            await nextTick();
            alignToTarget();
            applyAria();
        },
        { flush: 'post' }
    );

    // confirmpopup focus(): the [autofocus] button, without scrolling the page to it.
    function onOpenAutoFocus(event: Event): void {
        event.preventDefault();
        contentElement = event.target as HTMLElement;
        alignToTarget();
        applyAria();
        contentElement.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
    }

    // closeAutoFocus fires when the content unmounts, which Reka's Presence delays until the exit animation ends.
    // Dropping the options then releases the target element instead of holding it until the next request; the
    // open check keeps a request that arrived during the animation.
    function onCloseAutoFocus(event: Event): void {
        event.preventDefault();
        if (restoreFocus) focusTarget();
        if (open.value) return;
        shown.value = null;
        contentElement = null;
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.code !== 'Escape') return;
        closeConfirm();
        focusTarget();
    }

    function onButtonKeydown(event: KeyboardEvent, settle: () => void): void {
        if (event.code !== 'Space' && event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
        settle();
        focusTarget();
        event.preventDefault();
    }
</script>

<template>
    <Popover :open="open">
        <PopoverAnchor :reference="shown?.target" />
        <PopoverContent
            :align="align"
            side="bottom"
            class="flex w-72 flex-col gap-4"
            data-slot="confirm-popover"
            @open-auto-focus="onOpenAutoFocus"
            @close-auto-focus="onCloseAutoFocus"
            @interact-outside="preventDismiss"
            @escape-key-down="preventDismiss"
            @keydown="onKeydown"
        >
            <slot v-if="$slots.container && shown" name="container" :message="shown" :accept-callback="acceptConfirm" :reject-callback="rejectConfirm" />
            <template v-else>
                <slot v-if="$slots.message && shown" name="message" :message="shown" />
                <div v-else class="flex items-center gap-3">
                    <slot name="icon">
                        <component :is="shown.icon" v-if="shown?.icon" class="size-6 shrink-0" />
                    </slot>
                    <span :id="messageId">{{ shown?.message }}</span>
                </div>
                <div class="flex justify-end gap-2">
                    <Button
                        v-bind="reject.attrs"
                        :variant="reject.variant"
                        :size="reject.size"
                        :class="reject.class"
                        :autofocus="shown?.defaultFocus === 'reject' || undefined"
                        data-testid="confirm-reject"
                        @click="rejectConfirm"
                        @keydown="onButtonKeydown($event, rejectConfirm)"
                    >
                        <slot name="rejecticon"><component :is="reject.icon" v-if="reject.icon" /></slot>{{ reject.label }}
                    </Button>
                    <Button
                        v-bind="accept.attrs"
                        :variant="accept.variant"
                        :size="accept.size"
                        :class="accept.class"
                        :autofocus="autofocusesAccept(shown) || undefined"
                        data-testid="confirm-accept"
                        @click="acceptConfirm"
                        @keydown="onButtonKeydown($event, acceptConfirm)"
                    >
                        <slot name="accepticon"><component :is="accept.icon" v-if="accept.icon" /></slot>{{ accept.label }}
                    </Button>
                </div>
            </template>
        </PopoverContent>
    </Popover>
</template>
