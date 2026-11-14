import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { closeConfirm, confirmState, requireConfirm, type ConfirmOptions } from '@/composables/useConfirm';
import { PopoverContent } from '@/components/ui/popover';
import { tracked, unmountTracked } from '@/test/tracked';
import ConfirmPopover from './ConfirmPopover.vue';

afterEach(() => {
    unmountTracked();
    closeConfirm();
    document.body.innerHTML = '';
});

// Reka's FocusScope focuses on the tick after mount and gives focus back on a timeout after unmount.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const flush = async () => {
    await settle();
    await settle();
};

const popover = () => document.querySelector<HTMLElement>('[data-slot=confirm-popover]');
const acceptButton = () => document.querySelector<HTMLElement>('[data-testid=confirm-accept]');
const rejectButton = () => document.querySelector<HTMLElement>('[data-testid=confirm-reject]');

// A browser click from the mouse: pointer down, mouse down, focus moving to a focusable target, then click.
function clickLikeAUser(element: HTMLElement): void {
    element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    if (element.tabIndex >= 0) element.focus();
    element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' }));
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
    element.click();
}

function key(element: Element, code: string, keyValue = code): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { code, key: keyValue, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event;
}

async function openOn(options: Partial<ConfirmOptions> = {}, slots: Record<string, (props: Record<string, unknown>) => unknown> = {}, props: Record<string, unknown> = {}) {
    const target = document.createElement('button');
    target.textContent = 'Confirm';
    document.body.appendChild(target);
    const outside = document.createElement('input');
    outside.setAttribute('aria-label', 'Elsewhere');
    document.body.appendChild(outside);
    const callbacks = { accept: vi.fn(), reject: vi.fn(), onHide: vi.fn(), onShow: vi.fn() };
    const all: ConfirmOptions = { target, message: 'Are you sure you want to proceed?', acceptLabel: 'Save', rejectLabel: 'Cancel', ...callbacks, ...options };
    // The original's button asks again on every click, so a click on it while the popup is open re-requires.
    target.addEventListener('click', () => requireConfirm({ ...all }));
    const wrapper = tracked(mount(ConfirmPopover, { props, slots: slots as never, attachTo: document.body }));
    target.focus();
    requireConfirm(all);
    await flush();
    return { target, outside, wrapper, ...callbacks };
}

