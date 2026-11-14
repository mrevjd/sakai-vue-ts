import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, isProxy } from 'vue';
import { closeConfirm, confirmState, requireConfirm } from '@/composables/useConfirm';
import { withoutTouch } from '@/test/touch';
import ConfirmDialogHost from './ConfirmDialogHost.vue';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
    closeConfirm();
    document.body.innerHTML = '';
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
        expect(document.body.querySelector('[role=alertdialog]')).toBeNull();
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
