import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { useToast, type ToastMessageOptions } from '@/composables/useToast';
import Toast from './Toast.vue';

// Date stays real: under a frozen Date, Vue skips a bubbled event's outer listeners (its attach-time check).
beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));

afterEach(() => {
    useToast().removeAllGroups();
    unmountTracked();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

function container(index = 0): HTMLElement {
    return document.querySelectorAll<HTMLElement>('[data-slot=toast]')[index]!;
}

function messages(root: ParentNode = document): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('[data-slot=toast-message]')];
}

function summaries(root: ParentNode = document): string[] {
    return messages(root).map((m) => m.querySelector('[data-slot=toast-summary]')?.textContent ?? '');
}

async function flush(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe('Toast', () => {
    // B89: PrimeVue keeps every message in one list, oldest first, with no visible-count limit.
    it('renders every toast added, oldest first', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        const toast = useToast();
        for (const summary of ['Success Message', 'Info Message', 'Warn Message', 'Error Message', 'Fifth']) toast.add({ severity: 'info', summary, detail: 'Message Detail', life: 3000 });
        await flush();
        expect(summaries()).toEqual(['Success Message', 'Info Message', 'Warn Message', 'Error Message', 'Fifth']);
        for (const m of messages()) {
            expect(m.getAttribute('role')).toBe('alert');
            expect(m.getAttribute('aria-live')).toBe('assertive');
            expect(m.getAttribute('aria-atomic')).toBe('true');
        }
    });

    it('closes a message when its life ends and emits life-end, and keeps one without life', async () => {
        const wrapper = tracked(mount(Toast, { attachTo: document.body }));
        const timed: ToastMessageOptions = { severity: 'success', summary: 'Timed', life: 3000 };
        useToast().add(timed);
        useToast().add({ severity: 'success', summary: 'Sticky' });
        await flush();
        vi.advanceTimersByTime(2999);
        await flush();
        expect(summaries()).toEqual(['Timed', 'Sticky']);
        vi.advanceTimersByTime(1);
        await flush();
        expect(summaries()).toEqual(['Sticky']);
        expect(wrapper.emitted('life-end')).toEqual([[{ message: timed }]]);
        expect(wrapper.emitted('close')).toBeUndefined();
        vi.advanceTimersByTime(60_000);
        await flush();
        expect(summaries()).toEqual(['Sticky']);
    });

    it('closes from the close button and emits close; closable false draws no button', async () => {
        const wrapper = tracked(mount(Toast, { attachTo: document.body }));
        const first: ToastMessageOptions = { severity: 'info', summary: 'First', life: 3000 };
        useToast().add(first);
        useToast().add({ severity: 'info', summary: 'Fixed', closable: false });
        await flush();
        const [one, two] = messages();
        expect(two!.querySelector('button')).toBeNull();
        const close = one!.querySelector<HTMLButtonElement>('button[aria-label=Close]')!;
        expect(close.type).toBe('button');
        close.click();
        await flush();
        expect(summaries()).toEqual(['Fixed']);
        expect(wrapper.emitted('close')).toEqual([[{ message: first }]]);
        // The cleared life timer does not fire a late life-end.
        vi.advanceTimersByTime(5000);
        expect(wrapper.emitted('life-end')).toBeUndefined();
    });

    // primevue/toast handleMouseEnter: the timer pauses only when an onMouseEnter handler is bound.
    it('does not pause the life timer on hover without a mouseenter handler', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        useToast().add({ severity: 'info', summary: 'Hovered', life: 3000 });
        await flush();
        messages()[0]!.dispatchEvent(new MouseEvent('mouseenter'));
        vi.advanceTimersByTime(3000);
        await flush();
        expect(messages()).toHaveLength(0);
    });

    it('pauses on mouseenter and resumes on mouseleave when both handlers are bound, unless the handler prevents it', async () => {
        const onMouseEnter = vi.fn();
        const onMouseLeave = vi.fn();
        tracked(mount(Toast, { attachTo: document.body, props: { onMouseEnter, onMouseLeave } }));
        const message: ToastMessageOptions = { severity: 'info', summary: 'Hovered', life: 3000 };
        useToast().add(message);
        await flush();
        const el = messages()[0]!;
        el.dispatchEvent(new MouseEvent('mouseenter'));
        expect(onMouseEnter).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), message });
        vi.advanceTimersByTime(10_000);
        await flush();
        expect(messages()).toHaveLength(1);
        el.dispatchEvent(new MouseEvent('mouseleave'));
        expect(onMouseLeave).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), message });
        vi.advanceTimersByTime(3000);
        await flush();
        expect(messages()).toHaveLength(0);

        // A handler that prevents the default keeps the timer running.
        onMouseEnter.mockImplementation(({ originalEvent }: { originalEvent: Event }) => originalEvent.preventDefault());
        useToast().add({ severity: 'info', summary: 'Prevented', life: 3000 });
        await flush();
        messages()[0]!.dispatchEvent(new MouseEvent('mouseenter', { cancelable: true }));
        vi.advanceTimersByTime(3000);
        await flush();
        expect(messages()).toHaveLength(0);
    });

    it('passes the message and the event to an onClick handler', async () => {
        const onClick = vi.fn();
        tracked(mount(Toast, { attachTo: document.body, props: { onClick } }));
        const message: ToastMessageOptions = { summary: 'Clicked' };
        useToast().add(message);
        await flush();
        messages()[0]!.click();
        expect(onClick).toHaveBeenCalledWith({ originalEvent: expect.any(MouseEvent), message });
    });

    it('shows only its own group, and an ungrouped Toast only ungrouped messages', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        tracked(mount(Toast, { attachTo: document.body, props: { group: 'side' } }));
        useToast().add({ summary: 'Plain' });
        useToast().add({ summary: 'Side', group: 'side' });
        await flush();
        expect(summaries(container(0))).toEqual(['Plain']);
        expect(summaries(container(1))).toEqual(['Side']);
    });

    it('removes one message, one group or every group through the service', async () => {
        const plain = tracked(mount(Toast, { attachTo: document.body }));
        const side = tracked(mount(Toast, { attachTo: document.body, props: { group: 'side' } }));
        const toast = useToast();
        const first: ToastMessageOptions = { summary: 'First' };
        toast.add(first);
        toast.add({ summary: 'Second' });
        toast.add({ summary: 'Side', group: 'side' });
        await flush();

        toast.remove(first);
        await flush();
        expect(summaries(container(0))).toEqual(['Second']);
        expect(plain.emitted('close')).toEqual([[{ message: first }]]);

        // primevue/toast onRemoveGroup clears without emitting.
        toast.removeGroup('side');
        await flush();
        expect(summaries(container(1))).toEqual([]);
        expect(side.emitted('close')).toBeUndefined();

        toast.add({ summary: 'Side again', group: 'side' });
        await flush();
        toast.removeAllGroups();
        await flush();
        expect(messages()).toHaveLength(0);
        expect(plain.emitted('close')).toHaveLength(2);
        expect(side.emitted('close')).toHaveLength(1);
    });

    it('draws the severity icon for info, success, warn and error only, then the summary and an optional detail', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        for (const severity of ['info', 'success', 'warn', 'error', 'secondary', 'contrast'] as const) useToast().add({ severity, summary: severity, detail: severity === 'info' ? 'Detail' : undefined });
        await flush();
        expect(messages().map((m) => m.querySelector('[data-slot=toast-content] > svg') !== null)).toEqual([true, true, true, true, false, false]);
        expect(messages().map((m) => m.dataset.severity)).toEqual(['info', 'success', 'warn', 'error', 'secondary', 'contrast']);
        expect(messages()[0]!.querySelector('[data-slot=toast-detail]')?.textContent).toBe('Detail');
        expect(messages()[1]!.querySelector('[data-slot=toast-detail]')).toBeNull();
    });

    it('applies the message styleClass and contentStyleClass', async () => {
        tracked(mount(Toast, { attachTo: document.body }));
        useToast().add({ summary: 'Styled', styleClass: 'from-message', contentStyleClass: 'from-content' });
        await flush();
        expect(messages()[0]!.classList.contains('from-message')).toBe(true);
        expect(messages()[0]!.querySelector('[data-slot=toast-content]')!.classList.contains('from-content')).toBe(true);
    });

    // primevue/toast/style inlineStyles.root.
    it('places the container by position as PrimeVue does', () => {
        tracked(mount(Toast, { attachTo: document.body }));
        tracked(mount(Toast, { attachTo: document.body, props: { position: 'bottom-left' } }));
        tracked(mount(Toast, { attachTo: document.body, props: { position: 'center' } }));
        const [topRight, bottomLeft, center] = [container(0), container(1), container(2)];
        expect([topRight.style.position, topRight.style.top, topRight.style.right, topRight.style.bottom, topRight.style.left]).toEqual(['fixed', '20px', '20px', '', '']);
        expect([bottomLeft.style.top, bottomLeft.style.right, bottomLeft.style.bottom, bottomLeft.style.left]).toEqual(['', '', '20px', '20px']);
        expect([center.style.top, center.style.left]).toEqual(['50%', '50%']);
        expect(topRight.dataset.position).toBe('top-right');
    });

    it('raises the container above modal overlays when a message enters, unless autoZIndex is off', async () => {
        // Test Utils stubs TransitionGroup by default, which would skip its enter and leave hooks.
        const global = { stubs: { 'transition-group': false } };
        tracked(mount(Toast, { attachTo: document.body, global }));
        tracked(mount(Toast, { attachTo: document.body, global, props: { group: 'flat', autoZIndex: false } }));
        const raised: ToastMessageOptions = { summary: 'Raised' };
        useToast().add(raised);
        useToast().add({ summary: 'Flat', group: 'flat' });
        await flush();
        expect(Number(container(0).style.zIndex)).toBeGreaterThan(1100);
        expect(container(1).style.zIndex).toBe('');

        // The last message leaving gives the z-index back 200ms later.
        useToast().remove(raised);
        await flush();
        vi.advanceTimersByTime(199);
        expect(container(0).style.zIndex).not.toBe('');
        vi.advanceTimersByTime(1);
        expect(container(0).style.zIndex).toBe('');
    });

    it('renders the message slot in place of the icon and text, keeping the close button', async () => {
        tracked(mount(Toast, { attachTo: document.body, slots: { message: ({ message }: { message: ToastMessageOptions }) => h('b', { 'data-test': 'custom' }, message.summary) } }));
        useToast().add({ severity: 'info', summary: 'Custom' });
        await flush();
        const m = messages()[0]!;
        expect(m.querySelector('[data-test=custom]')?.textContent).toBe('Custom');
        expect(m.querySelector('[data-slot=toast-summary]')).toBeNull();
        expect(m.querySelector('button[aria-label=Close]')).not.toBeNull();
    });

    it('renders the container slot with a closeCallback that closes the message', async () => {
        const wrapper = tracked(
            mount(Toast, {
                attachTo: document.body,
                slots: { container: ({ message, closeCallback }: { message: ToastMessageOptions; closeCallback: () => void }) => h('button', { 'data-test': 'own', onClick: closeCallback }, message.summary) }
            })
        );
        const message: ToastMessageOptions = { summary: 'Own', life: 3000 };
        useToast().add(message);
        await flush();
        expect(messages()[0]!.querySelector('[data-slot=toast-content]')).toBeNull();
        messages()[0]!.querySelector<HTMLButtonElement>('[data-test=own]')!.click();
        await flush();
        expect(messages()).toHaveLength(0);
        expect(wrapper.emitted('close')).toEqual([[{ message }]]);
    });
});
