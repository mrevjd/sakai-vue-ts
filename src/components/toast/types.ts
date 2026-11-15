import type { ToastMessageOptions } from '@/composables/useToast';

export type ToastPosition = 'top-right' | 'top-left' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center' | 'center';

/** Payload of PrimeVue Toast's onClick, onMouseEnter and onMouseLeave props. */
export interface ToastMessageEvent {
    originalEvent: Event;
    message: ToastMessageOptions;
}

export interface ToastCloseParams {
    message: ToastMessageOptions;
    type: 'close' | 'life-end';
}
