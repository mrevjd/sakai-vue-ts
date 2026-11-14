import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import Dialog from './Dialog.vue';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
    document.head.querySelectorAll('style[data-dialog-breakpoints]').forEach((style) => style.remove());
    document.body.removeAttribute('style');
});

// Reka's FocusScope focuses on the tick after mount and gives focus back on a timeout after unmount.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const flush = async () => {
    await settle();
    await settle();
};

type Slots = Record<string, (props: Record<string, unknown>) => unknown>;

function setup(props: Record<string, unknown> = {}, slots: Slots = {}) {
    const visible = ref(false);
    const opener = document.createElement('button');
    opener.textContent = 'Show';
    document.body.appendChild(opener);
    const Host = defineComponent({
        setup: () => () => h(Dialog, { header: 'Dialog', modal: true, ...props, visible: visible.value, 'onUpdate:visible': (value: boolean) => (visible.value = value) }, slots)
    });
    const wrapper = tracked(mount(Host, { attachTo: document.body }));
    async function open(): Promise<void> {
        opener.focus();
        visible.value = true;
        await flush();
    }
    const content = () => document.querySelector<HTMLElement>('[data-slot=dialog-content]');
    const overlay = () => document.querySelector<HTMLElement>('[data-slot=dialog-overlay]');
    const header = () => document.querySelector<HTMLElement>('[data-slot=dialog-header]');
    const closeButton = () => document.querySelector<HTMLElement>('[data-slot=dialog-header-actions] [aria-label=Close]');
    const maximizeButton = () => document.querySelector<HTMLElement>('[data-slot=dialog-header-actions] [data-slot=dialog-maximize]');
    const dialog = () => wrapper.findComponent(Dialog);
    return { wrapper, visible, open, opener, content, overlay, header, closeButton, maximizeButton, dialog };
}

// The page is locked by Reka's inline overflow under a modal dialog, or by the class a non-modal blocking one adds.
const pageLocked = () => document.body.classList.contains('p-overflow-hidden') || document.body.style.overflow === 'hidden';

