import { afterEach, describe, expect, it } from 'vitest';
import { flush, pageLocked, resetDialogDom, setupDialog as setup } from '@/test/dialog';

afterEach(resetDialogDom);

describe('Dialog', () => {
    describe('placement and document settings', () => {
        it('exposes the position on the content element', async () => {
            const { open, content } = setup({ position: 'topright' });
            await open();
            expect(content()!.getAttribute('data-position')).toBe('topright');
        });

        it('writes a width rule per breakpoint for this dialog and removes it on unmount', async () => {
            const { open, content, wrapper } = setup({ breakpoints: { '960px': '75vw' } });
            await open();
            const style = document.head.querySelector('style[data-dialog-breakpoints]');
            const id = content()!.getAttribute('data-dialog-id');
            expect(id).toBeTruthy();
            expect(style?.textContent).toContain('@media screen and (max-width: 960px)');
            expect(style?.textContent).toContain(`[data-dialog-id="${id}"]`);
            expect(style?.textContent).toContain('width: 75vw !important');
            wrapper.unmount();
            expect(document.head.querySelector('style[data-dialog-breakpoints]')).toBeNull();
        });

        it('renders in place when appendTo is self', async () => {
            const { open, content } = setup({ appendTo: 'self' });
            await open();
            expect(content()).not.toBeNull();
            expect(content()!.parentElement).not.toBe(document.body);
            expect(content()!.closest('[data-v-app]')).not.toBeNull();
        });

        it('blocks page scroll for a non-modal dialog with blockScroll, and restores it on close', async () => {
            const { open, visible } = setup({ modal: false, blockScroll: true });
            await open();
            expect(pageLocked()).toBe(true);
            visible.value = false;
            await flush();
            expect(pageLocked()).toBe(false);
        });

        it('releases its scroll block when unmounted while open', async () => {
            const { open, wrapper } = setup({ modal: false, blockScroll: true });
            await open();
            expect(pageLocked()).toBe(true);
            wrapper.unmount();
            await flush();
            expect(pageLocked()).toBe(false);
        });

        it('blocks page scroll while a non-modal maximizable dialog is maximized', async () => {
            const { open, maximizeButton } = setup({ modal: false, maximizable: true });
            await open();
            expect(pageLocked()).toBe(false);
            maximizeButton()!.click();
            await flush();
            expect(pageLocked()).toBe(true);
            maximizeButton()!.click();
            await flush();
            expect(pageLocked()).toBe(false);
        });

        // Reka locks the page under a modal dialog with inline styles; the non-modal block must neither free the page under
        // an open modal nor leave it locked once both have closed, whichever closes first.
        it('keeps the page locked until both a modal and a non-modal blocking dialog have closed, in either order', async () => {
            const modal = setup({ modal: true });
            const blocking = setup({ modal: false, blockScroll: true });
            await modal.open();
            await blocking.open();
            modal.visible.value = false;
            await flush();
            expect(pageLocked()).toBe(true);
            blocking.visible.value = false;
            await flush();
            expect(pageLocked()).toBe(false);

            await blocking.open();
            await modal.open();
            blocking.visible.value = false;
            await flush();
            expect(pageLocked()).toBe(true);
            modal.visible.value = false;
            await flush();
            expect(pageLocked()).toBe(false);
        });
    });
});
