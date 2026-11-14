import { shallowReactive, shallowReadonly, type Component } from 'vue';
import type { ShadcnButtonProps } from '@/components/buttonProps';

/**
 * Props for a confirmation button, PrimeVue's acceptProps and rejectProps: a label and an icon component, then the
 * shadcn Button's own props and native button attributes. PrimeVue Button props (severity, outlined, text, rounded,
 * raised) are not accepted and fail type-check; use variant and size instead.
 */
export type ConfirmButtonProps = ShadcnButtonProps & {
    label?: string;
    icon?: Component;
};

/** primevue/confirmationoptions, with icons as components rather than icon class names. */
export interface ConfirmOptions {
    /** Element to anchor a popover to; without it the dialog is used. */
    target?: HTMLElement;
    message?: string;
    header?: string;
    /** Only a ConfirmDialogHost or ConfirmPopover with the same group shows it. */
    group?: string;
    icon?: Component;
    /** Dialog only, as in PrimeVue's ConfirmDialog. */
    position?: 'center' | 'top' | 'bottom' | 'left' | 'right' | 'topleft' | 'topright' | 'bottomleft' | 'bottomright';
    blockScroll?: boolean;
    appendTo?: string | HTMLElement;
    modal?: boolean;
    closeOnEscape?: boolean;
    acceptLabel?: string;
    rejectLabel?: string;
    acceptIcon?: Component;
    rejectIcon?: Component;
    acceptClass?: string;
    rejectClass?: string;
    acceptProps?: ConfirmButtonProps;
    rejectProps?: ConfirmButtonProps;
    /** 'accept' (the default) or 'reject': the button focused on opening. */
    defaultFocus?: string;
    /** Shorthands for acceptProps.variant and rejectProps.variant, which take precedence. */
    acceptVariant?: 'default' | 'destructive';
    rejectVariant?: 'outline' | 'ghost' | 'secondary';
    accept?: () => void;
    reject?: () => void;
    /** Runs when a host shows the confirmation. */
    onShow?: () => void;
    /** Runs when the confirmation is dismissed without accept or reject: the dialog's close button or Escape, a click outside the popover. */
    onHide?: () => void;
}

interface ConfirmState {
    visible: boolean;
    options: ConfirmOptions | null;
}

// Shallow so the `icon` option, a component definition, is stored as is rather than deep-proxied.
const state = shallowReactive<ConfirmState>({ visible: false, options: null });

// Shallow on both sides: readonly() would deep-proxy the icon component again and trip Vue's reactive-component warning.
export const confirmState: Readonly<ConfirmState> = shallowReadonly(state);

export function requireConfirm(options: ConfirmOptions): void {
    state.options = options;
    state.visible = true;
}

function settle(callback: (() => void) | undefined): void {
    // Clear first so a callback that opens another confirmation is not wiped by this one closing.
    state.visible = false;
    state.options = null;
    callback?.();
}

export function acceptConfirm(): void {
    settle(state.options?.accept);
}

export function rejectConfirm(): void {
    settle(state.options?.reject);
}

/** Dismisses without accepting or rejecting, running onHide: PrimeVue's onHide in ConfirmDialog and ConfirmPopup. */
export function hideConfirm(): void {
    settle(state.options?.onHide);
}

/** Closes with no callback at all: PrimeVue's ConfirmationService close(). */
export function closeConfirm(): void {
    settle(undefined);
}

// Same call shape as primevue/useconfirm so ported pages only change the import line.
export function useConfirm() {
    return { require: requireConfirm, close: closeConfirm };
}