const pointer = (type: string, init: PointerEventInit = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse', ...init });
const mouse = (type: string, init: MouseEventInit = {}) => new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
const footerSave = { footer: () => h('button', { type: 'button' }, 'Save') };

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

    describe('dragging the header (B44)', () => {
        // jsdom has no layout: the dialog reports a 300 by 200 box at (400, 250) until it is given a left or top.
        function layOut(element: HTMLElement): void {
            Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 300 });
            Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 200 });
            element.getBoundingClientRect = () => {
                const left = element.style.left ? parseFloat(element.style.left) : 400;
                const top = element.style.top ? parseFloat(element.style.top) : 250;
                return { left, top, width: 300, height: 200, right: left + 300, bottom: top + 200, x: left, y: top, toJSON: () => ({}) };
            };
        }

        async function openLaidOut(props: Record<string, unknown> = {}) {
            const context = setup(props);
            await context.open();
            layOut(context.content()!);
            return context;
        }

        it('moves the dialog by the pointer delta and emits dragstart and dragend', async () => {
            const { header, content, dialog } = await openLaidOut();
            header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            expect(dialog().emitted('dragstart')).toHaveLength(1);
            expect(document.body.getAttribute('data-p-unselectable-text')).toBe('true');
            expect(document.body.style.userSelect).toBe('none');
            document.dispatchEvent(mouse('mousemove', { clientX: 520, clientY: 330 }));
            expect(content()!.style.position).toBe('fixed');
            expect(content()!.style.left).toBe('420px');
            expect(content()!.style.top).toBe('280px');
            document.dispatchEvent(mouse('mousemove', { clientX: 510, clientY: 310 }));
            expect(content()!.style.left).toBe('410px');
            expect(content()!.style.top).toBe('260px');
            document.dispatchEvent(mouse('mouseup', { clientX: 510, clientY: 310 }));
            expect(dialog().emitted('dragend')).toHaveLength(1);
            expect(document.body.hasAttribute('data-p-unselectable-text')).toBe(false);
            expect(document.body.style.userSelect).toBe('');
            document.dispatchEvent(mouse('mousemove', { clientX: 600, clientY: 400 }));
            expect(content()!.style.left).toBe('410px');
        });

        it('keeps the dialog inside the viewport and right of minX and below minY', async () => {
            const { header, content } = await openLaidOut({ minX: 100, minY: 100 });
            header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            document.dispatchEvent(mouse('mousemove', { clientX: 510, clientY: 310 }));
            expect(content()!.style.left).toBe('410px');
            expect(content()!.style.top).toBe('260px');
            // 410 + 400 + 300 passes the 1024px wide jsdom viewport; 260 - 200 is above minY.
            document.dispatchEvent(mouse('mousemove', { clientX: 910, clientY: 110 }));
            expect(content()!.style.left).toBe('410px');
            expect(content()!.style.top).toBe('260px');
            // The axis that stays in bounds still moves.
            document.dispatchEvent(mouse('mousemove', { clientX: 510, clientY: 330 }));
            expect(content()!.style.left).toBe('410px');
            expect(content()!.style.top).toBe('280px');
        });

        it('moves past the viewport when keepInViewport is false', async () => {
            const { header, content } = await openLaidOut({ keepInViewport: false });
            header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            document.dispatchEvent(mouse('mousemove', { clientX: 1000, clientY: 0 }));
            expect(content()!.style.left).toBe('900px');
            expect(content()!.style.top).toBe('-50px');
        });

        it('does not drag when draggable is false, nor from the header buttons', async () => {
            const notDraggable = await openLaidOut({ draggable: false });
            notDraggable.header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            document.dispatchEvent(mouse('mousemove', { clientX: 520, clientY: 330 }));
            expect(notDraggable.content()!.style.left).toBe('');
            expect(notDraggable.dialog().emitted('dragstart')).toBeUndefined();
            unmountTracked();
            document.body.innerHTML = '';

            const draggable = await openLaidOut();
            draggable.closeButton()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            document.dispatchEvent(mouse('mousemove', { clientX: 520, clientY: 330 }));
            expect(draggable.content()!.style.left).toBe('');
            expect(draggable.dialog().emitted('dragstart')).toBeUndefined();
        });

        it('removes its document drag listeners once the dialog has closed', async () => {
            const listeners = spyListeners();
            try {
                const { open, visible } = setup();
                await open();
                visible.value = false;
                await flush();
                expect(listeners.added(['mousemove', 'mouseup'], [document]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['mousemove', 'mouseup'], [document])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });

        it('drops the bottom and right anchors of a positioned dialog once it is dragged', async () => {
            const { header, content } = await openLaidOut({ position: 'bottomright' });
            header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            document.dispatchEvent(mouse('mousemove', { clientX: 510, clientY: 310 }));
            expect(content()!.style.left).toBe('410px');
            expect(content()!.style.top).toBe('260px');
            expect(content()!.style.bottom).toBe('auto');
            expect(content()!.style.right).toBe('auto');
        });

        it('removes its drag listeners and the page text lock when unmounted in the middle of a drag', async () => {
            const listeners = spyListeners();
            try {
                const { header, wrapper } = await openLaidOut();
                header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
                wrapper.unmount();
                await flush();
                expect(listeners.added(['mousemove', 'mouseup'], [document]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['mousemove', 'mouseup'], [document])).toEqual([]);
                expect(document.body.hasAttribute('data-p-unselectable-text')).toBe(false);
                expect(document.body.style.userSelect).toBe('');
            } finally {
                listeners.restore();
            }
        });

        it('ends a drag with dragend, with no event, when the dialog closes in the middle of it', async () => {
            const { header, visible, dialog } = await openLaidOut();
            header()!.dispatchEvent(mouse('mousedown', { clientX: 500, clientY: 300 }));
            visible.value = false;
            await flush();
            expect(dialog().emitted('dragend')).toEqual([[undefined]]);
            expect(document.body.style.userSelect).toBe('');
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
