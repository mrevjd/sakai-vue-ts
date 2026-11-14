<script setup lang="ts">
    import { computed, shallowRef, useId, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import ConfirmPopover from '@/components/ConfirmPopover.vue';
    import Dialog from '@/components/Dialog.vue';
    import { autofocusesAccept, confirmButton } from '@/components/confirmButton';
    import { acceptConfirm, confirmState, hideConfirm, rejectConfirm, type ConfirmOptions } from '@/composables/useConfirm';

    // PrimeVue 4.5.5's ConfirmDialog (confirmdialog/ConfirmDialog.vue) for confirmations without a target: a modal
    // Dialog whose close button and Escape hide it running only onHide, whose accept button takes focus unless
    // defaultFocus is 'reject', and which drags by its header. A ConfirmPopover of the same group shows the rest.
    const props = withDefaults(defineProps<{ group?: string; breakpoints?: Record<string, string>; draggable?: boolean }>(), {
        group: undefined,
        breakpoints: undefined,
        draggable: true
    });

    defineSlots<{
        // The dialog passes all five; a targeted confirmation reaches the embedded popover, which passes PrimeVue
        // ConfirmPopup's three (message, acceptCallback, rejectCallback).
        container?: (props: { message: ConfirmOptions; acceptCallback: () => void; rejectCallback: () => void; closeCallback?: () => void; initDragCallback?: (event: MouseEvent) => void }) => unknown;
        message?: (props: { message: ConfirmOptions }) => unknown;
        icon?: () => unknown;
        accepticon?: () => unknown;
        rejecticon?: () => unknown;
    }>();

    const isMine = (options: ConfirmOptions | null): options is ConfirmOptions => Boolean(options) && !options?.target && options?.group === props.group;

    // Settling nulls the shared options at once; the dialog keeps showing them while it animates out.
    const shown = shallowRef<ConfirmOptions | null>(isMine(confirmState.options) ? confirmState.options : null);
    watch(
        () => confirmState.options,
        (options) => {
            if (!isMine(options)) return;
            shown.value = options;
            options.onShow?.();
        }
    );

    const visible = computed(() => confirmState.visible && isMine(confirmState.options));
    const accept = computed(() => confirmButton(shown.value, 'accept', 'default'));
    const reject = computed(() => confirmButton(shown.value, 'reject', 'default'));
    const messageId = useId();

    // The close button and Escape arrive here; the footer buttons settle the state themselves.
    function onUpdateVisible(next: boolean): void {
        if (!next && visible.value) hideConfirm();
    }

    function onAfterHide(): void {
        if (!visible.value) shown.value = null;
    }
</script>

<template>
    <!-- 'Confirm' stands in for a missing header so the dialog keeps an accessible name. -->
    <Dialog
        :visible="visible"
        role="alertdialog"
        data-confirm-dialog
        :aria-describedby="$slots.container || $slots.message ? undefined : messageId"
        :modal="shown?.modal ?? true"
        :header="shown?.header ?? 'Confirm'"
        :block-scroll="shown?.blockScroll ?? false"
        :append-to="shown?.appendTo ?? 'body'"
        :position="shown?.position ?? 'center'"
        :breakpoints="breakpoints"
        :close-on-escape="shown?.closeOnEscape ?? true"
        :draggable="draggable"
        @update:visible="onUpdateVisible"
        @after-hide="onAfterHide"
    >
        <template v-if="$slots.container" #container="slotProps">
            <slot v-if="shown" name="container" :message="shown" :close-callback="slotProps.closeCallback" :accept-callback="acceptConfirm" :reject-callback="rejectConfirm" :init-drag-callback="slotProps.initDragCallback" />
        </template>
        <template v-if="!$slots.container">
            <slot v-if="$slots.message && shown" name="message" :message="shown" />
            <div v-else class="flex items-center gap-3">
                <slot name="icon">
                    <component :is="shown.icon" v-if="shown?.icon" class="size-6 shrink-0" />
                </slot>
                <span :id="messageId">{{ shown?.message }}</span>
            </div>
        </template>
        <template v-if="!$slots.container" #footer>
            <Button v-bind="reject.attrs" :variant="reject.variant" :size="reject.size" :class="reject.class" :autofocus="shown?.defaultFocus === 'reject' || undefined" data-testid="confirm-reject" @click="rejectConfirm">
                <slot name="rejecticon"><component :is="reject.icon" v-if="reject.icon" /></slot>{{ reject.label }}
            </Button>
            <Button v-bind="accept.attrs" :variant="accept.variant" :size="accept.size" :class="accept.class" :autofocus="autofocusesAccept(shown) || undefined" data-testid="confirm-accept" @click="acceptConfirm">
                <slot name="accepticon"><component :is="accept.icon" v-if="accept.icon" /></slot>{{ accept.label }}
            </Button>
        </template>
    </Dialog>
    <!-- The host's slots reach the popover too, so one host customises both shapes of a confirmation. -->
    <ConfirmPopover :group="group">
        <template v-if="$slots.container" #container="slotProps"><slot name="container" v-bind="slotProps" /></template>
        <template v-if="$slots.message" #message="slotProps"><slot name="message" v-bind="slotProps" /></template>
        <template v-if="$slots.icon" #icon><slot name="icon" /></template>
        <template v-if="$slots.accepticon" #accepticon><slot name="accepticon" /></template>
        <template v-if="$slots.rejecticon" #rejecticon><slot name="rejecticon" /></template>
    </ConfirmPopover>
</template>
