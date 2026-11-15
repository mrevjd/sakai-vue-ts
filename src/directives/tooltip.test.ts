import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, withDirectives, type Ref } from 'vue';
import { spyListeners } from '@/test/listeners';
import { withoutTouch } from '@/test/touch';
import { tracked, unmountTracked } from '@/test/tracked';
import { vTooltip, type TooltipValue } from './tooltip';

// jsdom has no layout. The host is a 100 by 30 box at (200, 100) unless a test moves it; a tooltip is 80 by 20 and
// reports the left and top its inline style was given. The viewport is jsdom's 1024 by 768.
let hostRect = { left: 200, top: 100, width: 100, height: 30 };
const TIP = { width: 80, height: 20 };

function isTooltip(element: Element): boolean {
    return element.getAttribute('role') === 'tooltip';
}

beforeEach(() => {
    vi.useFakeTimers();
    hostRect = { left: 200, top: 100, width: 100, height: 30 };
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        if (isTooltip(this)) return TIP.width;
        return this.hasAttribute('data-pd-tooltip') ? hostRect.width : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        if (isTooltip(this)) return TIP.height;
        return this.hasAttribute('data-pd-tooltip') ? hostRect.height : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const rect = isTooltip(this) ? { left: parseFloat(this.style.left) || 0, top: parseFloat(this.style.top) || 0, ...TIP } : this.hasAttribute('data-pd-tooltip') ? hostRect : { left: 0, top: 0, width: 0, height: 0 };
        return { ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) } as DOMRect;
    });
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const tooltip = () => document.querySelector<HTMLElement>('[role=tooltip]');

function setup(value: TooltipValue | Ref<TooltipValue>, modifiers: Record<string, boolean> = {}, arg?: unknown) {
    const binding = ref(value) as Ref<TooltipValue>;
    const Host = defineComponent({
        // The scroller is not the root, where Vue Test Utils binds listeners of its own.
        setup: () => () => h('div', [h('div', { 'data-testid': 'scroller', style: 'overflow: auto' }, [withDirectives(h('button', { type: 'button', 'data-testid': 'host' }, 'Save'), [[vTooltip, binding.value, arg as string, modifiers]])])])
    });
    const wrapper = tracked(mount(Host, { attachTo: document.body }));
    const host = () => document.querySelector<HTMLElement>('[data-testid=host]')!;
    return { wrapper, host, binding, scroller: () => document.querySelector<HTMLElement>('[data-testid=scroller]')! };
}

const enter = (element: HTMLElement) => element.dispatchEvent(new MouseEvent('mouseenter'));
const leave = (element: HTMLElement, relatedTarget: EventTarget | null = null) => element.dispatchEvent(new MouseEvent('mouseleave', { relatedTarget }));

async function hoverShown(element: HTMLElement): Promise<void> {
    enter(element);
    await vi.advanceTimersByTimeAsync(0);
}

