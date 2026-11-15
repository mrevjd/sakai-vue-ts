import { afterEach, describe, expect, it, vi } from 'vitest';
import { showToast, ToastEventBus, useToast, type ToastMessageOptions } from './useToast';

const handlers: [Parameters<typeof ToastEventBus.on>[0], (payload?: unknown) => void][] = [];

function listen(event: Parameters<typeof ToastEventBus.on>[0]) {
    const handler = vi.fn();
    ToastEventBus.on(event, handler);
    handlers.push([event, handler]);
    return handler;
}

afterEach(() => {
    for (const [event, handler] of handlers.splice(0)) ToastEventBus.off(event, handler);
});

// primevue/toastservice: each method only emits on the bus; every mounted Toast decides what to do with it.
describe('useToast', () => {
    it('emits add with the caller’s own message object', () => {
        const add = listen('add');
        const message: ToastMessageOptions = { severity: 'success', summary: 'Successful', detail: 'Product Updated', life: 3000 };
        useToast().add(message);
        expect(add).toHaveBeenCalledWith(message);
        expect(add.mock.calls[0]![0]).toBe(message);
    });

    it('emits remove, remove-group and remove-all-groups', () => {
        const remove = listen('remove');
        const removeGroup = listen('remove-group');
        const removeAll = listen('remove-all-groups');
        const message: ToastMessageOptions = { summary: 'x' };
        const toast = useToast();
        toast.remove(message);
        toast.removeGroup('side');
        toast.removeAllGroups();
        expect(remove).toHaveBeenCalledWith(message);
        expect(removeGroup).toHaveBeenCalledWith('side');
        expect(removeAll).toHaveBeenCalledTimes(1);
    });

    it('stops calling a handler once it is taken off', () => {
        const add = vi.fn();
        ToastEventBus.on('add', add);
        ToastEventBus.off('add', add);
        useToast().add({ summary: 'x' });
        expect(add).not.toHaveBeenCalled();
    });

    it('keeps showToast as the add call for code outside setup', () => {
        const add = listen('add');
        showToast({ summary: 'Submitted' });
        expect(add).toHaveBeenCalledWith({ summary: 'Submitted' });
    });
});
