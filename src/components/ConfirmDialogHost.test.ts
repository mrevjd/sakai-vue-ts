import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, isProxy } from 'vue';
import { closeConfirm, confirmState, requireConfirm, type ConfirmOptions } from '@/composables/useConfirm';
import { withoutTouch } from '@/test/touch';
import { tracked, unmountTracked } from '@/test/tracked';
import ConfirmDialogHost from './ConfirmDialogHost.vue';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const flush = async () => {
    await settle();
    await settle();
};

afterEach(() => {
    unmountTracked();
    closeConfirm();
    document.body.innerHTML = '';
    // In afterEach so a failing breakpoints assertion cannot leave its rule behind for the next test.
    document.head.querySelectorAll('style[data-dialog-breakpoints]').forEach((style) => style.remove());
});

// PrimeVue's ConfirmDialog is a Dialog: a header close button, Escape and the close button hide it running only
// onHide, the accept button takes focus, and the mask does not close it.
describe('ConfirmDialogHost as PrimeVue ConfirmDialog', () => {
    async function openDialog(options: Partial<ConfirmOptions> = {}, slots: Record<string, (props: Record<string, unknown>) => unknown> = {}, props: Record<string, unknown> = {}) {
        const callbacks = { accept: vi.fn(), reject: vi.fn(), onHide: vi.fn(), onShow: vi.fn() };
        const wrapper = tracked(mount(ConfirmDialogHost, { props, slots: slots as never, attachTo: document.body }));
        requireConfirm({ header: 'Confirm', message: 'Proceed?', ...callbacks, ...options });
        await flush();
        const dialog = () => document.querySelector<HTMLElement>('[role=alertdialog]');
        return { ...callbacks, dialog, wrapper };
    }

    it('hides on Escape running onHide, not reject', async () => {
        const { reject, accept, onHide, dialog } = await openDialog();
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        await flush();
        expect(confirmState.visible).toBe(false);
        expect(dialog()).toBeNull();
        expect(onHide).toHaveBeenCalledTimes(1);
        expect(reject).not.toHaveBeenCalled();
        expect(accept).not.toHaveBeenCalled();
    });

    it('has a header close button that hides running onHide, not reject', async () => {
        const { reject, onHide, dialog } = await openDialog();
        const close = dialog()!.querySelector<HTMLElement>('[data-slot=dialog-header] [aria-label=Close]');
        expect(close).not.toBeNull();
        close!.click();
        await flush();
        expect(confirmState.visible).toBe(false);
        expect(onHide).toHaveBeenCalledTimes(1);
        expect(reject).not.toHaveBeenCalled();
    });

    it('focuses the accept button on opening, or the reject button when defaultFocus is reject', async () => {
        await openDialog();
        expect(document.activeElement?.getAttribute('data-testid')).toBe('confirm-accept');
        unmountTracked();
        closeConfirm();
        document.body.innerHTML = '';

        await openDialog({ defaultFocus: 'reject' });
        expect(document.activeElement?.getAttribute('data-testid')).toBe('confirm-reject');
    });

    it('stays open when the mask is pressed', async () => {
        const { reject } = await openDialog();
        const mask = document.querySelector<HTMLElement>('[data-slot=dialog-overlay]')!;
        mask.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
        mask.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
        await flush();
        expect(confirmState.visible).toBe(true);
        expect(reject).not.toHaveBeenCalled();
    });

    it('calls onShow when it opens', async () => {
        const { onShow } = await openDialog();
        expect(onShow).toHaveBeenCalledTimes(1);
    });

    it('labels and binds the buttons from acceptProps and rejectProps with their icons and classes', async () => {
        const AcceptIcon = { render: () => h('svg', { 'data-testid': 'accept-icon' }) };
        const { dialog } = await openDialog({ acceptProps: { label: 'Delete', variant: 'destructive' }, rejectProps: { label: 'Keep' }, acceptIcon: AcceptIcon, rejectClass: 'reject-class' });
        const acceptButton = dialog()!.querySelector<HTMLElement>('[data-testid=confirm-accept]')!;
        const rejectButton = dialog()!.querySelector<HTMLElement>('[data-testid=confirm-reject]')!;
        expect(acceptButton.textContent).toContain('Delete');
        expect(acceptButton.getAttribute('data-variant')).toBe('destructive');
        expect(acceptButton.querySelector('[data-testid=accept-icon]')).not.toBeNull();
        expect(rejectButton.textContent).toContain('Keep');
        expect(rejectButton.classList.contains('reject-class')).toBe(true);
    });

    it('renders the message slot with the confirmation', async () => {
        const { dialog } = await openDialog({}, { message: ({ message }) => h('b', { 'data-testid': 'custom-message' }, (message as ConfirmOptions).message) });
        expect(dialog()!.querySelector('[data-testid=custom-message]')?.textContent).toBe('Proceed?');
    });

    it('shows only confirmations of its group', async () => {
        const { dialog } = await openDialog({}, {}, { group: 'other' });
        expect(dialog()).toBeNull();
        requireConfirm({ header: 'Grouped', message: 'In the group', group: 'other' });
        await flush();
        expect(dialog()?.textContent).toContain('In the group');
    });

    const escape = () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    const pageLocked = () => document.body.classList.contains('p-overflow-hidden') || document.body.style.overflow === 'hidden';

    it('ignores Escape when the confirmation sets closeOnEscape false', async () => {
        const { onHide } = await openDialog({ closeOnEscape: false });
        escape();
        await flush();
        expect(confirmState.visible).toBe(true);
        expect(onHide).not.toHaveBeenCalled();
    });

    it('places the dialog at the confirmation position', async () => {
        const { dialog } = await openDialog({ position: 'top' });
        expect(dialog()!.getAttribute('data-position')).toBe('top');
    });

    it('is non-modal when the confirmation sets modal false, and blocks scroll with blockScroll', async () => {
        const { dialog } = await openDialog({ modal: false, blockScroll: true });
        expect(document.querySelector('[data-slot=dialog-overlay]')).toBeNull();
        expect(dialog()!.hasAttribute('aria-modal')).toBe(false);
        expect(pageLocked()).toBe(true);
    });

    it('renders in place when the confirmation sets appendTo self', async () => {
        const { dialog } = await openDialog({ appendTo: 'self' });
        expect(dialog()!.closest('[data-v-app]')).not.toBeNull();
    });

    it('gives the container slot the confirmation, close, accept, reject and drag callbacks', async () => {
        let payload: Record<string, unknown> = {};
        const { accept, dialog } = await openDialog(
            {},
            {
                container: (props) => {
                    payload = props;
                    return h('div', { 'data-testid': 'custom' }, 'Custom');
                }
            }
        );
        expect(dialog()!.querySelector('[data-testid=custom]')).not.toBeNull();
        expect(Object.keys(payload).sort()).toEqual(['acceptCallback', 'closeCallback', 'initDragCallback', 'message', 'rejectCallback']);
        (payload.acceptCallback as () => void)();
        expect(accept).toHaveBeenCalledTimes(1);
    });

    it('renders the icon, accepticon and rejecticon slots', async () => {
        const { dialog } = await openDialog({}, { icon: () => h('svg', { 'data-testid': 'icon' }), accepticon: () => h('svg', { 'data-testid': 'accept-icon' }), rejecticon: () => h('svg', { 'data-testid': 'reject-icon' }) });
        expect(dialog()!.querySelector('[data-testid=icon]')).not.toBeNull();
        expect(dialog()!.querySelector('[data-testid=confirm-accept] [data-testid=accept-icon]')).not.toBeNull();
        expect(dialog()!.querySelector('[data-testid=confirm-reject] [data-testid=reject-icon]')).not.toBeNull();
    });

    it('drags by its header by default', async () => {
        const { dialog } = await openDialog();
        const header = dialog()!.querySelector<HTMLElement>('[data-slot=dialog-header]')!;
        header.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 10, clientY: 10 }));
        document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50, clientY: 50 }));
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 50, clientY: 50 }));
        expect(dialog()!.style.position).toBe('fixed');
        expect(dialog()!.style.left).not.toBe('');
    });

    it('passes draggable and breakpoints to the dialog', async () => {
        const { dialog } = await openDialog({}, {}, { draggable: false, breakpoints: { '640px': '90vw' } });
        const header = dialog()!.querySelector<HTMLElement>('[data-slot=dialog-header]')!;
        header.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 10, clientY: 10 }));
        document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50, clientY: 50 }));
        expect(dialog()!.style.left).toBe('');
        expect(document.head.querySelector('style[data-dialog-breakpoints]')?.textContent).toContain('width: 90vw !important');
    });

    it('runs accept and not onHide from the accept button', async () => {
        const { accept, onHide, reject, dialog } = await openDialog();
        dialog()!.querySelector<HTMLElement>('[data-testid=confirm-accept]')!.click();
        await flush();
        expect(accept).toHaveBeenCalledTimes(1);
        expect(onHide).not.toHaveBeenCalled();
        expect(reject).not.toHaveBeenCalled();
    });

    describe('slots reaching the popover', () => {
        it('renders the host message slot and container payload in the popover for a targeted confirmation', async () => {
            const target = document.createElement('button');
            document.body.appendChild(target);
            let payload: Record<string, unknown> = {};
            tracked(
                mount(ConfirmDialogHost, {
                    slots: {
                        message: ({ message }: { message: ConfirmOptions }) => h('b', { 'data-testid': 'custom-message' }, message.message)
                    },
                    attachTo: document.body
                })
            );
            requireConfirm({ target, message: 'From the host' });
            await flush();
            expect(document.querySelector('[data-slot=confirm-popover] [data-testid=custom-message]')?.textContent).toBe('From the host');
            unmountTracked();
            closeConfirm();

            tracked(
                mount(ConfirmDialogHost, {
                    slots: {
                        container: (props: Record<string, unknown>) => {
                            payload = props;
                            return h('div', { 'data-testid': 'custom' });
                        }
                    },
                    attachTo: document.body
                })
            );
            requireConfirm({ target, message: 'Container' });
            await flush();
            expect(document.querySelector('[data-slot=confirm-popover] [data-testid=custom]')).not.toBeNull();
            expect(Object.keys(payload).sort()).toEqual(['acceptCallback', 'message', 'rejectCallback']);
        });
    });
});