describe('vTooltip', () => {
    describe('position (B49)', () => {
        it('opens to the right of the element, centred on it vertically', async () => {
            const { host } = setup('Click to proceed');
            await hoverShown(host());
            expect(tooltip()?.textContent).toBe('Click to proceed');
            expect(tooltip()!.getAttribute('data-p-position')).toBe('right');
            expect(tooltip()!.style.left).toBe('300px');
            expect(tooltip()!.style.top).toBe('105px');
        });

        it('falls back to the left when the right side has no room, then above, then below', async () => {
            hostRect = { left: 950, top: 100, width: 60, height: 30 };
            const nearRight = setup('Near the right edge');
            await hoverShown(nearRight.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('left');
            expect(tooltip()!.style.left).toBe('870px');
            unmountTracked();

            hostRect = { left: 0, top: 100, width: 1000, height: 30 };
            const wide = setup('Wide element');
            await hoverShown(wide.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('top');
            unmountTracked();

            hostRect = { left: 0, top: 0, width: 1000, height: 30 };
            const wideAtTop = setup('Wide element at the top');
            await hoverShown(wideAtTop.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('bottom');
        });

        it('opens on the side a modifier names', async () => {
            const top = setup('Above', { top: true });
            await hoverShown(top.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('top');
            expect(tooltip()!.style.top).toBe('80px');
            expect(tooltip()!.style.left).toBe('210px');
            unmountTracked();

            const bottom = setup('Below', { bottom: true });
            await hoverShown(bottom.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('bottom');
            expect(tooltip()!.style.top).toBe('130px');
            unmountTracked();

            const left = setup('Left', { left: true });
            await hoverShown(left.host());
            expect(tooltip()!.getAttribute('data-p-position')).toBe('left');
            expect(tooltip()!.style.left).toBe('120px');
        });

        it('takes the position and event from an object argument', async () => {
            const { host } = setup('From the argument', {}, { position: 'bottom', event: 'focus' });
            host().dispatchEvent(new FocusEvent('focus'));
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()!.getAttribute('data-p-position')).toBe('bottom');
        });
    });

    describe('delay (B50)', () => {
        it('shows with no delay by default', async () => {
            const { host } = setup('Now');
            enter(host());
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).not.toBeNull();
        });

        it('waits for showDelay and hideDelay from an object value', async () => {
            const { host } = setup({ value: 'Later', showDelay: 300, hideDelay: 100 });
            enter(host());
            await vi.advanceTimersByTimeAsync(299);
            expect(tooltip()).toBeNull();
            await vi.advanceTimersByTimeAsync(1);
            expect(tooltip()).not.toBeNull();
            leave(host());
            await vi.advanceTimersByTimeAsync(99);
            expect(tooltip()).not.toBeNull();
            await vi.advanceTimersByTimeAsync(1);
            expect(tooltip()).toBeNull();
        });

        it('does not show when the pointer leaves before the delay is over', async () => {
            const { host } = setup({ value: 'Never', showDelay: 300 });
            enter(host());
            await vi.advanceTimersByTimeAsync(100);
            leave(host());
            await vi.advanceTimersByTimeAsync(500);
            expect(tooltip()).toBeNull();
        });
    });

    describe('hover only (B51)', () => {
        it('does not open on keyboard focus', async () => {
            const { host } = setup('Your username');
            host().focus();
            host().dispatchEvent(new FocusEvent('focus'));
            await vi.advanceTimersByTimeAsync(500);
            expect(tooltip()).toBeNull();
        });

        it('hides on mouse leave, on a click and on Escape', async () => {
            const { host } = setup('Hover me');
            await hoverShown(host());
            leave(host());
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();

            await hoverShown(host());
            host().click();
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();

            await hoverShown(host());
            host().dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();
        });

        it('opens on focus and closes on blur with the focus modifier, and not on hover', async () => {
            const { host } = setup('Focus me', { focus: true });
            enter(host());
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();
            host().dispatchEvent(new FocusEvent('focus'));
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).not.toBeNull();
            host().dispatchEvent(new FocusEvent('blur'));
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();
        });
    });

    describe('content and options', () => {
        it('shows the value as text by default, so markup is not parsed', async () => {
            const { host } = setup('<strong>bold</strong>');
            await hoverShown(host());
            expect(tooltip()!.textContent).toBe('<strong>bold</strong>');
            expect(tooltip()!.querySelector('strong')).toBeNull();
        });

        it('renders sanitised markup when escape is false', async () => {
            const { host } = setup({ value: '<strong>bold</strong><img src="x" onerror="alert(1)"><script>alert(2)</script>', escape: false });
            await hoverShown(host());
            expect(tooltip()!.querySelector('strong')?.textContent).toBe('bold');
            expect(tooltip()!.querySelector('script')).toBeNull();
            expect(tooltip()!.querySelector('img')?.hasAttribute('onerror')).toBe(false);
        });

        // Tooltip markup is the developer's, and PrimeVue writes it raw, so its classes and ordinary styles stay;
        // only the editor's user content gets the strict Quill profile.
        it('keeps classes and ordinary styles in markup when escape is false', async () => {
            const { host } = setup({ value: '<span class="text-red-500" style="font-weight:600">Warn</span>', escape: false });
            await hoverShown(host());
            const span = tooltip()!.querySelector('span:not([data-slot])')!;
            expect(span.textContent).toBe('Warn');
            expect(span.getAttribute('class')).toBe('text-red-500');
            expect(span.getAttribute('style')).toBe('font-weight:600');
        });

        it('still strips scripts, event handlers, iframes and javascript: links when escape is false', async () => {
            const value = '<img src="x" onerror="alert(1)"><script>alert(2)</script><iframe src="https://evil.example"></iframe><a href="javascript:alert(3)">x</a>';
            const { host } = setup({ value, escape: false });
            await hoverShown(host());
            expect(tooltip()!.querySelector('script, iframe')).toBeNull();
            expect(tooltip()!.querySelector('img')?.hasAttribute('onerror')).toBe(false);
            expect(tooltip()!.querySelector('a')?.getAttribute('href') ?? '').not.toContain('javascript:');
            expect(tooltip()!.innerHTML).not.toContain('alert(');
        });

        it('shows nothing when disabled, or for an empty value', async () => {
            const disabled = setup({ value: 'Off', disabled: true });
            await hoverShown(disabled.host());
            expect(tooltip()).toBeNull();
            unmountTracked();

            const blank = setup({ value: '   ' });
            await hoverShown(blank.host());
            expect(tooltip()).toBeNull();
            unmountTracked();

            const none = setup(undefined);
            await hoverShown(none.host());
            expect(tooltip()).toBeNull();
        });

        it('uses the class and id options, stacks above other overlays and describes the element while shown', async () => {
            const { host } = setup({ value: 'Styled', class: 'custom-tip', id: 'tip-id' });
            await hoverShown(host());
            expect(tooltip()!.classList.contains('custom-tip')).toBe(true);
            expect(tooltip()!.id).toBe('tip-id');
            expect(Number(tooltip()!.style.zIndex)).toBeGreaterThan(1100);
            expect(host().getAttribute('aria-describedby')).toBe('tip-id');
            leave(host());
            await vi.advanceTimersByTimeAsync(0);
            expect(host().hasAttribute('aria-describedby')).toBe(false);
        });

        it('shows the new text after the value changes', async () => {
            const { host, binding } = setup('First');
            binding.value = 'Second';
            await nextTick();
            await hoverShown(host());
            expect(tooltip()!.textContent).toBe('Second');
        });

        it('stays open while the pointer moves onto it when autoHide is false, and hides on leaving it', async () => {
            const { host } = setup({ value: 'Sticky', autoHide: false });
            await hoverShown(host());
            leave(host(), tooltip());
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).not.toBeNull();
            tooltip()!.dispatchEvent(new MouseEvent('mouseleave'));
            await vi.advanceTimersByTimeAsync(0);
            expect(tooltip()).toBeNull();
        });

        it('removes an open tooltip when the binding updates', async () => {
            const { host, binding } = setup('Before');
            await hoverShown(host());
            expect(tooltip()).not.toBeNull();
            binding.value = 'After';
            await nextTick();
            expect(tooltip()).toBeNull();
        });

        it('fits the tooltip to its content unless fitContent is false', async () => {
            const fitted = setup('Fitted');
            await hoverShown(fitted.host());
            expect(tooltip()!.style.width).toBe('fit-content');
            unmountTracked();

            const free = setup({ value: 'Free', fitContent: false });
            await hoverShown(free.host());
            expect(tooltip()!.style.width).toBe('');
        });

        it('places the arrow at the middle of the side facing the element, or under its centre above and below', async () => {
            const right = setup('Right');
            await hoverShown(right.host());
            let arrow = tooltip()!.querySelector<HTMLElement>('[data-slot=tooltip-arrow]')!;
            expect([arrow.style.top, arrow.style.left, arrow.style.right, arrow.style.bottom]).toEqual(['50%', '0px', '', '']);
            unmountTracked();

            const left = setup('Left', { left: true });
            await hoverShown(left.host());
            arrow = tooltip()!.querySelector<HTMLElement>('[data-slot=tooltip-arrow]')!;
            expect([arrow.style.top, arrow.style.left, arrow.style.right, arrow.style.bottom]).toEqual(['50%', '', '0px', '']);
            unmountTracked();

            // Host centre at 250, tooltip left edge at 210: 40px in.
            const top = setup('Top', { top: true });
            await hoverShown(top.host());
            arrow = tooltip()!.querySelector<HTMLElement>('[data-slot=tooltip-arrow]')!;
            expect([arrow.style.top, arrow.style.left, arrow.style.right, arrow.style.bottom]).toEqual(['', '40px', '', '0px']);
            unmountTracked();

            const bottom = setup('Bottom', { bottom: true });
            await hoverShown(bottom.host());
            arrow = tooltip()!.querySelector<HTMLElement>('[data-slot=tooltip-arrow]')!;
            expect([arrow.style.top, arrow.style.left, arrow.style.right, arrow.style.bottom]).toEqual(['0px', '40px', '', '']);
        });

        it('waits for hideDelay after a click and after Escape', async () => {
            const { host } = setup({ value: 'Slow', hideDelay: 100 });
            await hoverShown(host());
            host().click();
            await vi.advanceTimersByTimeAsync(99);
            expect(tooltip()).not.toBeNull();
            await vi.advanceTimersByTimeAsync(1);
            expect(tooltip()).toBeNull();

            await hoverShown(host());
            host().dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
            await vi.advanceTimersByTimeAsync(99);
            expect(tooltip()).not.toBeNull();
            await vi.advanceTimersByTimeAsync(1);
            expect(tooltip()).toBeNull();
        });
    });

    describe('closing on page changes', () => {
        it('hides when a scrollable ancestor scrolls and when the window resizes on a device without touch', async () => {
            const { host, scroller } = setup('Scroll');
            await hoverShown(host());
            scroller().dispatchEvent(new Event('scroll'));
            expect(tooltip()).toBeNull();

            await hoverShown(host());
            await withoutTouch(() => window.dispatchEvent(new Event('resize')));
            expect(tooltip()).toBeNull();
        });

        it('removes the tooltip and its window and scroll listeners when the element unmounts', async () => {
            const listeners = spyListeners();
            try {
                const { host, scroller, wrapper } = setup('Gone');
                await hoverShown(host());
                const parent = scroller();
                wrapper.unmount();
                await vi.advanceTimersByTimeAsync(0);
                expect(tooltip()).toBeNull();
                // Window calls are recorded by both the window and EventTarget spies, so only presence is checked.
                expect(listeners.added(['resize'], [window]).length).toBeGreaterThan(0);
                expect(listeners.leaked(['resize'], [window])).toEqual([]);
                expect(listeners.added(['scroll'], [parent])).toHaveLength(1);
                expect(listeners.leaked(['scroll'], [parent])).toEqual([]);
            } finally {
                listeners.restore();
            }
        });
    });
});
