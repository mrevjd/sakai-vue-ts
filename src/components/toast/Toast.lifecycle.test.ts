import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tracked, unmountTracked } from '@/test/tracked';
import { ToastEventBus, useToast, type ToastMessageOptions } from '@/composables/useToast';
import { ZIndex } from '@/utils/overlay';
import Toast from './Toast.vue';

// Test Utils stubs TransitionGroup by default, which would skip the enter and leave hooks that set the z-index.
const global = { stubs: { 'transition-group': false } };

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));

afterEach(() => {
    useToast().removeAllGroups();
    unmountTracked();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

function container(): HTMLElement {
    return document.querySelector<HTMLElement>('[data-slot=toast]')!;
}

function messages(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[data-slot=toast-message]')];
}

async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

// What the next modal-level overlay would get: one above the base when the stack holds nothing.
function nextModalZIndex(): string {
    const probe = document.createElement('div');
    ZIndex.set('modal', probe, 1100);
    const value = probe.style.zIndex;
    ZIndex.clear(probe);
    return value;
}

describe('Toast z-index', () => {
    // PrimeVue pushes a stack entry on every enter and clears only the last, so a burst leaves entries behind and
    // later overlays open ever higher. Not copied: the toast holds one entry at a time.
    it('leaves nothing on the z-index stack after a burst is dismissed', async () => {
        tracked(mount(Toast, { attachTo: document.body, global }));
        const burst: ToastMessageOptions[] = ['One', 'Two', 'Three', 'Four'].map((summary) => ({ summary }));
        for (const message of burst) useToast().add(message);
        await flush();
        expect(Number(container().style.zIndex)).toBeGreaterThan(1100);
        for (const message of burst) useToast().remove(message);
        await flush();
        vi.advanceTimersByTime(200);
        expect(container().style.zIndex).toBe('');
        expect(nextModalZIndex()).toBe('1101');
    });

    it('still lifts the toast above an overlay opened since its last message entered', async () => {
        tracked(mount(Toast, { attachTo: document.body, global }));
        useToast().add({ summary: 'First' });
        await flush();
        const overlay = document.createElement('div');
        ZIndex.set('modal', overlay, 1100);
        useToast().add({ summary: 'Second' });
        await flush();
        expect(Number(container().style.zIndex)).toBeGreaterThan(Number(overlay.style.zIndex));
        ZIndex.clear(overlay);
    });

    // PrimeVue's delayed clear can land after a new message entered, dropping a visible toast to no z-index.
    it('keeps its z-index when a message enters within 200ms of the last one leaving', async () => {
        tracked(mount(Toast, { attachTo: document.body, global }));
        const first: ToastMessageOptions = { summary: 'First' };
        useToast().add(first);
        await flush();
        useToast().remove(first);
        await flush();
        vi.advanceTimersByTime(100);
        useToast().add({ summary: 'Second' });
        await flush();
        vi.advanceTimersByTime(200);
        // The leaving element may linger until the next animation frame, so look for the entered one by text.
        expect(messages().some((m) => m.textContent?.includes('Second'))).toBe(true);
        expect(Number(container().style.zIndex)).toBeGreaterThan(1100);
    });
});

// primevue/toast ToastMessage renders its close button with autofocus; the browser decides whether it takes focus.
describe('Toast close button', () => {
    it('carries autofocus as PrimeVue renders it', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        useToast().add({ summary: 'Focus' });
        await flush();
        expect(document.querySelector('[data-slot=toast-close]')!.hasAttribute('autofocus')).toBe(true);
    });
});

describe('Toast unmount', () => {
    it('emits nothing for a pending life once unmounted, and shows nothing added afterwards', async () => {
        const wrapper = tracked(mount(Toast, { attachTo: document.body, global }));
        useToast().add({ summary: 'Pending', life: 3000 });
        await flush();
        wrapper.unmount();
        vi.advanceTimersByTime(5000);
        expect(wrapper.emitted('life-end')).toBeUndefined();
        expect(wrapper.emitted('close')).toBeUndefined();
        expect(vi.getTimerCount()).toBe(0);

        useToast().add({ summary: 'After' });
        await flush();
        expect(messages()).toHaveLength(0);
        expect(nextModalZIndex()).toBe('1101');
    });

    it('takes its listeners off the toast bus', () => {
        const on = vi.spyOn(ToastEventBus, 'on');
        const off = vi.spyOn(ToastEventBus, 'off');
        const wrapper = mount(Toast, { attachTo: document.body });
        const added = on.mock.calls.map(([event, handler]) => [event, handler]);
        expect(added.map(([event]) => event).sort()).toEqual(['add', 'remove', 'remove-all-groups', 'remove-group']);
        wrapper.unmount();
        expect(off.mock.calls.map(([event, handler]) => [event, handler])).toEqual(expect.arrayContaining(added));
        expect(off).toHaveBeenCalledTimes(4);
        on.mockRestore();
        off.mockRestore();
    });
});