describe('ConfirmDialogHost', () => {
    it('shows the header, message and labels of the pending confirmation and accepts', async () => {
        const accept = vi.fn();
        const wrapper = mount(ConfirmDialogHost, { attachTo: document.body });
        requireConfirm({ header: 'Delete product?', message: 'This cannot be undone.', acceptLabel: 'Delete', rejectLabel: 'Keep', accept });
        await settle();
        expect(document.body.textContent).toContain('Delete product?');
        expect(document.body.textContent).toContain('This cannot be undone.');
        const acceptButton = document.body.querySelector<HTMLButtonElement>('[data-testid=confirm-accept]');
        expect(acceptButton?.textContent).toContain('Delete');
        acceptButton!.click();
        await settle();
        expect(accept).toHaveBeenCalledTimes(1);
        expect(confirmState.visible).toBe(false);
        wrapper.unmount();
    });

    it('rejects from the reject button and falls back to Confirm, Yes and No', async () => {
        const reject = vi.fn();
        const wrapper = mount(ConfirmDialogHost, { attachTo: document.body });
        requireConfirm({ message: 'Proceed?', reject });
        await settle();
        expect(document.body.textContent).toContain('Confirm');
        const rejectButton = document.body.querySelector<HTMLButtonElement>('[data-testid=confirm-reject]');
        expect(rejectButton?.textContent).toContain('No');
        expect(document.body.querySelector('[data-testid=confirm-accept]')?.textContent).toContain('Yes');
        rejectButton!.click();
        await settle();
        expect(reject).toHaveBeenCalledTimes(1);
        expect(confirmState.visible).toBe(false);
        wrapper.unmount();
    });

    it('renders an object-form icon component without proxying it', async () => {
        // Object form on purpose: readonly() never proxies functions, so a functional icon could not catch a deep-readonly regression.
        const Icon = { render: () => h('svg', { 'data-testid': 'confirm-icon' }) };
        const wrapper = mount(ConfirmDialogHost, { attachTo: document.body });
        requireConfirm({ message: 'With icon', icon: Icon });
        await settle();
        expect(document.body.querySelector('[data-testid=confirm-icon]')).not.toBeNull();
        expect(isProxy(confirmState.options?.icon)).toBe(false);
        wrapper.unmount();
    });

    it('anchors a popover to the target element instead of opening the dialog', async () => {
        const anchor = document.createElement('button');
        anchor.textContent = 'Confirm';
        document.body.appendChild(anchor);
        const accept = vi.fn();
        const wrapper = mount(ConfirmDialogHost, { attachTo: document.body });
        requireConfirm({ target: anchor, message: 'Are you sure you want to proceed?', acceptLabel: 'Save', rejectLabel: 'Cancel', rejectVariant: 'ghost', accept });
        await settle();
        // The popover is an alertdialog too (PrimeVue's ConfirmPopup role), so the dialog is looked for by its own attribute.
        expect(document.body.querySelector('[data-confirm-dialog]')).toBeNull();
        const popover = document.body.querySelector<HTMLElement>('[data-slot=confirm-popover]')!;
        expect(popover.textContent).toContain('Are you sure you want to proceed?');
        expect(document.body.querySelector('[data-testid=confirm-reject]')?.textContent).toContain('Cancel');
        document.body.querySelector<HTMLButtonElement>('[data-testid=confirm-accept]')!.click();
        await settle();
        expect(accept).toHaveBeenCalledTimes(1);
        expect(confirmState.visible).toBe(false);
        wrapper.unmount();
    });

    // PrimeVue's ConfirmPopup sets visible false on these, without calling accept or reject.
    describe('popover scroll and resize', () => {
        async function openOnScrolledTarget(reject: () => void) {
            const scroller = document.createElement('div');
            scroller.style.overflowY = 'auto';
            const anchor = document.createElement('button');
            scroller.appendChild(anchor);
            document.body.appendChild(scroller);
            const wrapper = mount(ConfirmDialogHost, { attachTo: document.body });
            requireConfirm({ target: anchor, message: 'Proceed?', reject });
            await settle();
            expect(document.body.querySelector('[data-slot=confirm-popover]')).not.toBeNull();
            return { scroller, wrapper };
        }

        it('closes without rejecting when a scrollable ancestor of the target scrolls', async () => {
            const reject = vi.fn();
            const { scroller, wrapper } = await openOnScrolledTarget(reject);
            scroller.dispatchEvent(new Event('scroll'));
            await settle();
            expect(confirmState.visible).toBe(false);
            expect(reject).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it('closes without rejecting on a window resize on a device without touch', async () => {
            const reject = vi.fn();
            const { wrapper } = await openOnScrolledTarget(reject);
            await withoutTouch(() => window.dispatchEvent(new Event('resize')));
            await settle();
            expect(confirmState.visible).toBe(false);
            expect(reject).not.toHaveBeenCalled();
            wrapper.unmount();
        });
    });
});