describe('ConfirmPopover', () => {
    describe('hiding without rejecting (B46)', () => {
        it('hides on a click outside, calling onHide but neither reject nor accept', async () => {
            const { outside, accept, reject, onHide } = await openOn();
            expect(popover()).not.toBeNull();
            clickLikeAUser(outside);
            await flush();
            expect(confirmState.visible).toBe(false);
            expect(popover()).toBeNull();
            expect(onHide).toHaveBeenCalledTimes(1);
            expect(reject).not.toHaveBeenCalled();
            expect(accept).not.toHaveBeenCalled();
        });

        it('leaves focus on the element an outside click focused', async () => {
            const { outside } = await openOn();
            clickLikeAUser(outside);
            await flush();
            expect(document.activeElement).toBe(outside);
        });

        it('hides on Escape inside the popup, calling no callback, and gives focus back to the target', async () => {
            const { target, accept, reject, onHide } = await openOn();
            key(document.activeElement!, 'Escape');
            await flush();
            expect(confirmState.visible).toBe(false);
            expect(reject).not.toHaveBeenCalled();
            expect(accept).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
            expect(document.activeElement).toBe(target);
        });

        it('stays open when its target is clicked again, without rejecting', async () => {
            const { target, reject, onHide } = await openOn();
            clickLikeAUser(target);
            await flush();
            expect(confirmState.visible).toBe(true);
            expect(popover()).not.toBeNull();
            expect(reject).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
        });

        it('stays open when the popup itself is clicked', async () => {
            const { reject } = await openOn();
            clickLikeAUser(popover()!.querySelector('span')!);
            await flush();
            expect(confirmState.visible).toBe(true);
            expect(reject).not.toHaveBeenCalled();
        });
    });

    describe('focus and keys (B47)', () => {
        it('focuses the accept button on opening', async () => {
            await openOn();
            expect(document.activeElement).toBe(acceptButton());
        });

        it('focuses the reject button when defaultFocus is reject', async () => {
            await openOn({ defaultFocus: 'reject' });
            expect(document.activeElement).toBe(rejectButton());
        });

        it('accepts on Enter on the focused accept button and gives focus back to the target', async () => {
            const { target, accept, reject } = await openOn();
            const event = key(document.activeElement!, 'Enter');
            expect(event.defaultPrevented).toBe(true);
            await flush();
            expect(accept).toHaveBeenCalledTimes(1);
            expect(reject).not.toHaveBeenCalled();
            expect(confirmState.visible).toBe(false);
            expect(document.activeElement).toBe(target);
        });

        it('rejects on Space on the focused reject button', async () => {
            const { target, accept, reject } = await openOn({ defaultFocus: 'reject' });
            key(document.activeElement!, 'Space', ' ');
            await flush();
            expect(reject).toHaveBeenCalledTimes(1);
            expect(accept).not.toHaveBeenCalled();
            expect(document.activeElement).toBe(target);
        });

        it('gives focus back to the target after a click on accept', async () => {
            const { target, accept } = await openOn();
            acceptButton()!.click();
            await flush();
            expect(accept).toHaveBeenCalledTimes(1);
            expect(document.activeElement).toBe(target);
        });
    });

    describe('options and slots', () => {
        it('calls onShow when it opens', async () => {
            const { onShow } = await openOn();
            expect(onShow).toHaveBeenCalledTimes(1);
        });

        it('labels the buttons from acceptProps and rejectProps, binds them, and renders accept and reject icons', async () => {
            const AcceptIcon = { render: () => h('svg', { 'data-testid': 'accept-icon' }) };
            const RejectIcon = { render: () => h('svg', { 'data-testid': 'reject-icon' }) };
            await openOn({
                acceptLabel: undefined,
                rejectLabel: undefined,
                acceptProps: { label: 'Go', title: 'Go now' },
                rejectProps: { label: 'Stop', variant: 'ghost' },
                acceptIcon: AcceptIcon,
                rejectIcon: RejectIcon,
                acceptClass: 'accept-class',
                rejectClass: 'reject-class'
            });
            expect(acceptButton()!.textContent).toContain('Go');
            expect(acceptButton()!.getAttribute('title')).toBe('Go now');
            expect(acceptButton()!.classList.contains('accept-class')).toBe(true);
            expect(acceptButton()!.querySelector('[data-testid=accept-icon]')).not.toBeNull();
            expect(rejectButton()!.textContent).toContain('Stop');
            expect(rejectButton()!.getAttribute('data-variant')).toBe('ghost');
            expect(rejectButton()!.classList.contains('reject-class')).toBe(true);
            expect(rejectButton()!.querySelector('[data-testid=reject-icon]')).not.toBeNull();
        });

        it('renders the message slot with the confirmation in place of the icon and message', async () => {
            await openOn({}, { message: ({ message }) => h('b', { 'data-testid': 'custom-message' }, (message as ConfirmOptions).message) });
            expect(popover()!.querySelector('[data-testid=custom-message]')?.textContent).toBe('Are you sure you want to proceed?');
        });

        it('shows only confirmations of its group', async () => {
            const { target } = await openOn({}, {}, { group: 'other' });
            expect(popover()).toBeNull();
            requireConfirm({ target, message: 'Grouped', group: 'other' });
            await flush();
            expect(popover()?.textContent).toContain('Grouped');
        });

        it('gives the container slot the confirmation and the accept and reject callbacks', async () => {
            let payload: Record<string, unknown> = {};
            const { accept } = await openOn(
                {},
                {
                    container: (props) => {
                        payload = props;
                        return h('div', { 'data-testid': 'custom' }, 'Custom');
                    }
                }
            );
            expect(popover()!.querySelector('[data-testid=custom]')).not.toBeNull();
            expect(Object.keys(payload).sort()).toEqual(['acceptCallback', 'message', 'rejectCallback']);
            expect((payload.message as ConfirmOptions).message).toBe('Are you sure you want to proceed?');
            (payload.acceptCallback as () => void)();
            expect(accept).toHaveBeenCalledTimes(1);
        });
    });

    describe('fix round 1', () => {
        it('opens left-aligned under the target', async () => {
            // The alignment asked of Reka's Popper: jsdom has no viewport size, so the placement Reka settles on is not meaningful.
            const { wrapper } = await openOn();
            expect(wrapper.findComponent(PopoverContent).props('align')).toBe('start');
        });

        it('right-aligns to the target when a left-aligned popup would pass the viewport edge', async () => {
            const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
                return this.getAttribute('data-slot') === 'confirm-popover' ? 288 : 0;
            });
            const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
                const left = this.textContent === 'Confirm' && this.tagName === 'BUTTON' ? 900 : 0;
                return { left, top: 100, width: 80, height: 30, right: left + 80, bottom: 130, x: left, y: 100, toJSON: () => ({}) } as DOMRect;
            });
            try {
                const { wrapper } = await openOn();
                await flush();
                expect(wrapper.findComponent(PopoverContent).props('align')).toBe('end');
            } finally {
                width.mockRestore();
                rect.mockRestore();
            }
        });

        it('is an alertdialog marked aria-modal, described by its message and not labelled by a missing trigger', async () => {
            await openOn();
            const element = popover()!;
            expect(element.getAttribute('role')).toBe('alertdialog');
            expect(element.getAttribute('aria-modal')).toBe('true');
            const labelledBy = element.getAttribute('aria-labelledby');
            expect(labelledBy === null || document.getElementById(labelledBy) !== null).toBe(true);
            expect(document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Are you sure you want to proceed?');
        });

        it('stays open when a click elsewhere opens a new confirmation in the same task', async () => {
            await openOn();
            const other = document.createElement('button');
            other.textContent = 'Other';
            document.body.appendChild(other);
            other.addEventListener('click', () => requireConfirm({ target: other, message: 'Second question' }));
            other.click();
            await flush();
            expect(confirmState.visible).toBe(true);
            expect(popover()?.textContent).toContain('Second question');
        });
    });
});
