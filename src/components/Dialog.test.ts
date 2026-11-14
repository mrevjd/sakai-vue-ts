import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import { flush, footerSave, pointer, resetDialogDom, settle, setupDialog as setup } from '@/test/dialog';
import { unmountTracked } from '@/test/tracked';

// Dragging is in Dialog.drag.test.ts; placement, breakpoints and the page scroll lock are in Dialog.document.test.ts.
afterEach(resetDialogDom);

describe('Dialog', () => {
    describe('mask (B43)', () => {
        it('stays open when the mask is pressed and released, as dismissableMask is false by default', async () => {
            const { open, overlay, content, visible } = setup();
            await open();
            overlay()!.dispatchEvent(pointer('pointerdown'));
            overlay()!.dispatchEvent(pointer('pointerup'));
            overlay()!.click();
            await flush();
            expect(visible.value).toBe(true);
            expect(content()).not.toBeNull();
        });

        it('closes on a press and release that starts on the mask when dismissableMask is set', async () => {
            const { open, overlay, visible, dialog } = setup({ dismissableMask: true });
            await open();
            overlay()!.dispatchEvent(pointer('pointerdown'));
            await settle();
            expect(visible.value).toBe(true);
            document.body.dispatchEvent(pointer('pointerup'));
            await flush();
            expect(visible.value).toBe(false);
            expect(dialog().emitted('update:visible')).toEqual([[false]]);
        });

        it('stays open when a press that starts inside the dialog is released on the mask', async () => {
            const { open, overlay, content, visible } = setup({ dismissableMask: true });
            await open();
            content()!.dispatchEvent(pointer('pointerdown'));
            overlay()!.dispatchEvent(pointer('pointerup'));
            await flush();
            expect(visible.value).toBe(true);
        });

        it('does not close a non-modal dialog on a pointer down outside it, even with dismissableMask', async () => {
            const { open, visible, overlay } = setup({ modal: false, dismissableMask: true });
            // Not the opener: Reka treats the element focused at opening as the trigger and never dismisses for it.
            const outside = document.createElement('div');
            document.body.appendChild(outside);
            await open();
            expect(overlay()).toBeNull();
            outside.dispatchEvent(pointer('pointerdown'));
            outside.dispatchEvent(pointer('pointerup'));
            outside.click();
            await flush();
            expect(visible.value).toBe(true);
        });
    });

    describe('focus on open (B45)', () => {
        it('focuses the header close button when nothing has autofocus, not the footer button', async () => {
            const { open, closeButton } = setup({}, { default: () => h('p', 'Text'), ...footerSave });
            await open();
            expect(document.activeElement).toBe(closeButton());
        });

        it('focuses an autofocus element in the footer first, then the header, then the content', async () => {
            const footerFirst = setup(
                {},
                {
                    header: () => h('button', { type: 'button', autofocus: true }, 'In header'),
                    default: () => h('input', { autofocus: true, 'aria-label': 'In content' }),
                    footer: () => h('button', { type: 'button', autofocus: true }, 'In footer')
                }
            );
            await footerFirst.open();
            expect(document.activeElement?.textContent).toBe('In footer');
            unmountTracked();
            document.body.innerHTML = '';

            const headerNext = setup({}, { header: () => h('button', { type: 'button', autofocus: true }, 'In header'), default: () => h('input', { autofocus: true, 'aria-label': 'In content' }), ...footerSave });
            await headerNext.open();
            expect(document.activeElement?.textContent).toBe('In header');
            unmountTracked();
            document.body.innerHTML = '';

            const contentLast = setup({}, { default: () => [h('button', { type: 'button' }, 'First'), h('input', { autofocus: true, 'aria-label': 'In content' })], ...footerSave });
            await contentLast.open();
            expect(document.activeElement?.getAttribute('aria-label')).toBe('In content');
        });

        it('focuses the maximize button when the dialog is maximizable', async () => {
            const { open, maximizeButton } = setup({ maximizable: true }, { default: () => h('p', 'Text') });
            await open();
            expect(document.activeElement).toBe(maximizeButton());
        });

        it('keeps focus inside the dialog when it has no close button and nothing has autofocus', async () => {
            const { open, content } = setup({ closable: false }, { default: () => h('p', 'Text'), ...footerSave });
            await open();
            expect(content()!.contains(document.activeElement)).toBe(true);
        });

        it('gives focus back to the element that had it when the dialog closes', async () => {
            const { open, opener, visible } = setup();
            await open();
            visible.value = false;
            await flush();
            expect(document.activeElement).toBe(opener);
        });
    });

    describe('closing', () => {
        it('closes from the header close button and from Escape', async () => {
            const { open, closeButton, visible } = setup();
            await open();
            closeButton()!.click();
            await flush();
            expect(visible.value).toBe(false);
            await open();
            document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            expect(visible.value).toBe(false);
        });

        it('ignores Escape when closeOnEscape is false', async () => {
            const { open, visible } = setup({ closeOnEscape: false });
            await open();
            document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            expect(visible.value).toBe(true);
        });

        it('has no close button when closable is false', async () => {
            const { open, closeButton } = setup({ closable: false });
            await open();
            expect(closeButton()).toBeNull();
        });

        it('emits show on opening, hide on closing and after-hide once the dialog has gone', async () => {
            const { open, visible, dialog } = setup();
            await open();
            expect(dialog().emitted('show')).toHaveLength(1);
            expect(dialog().emitted('hide')).toBeUndefined();
            visible.value = false;
            await flush();
            expect(dialog().emitted('hide')).toHaveLength(1);
            expect(dialog().emitted('after-hide')).toHaveLength(1);
        });
    });

    describe('header, footer and slots', () => {
        it('labels the dialog with its header and marks a modal dialog aria-modal', async () => {
            const { open, content } = setup();
            await open();
            expect(content()!.getAttribute('role')).toBe('dialog');
            expect(content()!.getAttribute('aria-modal')).toBe('true');
            const title = document.getElementById(content()!.getAttribute('aria-labelledby')!);
            expect(title?.textContent).toBe('Dialog');
        });

        it('renders no header when showHeader is false, and a footer from the footer prop', async () => {
            const { open, header } = setup({ showHeader: false, footer: 'Footer text' });
            await open();
            expect(header()).toBeNull();
            expect(document.querySelector('[data-slot=dialog-footer]')?.textContent).toBe('Footer text');
        });

        it('gives the container slot callbacks that close, maximize and start a drag', async () => {
            let callbacks: Record<string, unknown> = {};
            const { open, visible, dialog } = setup(
                {},
                {
                    container: (props) => {
                        callbacks = props;
                        return h('div', { 'data-testid': 'custom' }, 'Custom');
                    }
                }
            );
            await open();
            expect(document.querySelector('[data-testid=custom]')).not.toBeNull();
            expect(document.querySelector('[data-slot=dialog-header]')).toBeNull();
            (callbacks.maximizeCallback as (event: Event) => void)(new Event('click'));
            expect(dialog().emitted('maximize')).toHaveLength(1);
            (callbacks.closeCallback as () => void)();
            await flush();
            expect(visible.value).toBe(false);
        });

        it('applies contentClass, contentStyle and contentProps to the content element', async () => {
            const { open } = setup({ contentClass: 'custom-content', contentStyle: { maxHeight: '10px' }, contentProps: { 'data-testid': 'body' } }, { default: () => 'Body' });
            await open();
            const body = document.querySelector<HTMLElement>('[data-slot=dialog-body]')!;
            expect(body.classList.contains('custom-content')).toBe(true);
            expect(body.style.maxHeight).toBe('10px');
            expect(body.getAttribute('data-testid')).toBe('body');
        });

        it('renders a closeIcon component and binds closeButtonProps on the close button', async () => {
            const Icon = { render: () => h('svg', { 'data-testid': 'close-icon' }) };
            const { open, closeButton } = setup({ closeIcon: Icon, closeButtonProps: { 'data-testid': 'close' } });
            await open();
            expect(closeButton()!.querySelector('[data-testid=close-icon]')).not.toBeNull();
            expect(closeButton()!.getAttribute('data-testid')).toBe('close');
        });
    });

    describe('maximize', () => {
        it('toggles maximized from the maximize button, emitting maximize and unmaximize', async () => {
            const { open, content, maximizeButton, dialog } = setup({ maximizable: true });
            await open();
            maximizeButton()!.click();
            await flush();
            expect(content()!.getAttribute('data-maximized')).toBe('true');
            expect(dialog().emitted('maximize')).toHaveLength(1);
            maximizeButton()!.click();
            await flush();
            expect(content()!.hasAttribute('data-maximized')).toBe(false);
            expect(dialog().emitted('unmaximize')).toHaveLength(1);
        });
    });

    describe('fix round 1', () => {
        it('forgets a mask press that the browser cancelled, so a later press inside does not close', async () => {
            const { open, overlay, content, visible } = setup({ dismissableMask: true });
            await open();
            overlay()!.dispatchEvent(pointer('pointerdown'));
            document.dispatchEvent(pointer('pointercancel'));
            content()!.dispatchEvent(pointer('pointerdown'));
            content()!.dispatchEvent(pointer('pointerup'));
            await flush();
            expect(visible.value).toBe(true);
        });

        it('forgets a mask press when the dialog closes before the release', async () => {
            const { open, overlay, content, visible } = setup({ dismissableMask: true });
            await open();
            overlay()!.dispatchEvent(pointer('pointerdown'));
            visible.value = false;
            await flush();
            await open();
            content()!.dispatchEvent(pointer('pointerup'));
            await flush();
            expect(visible.value).toBe(true);
        });

        it('lets Tab leave a non-modal dialog at its last element instead of wrapping', async () => {
            const { open, content } = setup({ modal: false }, footerSave);
            await open();
            const save = content()!.querySelector<HTMLElement>('[data-slot=dialog-footer] button')!;
            save.focus();
            const tab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true });
            save.dispatchEvent(tab);
            expect(tab.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(save);
            const backTab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
            const close = content()!.querySelector<HTMLElement>('[data-slot=dialog-close]')!;
            close.focus();
            close.dispatchEvent(backTab);
            expect(backTab.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(close);
        });

        it('lets Tab and Shift+Tab leave a non-modal dialog from its focused container', async () => {
            const { open, content } = setup({ modal: false }, footerSave);
            await open();
            content()!.focus();
            expect(document.activeElement).toBe(content());
            for (const shiftKey of [false, true]) {
                const tab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey, bubbles: true, cancelable: true });
                content()!.dispatchEvent(tab);
                expect(tab.defaultPrevented).toBe(false);
            }
        });

        // Reka's FocusScope holds focus on a container with nothing tabbable inside; PrimeVue's non-modal dialog does not.
        it('lets Tab and Shift+Tab leave a non-modal dialog that has nothing tabbable', async () => {
            const { open, content } = setup({ modal: false, closable: false }, { default: () => h('p', 'Text') });
            await open();
            expect(document.activeElement).toBe(content());
            for (const shiftKey of [false, true]) {
                const tab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey, bubbles: true, cancelable: true });
                content()!.dispatchEvent(tab);
                expect(tab.defaultPrevented).toBe(false);
            }
        });

        it('keeps focus in a modal dialog that has nothing tabbable', async () => {
            const { open, content } = setup({ modal: true, closable: false }, { default: () => h('p', 'Text') });
            await open();
            expect(document.activeElement).toBe(content());
            const tab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true });
            content()!.dispatchEvent(tab);
            expect(tab.defaultPrevented).toBe(true);
        });

        it('still wraps Tab inside a modal dialog', async () => {
            const { open, content, closeButton } = setup({ modal: true }, footerSave);
            await open();
            const save = content()!.querySelector<HTMLElement>('[data-slot=dialog-footer] button')!;
            save.focus();
            const tab = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true });
            save.dispatchEvent(tab);
            expect(tab.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(closeButton());
        });

        it('emits show, then hide, then after-hide', async () => {
            const events: string[] = [];
            const { open, visible } = setup({ onShow: () => events.push('show'), onHide: () => events.push('hide'), onAfterHide: () => events.push('after-hide') });
            await open();
            visible.value = false;
            await flush();
            expect(events).toEqual(['show', 'hide', 'after-hide']);
        });

        it('emits neither hide nor after-hide when unmounted while open', async () => {
            const events: string[] = [];
            const { open, wrapper } = setup({ onHide: () => events.push('hide'), onAfterHide: () => events.push('after-hide') });
            await open();
            wrapper.unmount();
            await flush();
            expect(events).toEqual([]);
        });

        it('closes only the top one of two open modal dialogs on Escape', async () => {
            const below = setup({ header: 'Below' });
            const above = setup({ header: 'Above' });
            await below.open();
            await above.open();
            document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
            await flush();
            expect(above.visible.value).toBe(false);
            expect(below.visible.value).toBe(true);
        });

        it('lets closeButtonProps and maximizeButtonProps override the default label', async () => {
            const { open, header } = setup({ maximizable: true, closeButtonProps: { 'aria-label': 'Dismiss' }, maximizeButtonProps: { 'aria-label': 'Grow' } });
            await open();
            expect(header()!.querySelector('[data-slot=dialog-close]')?.getAttribute('aria-label')).toBe('Dismiss');
            expect(header()!.querySelector('[data-slot=dialog-maximize]')?.getAttribute('aria-label')).toBe('Grow');
        });
    });
});
