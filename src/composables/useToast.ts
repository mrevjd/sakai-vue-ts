export type ToastSeverity = 'success' | 'info' | 'warn' | 'error' | 'secondary' | 'contrast';

/** primevue/toast ToastMessageOptions. */
export interface ToastMessageOptions {
    severity?: ToastSeverity;
    summary?: string;
    detail?: string;
    /** False hides the close button. */
    closable?: boolean;
    /** Milliseconds before the message closes itself. Omitted means it stays until closed. */
    life?: number;
    /** Only a Toast with the same group shows it; an ungrouped Toast shows ungrouped messages. */
    group?: string;
    styleClass?: unknown;
    contentStyleClass?: unknown;
    /** Assigned by the Toast that shows it when missing, and used by remove() to find it. */
    id?: number | string;
}

type ToastEvents = {
    add: ToastMessageOptions;
    remove: ToastMessageOptions;
    'remove-group': string;
    'remove-all-groups': undefined;
};

type ToastEvent = keyof ToastEvents;
type Handler = (payload?: never) => void;

const handlers = new Map<ToastEvent, Set<Handler>>();

// primevue/toasteventbus: the service emits, every mounted Toast listens, so several Toasts (one per group) share it.
export const ToastEventBus = {
    on<E extends ToastEvent>(event: E, handler: (payload: ToastEvents[E]) => void): void {
        if (!handlers.has(event)) handlers.set(event, new Set());
        handlers.get(event)!.add(handler as Handler);
    },
    off<E extends ToastEvent>(event: E, handler: (payload: ToastEvents[E]) => void): void {
        handlers.get(event)?.delete(handler as Handler);
    },
    emit<E extends ToastEvent>(event: E, payload?: ToastEvents[E]): void {
        // A copy, so a handler that unsubscribes while running does not skip the next one.
        for (const handler of [...(handlers.get(event) ?? [])]) (handler as (payload?: ToastEvents[E]) => void)(payload);
    }
};

/** primevue/toastservice's methods. */
export interface ToastServiceMethods {
    add(message: ToastMessageOptions): void;
    /** Removes the message whose id matches: pass the object that was given to add(). */
    remove(message: ToastMessageOptions): void;
    removeGroup(group: string): void;
    removeAllGroups(): void;
}

const service: ToastServiceMethods = {
    add: (message) => ToastEventBus.emit('add', message),
    remove: (message) => ToastEventBus.emit('remove', message),
    removeGroup: (group) => ToastEventBus.emit('remove-group', group),
    removeAllGroups: () => ToastEventBus.emit('remove-all-groups')
};

export function showToast(message: ToastMessageOptions): void {
    service.add(message);
}

// Same call shape as primevue/usetoast so ported pages only change the import line. A module singleton rather than
// an injection, so it needs no plugin and works outside setup.
export function useToast(): ToastServiceMethods {
    return service;
}
