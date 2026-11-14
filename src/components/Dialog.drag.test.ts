import { afterEach, describe, expect, it } from 'vitest';
import { flush, mouse, resetDialogDom, setupDialog as setup } from '@/test/dialog';
import { spyListeners } from '@/test/listeners';
import { unmountTracked } from '@/test/tracked';

afterEach(resetDialogDom);

describe('Dialog', () => {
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
});
