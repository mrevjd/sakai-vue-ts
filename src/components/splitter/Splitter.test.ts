import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { tracked, unmountTracked } from '@/test/tracked';
import { Splitter, SplitterPanel } from '.';

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    document.body.innerHTML = '';
});

interface PanelSpec {
    size?: number;
    minSize?: number;
}

function mountSplitter(panels: PanelSpec[], splitterProps: Record<string, unknown> = {}) {
    const Harness = defineComponent({
        components: { Splitter, SplitterPanel },
        setup: () => ({ panels, splitterProps }),
        template: `
            <Splitter ref="splitter" v-bind="splitterProps">
                <SplitterPanel v-for="(p, i) in panels" :key="i" :size="p.size" :min-size="p.minSize">Panel {{ i + 1 }}</SplitterPanel>
            </Splitter>`
    });
    const wrapper = tracked(mount(Harness, { attachTo: document.body }));
    const root = () => wrapper.get<HTMLElement>('[data-slot=splitter]').element;
    const panelEls = () => wrapper.findAll<HTMLElement>('[data-slot=splitter-panel]').map((p) => p.element);
    const gutters = () => wrapper.findAll<HTMLElement>('[data-slot=splitter-gutter]').map((g) => g.element);
    const handles = () => wrapper.findAll<HTMLElement>('[role=separator]').map((h) => h.element);
    const splitter = wrapper.findComponent(Splitter);
    return { wrapper, splitter, root, panelEls, gutters, handles };
}

// jsdom has no layout: the container's content size and each panel's outer size are set by hand.
function layout(root: HTMLElement, panels: HTMLElement[], sizes: number[], container: number, axis: 'width' | 'height' = 'width') {
    const prop = axis === 'width' ? 'offsetWidth' : 'offsetHeight';
    Object.defineProperty(root, prop, { configurable: true, value: container });
    panels.forEach((panel, i) => Object.defineProperty(panel, prop, { configurable: true, value: sizes[i] }));
}

function key(target: HTMLElement, type: 'keydown' | 'keyup', code: string): KeyboardEvent {
    target.focus();
    const event = new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

function mouse(target: EventTarget, type: string, pageX: number, pageY = 0): void {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, { pageX: { value: pageX }, pageY: { value: pageY } });
    target.dispatchEvent(event);
}

describe('Splitter', () => {
    it('sets each panel flex-basis from its size less the gutters, and a separator between panels', async () => {
        const { panelEls, gutters, handles } = mountSplitter([{ size: 30, minSize: 10 }, { size: 70 }]);
        await nextTick();
        expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(30% - 4px)', 'calc(70% - 4px)']);
        expect(gutters()).toHaveLength(1);
        expect(gutters()[0]!.getAttribute('tabindex')).toBe('-1');
        expect(panelEls().map((p) => p.getAttribute('tabindex'))).toEqual(['-1', '-1']);
        const handle = handles()[0]!;
        expect(handle.getAttribute('tabindex')).toBe('0');
        expect(handle.getAttribute('aria-orientation')).toBe('horizontal');
        expect(handle.getAttribute('aria-valuenow')).toBe('30.0000');
        expect(handle.style.width).toBe('4px');
    });

    // B131: sizes are flex-bases, not shares of 100; PrimeVue keeps 15 and 50 and lets flex-grow spread the rest.
    it('keeps sizes that do not total 100 as given, without rescaling', () => {
        const { panelEls } = mountSplitter([{ size: 15 }, { size: 50 }], { layout: 'vertical' });
        expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(15% - 4px)', 'calc(50% - 4px)']);
    });

    it('splits evenly when no size is given and subtracts every gutter', () => {
        const { panelEls, handles } = mountSplitter([{}, {}, {}, {}], { gutterSize: 6, layout: 'vertical' });
        expect(panelEls().map((p) => p.style.flexBasis)).toEqual(Array(4).fill('calc(25% - 18px)'));
        expect(handles()).toHaveLength(3);
        expect(handles()[0]!.style.height).toBe('6px');
        expect(handles()[0]!.getAttribute('aria-orientation')).toBe('vertical');
    });

    describe('keyboard (B132)', () => {
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        });

        it('steps the gutter 5px every 40ms while an arrow key is held, starting 40ms after the keydown', async () => {
            const { root, panelEls, handles, splitter } = mountSplitter([{ size: 30 }, { size: 70 }]);
            layout(root(), panelEls(), [300, 696], 1000);
            const handle = handles()[0]!;
            expect(key(handle, 'keydown', 'ArrowRight').defaultPrevented).toBe(true);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(30% - 4px)');
            vi.advanceTimersByTime(40);
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(30.5% - 4px)', 'calc(69.1% - 4px)']);
            // Each tick re-measures the panels, so with fixed stub sizes every tick lands on the same step.
            layout(root(), panelEls(), [305, 691], 1000);
            vi.advanceTimersByTime(40);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(31% - 4px)');
            // The key's own auto-repeat does not start a second timer.
            key(handle, 'keydown', 'ArrowRight');
            layout(root(), panelEls(), [310, 686], 1000);
            vi.advanceTimersByTime(40);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(31.5% - 4px)');
            key(handle, 'keyup', 'ArrowRight');
            vi.advanceTimersByTime(400);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(31.5% - 4px)');
            await nextTick();
            expect(handle.getAttribute('aria-valuenow')).toBe('31.5000');
            expect(splitter.emitted('resizeend')).toHaveLength(1);
        });

        it('does nothing for a keydown released within 40ms', () => {
            const { root, panelEls, handles } = mountSplitter([{ size: 30 }, { size: 70 }]);
            layout(root(), panelEls(), [300, 696], 1000);
            key(handles()[0]!, 'keydown', 'ArrowLeft');
            key(handles()[0]!, 'keyup', 'ArrowLeft');
            vi.advanceTimersByTime(200);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(30% - 4px)');
        });

        it('moves a vertical gutter down with ArrowDown and up with ArrowUp, ignoring the other axis', () => {
            const { root, panelEls, handles } = mountSplitter([{ size: 50 }, { size: 50 }], { layout: 'vertical', step: 10 });
            layout(root(), panelEls(), [198, 198], 400, 'height');
            const handle = handles()[0]!;
            expect(key(handle, 'keydown', 'ArrowRight').defaultPrevented).toBe(true);
            vi.advanceTimersByTime(80);
            key(handle, 'keyup', 'ArrowRight');
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(50% - 4px)');
            key(handle, 'keydown', 'ArrowDown');
            vi.advanceTimersByTime(40);
            key(handle, 'keyup', 'ArrowDown');
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(52% - 4px)', 'calc(47% - 4px)']);
            key(handle, 'keydown', 'ArrowUp');
            vi.advanceTimersByTime(40);
            key(handle, 'keyup', 'ArrowUp');
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(47% - 4px)', 'calc(52% - 4px)']);
        });

        it('stops at a panel minSize', () => {
            const { root, panelEls, handles } = mountSplitter([{ size: 12, minSize: 10 }, { size: 88 }]);
            layout(root(), panelEls(), [100, 896], 1000);
            key(handles()[0]!, 'keydown', 'ArrowLeft');
            vi.advanceTimersByTime(40);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(10% - 4px)');
            key(handles()[0]!, 'keyup', 'ArrowLeft');
        });

        it('stops the repeat when unmounted with the key still held', () => {
            const { root, panelEls, handles, wrapper } = mountSplitter([{ size: 30 }, { size: 70 }]);
            layout(root(), panelEls(), [300, 696], 1000);
            key(handles()[0]!, 'keydown', 'ArrowRight');
            wrapper.unmount();
            expect(vi.getTimerCount()).toBe(0);
        });
    });

    describe('pointer drag', () => {
        it('resizes both panels by the pointer travel as a percentage of the container, clamped at minSize', async () => {
            const { root, panelEls, gutters, handles, splitter } = mountSplitter([{ size: 30, minSize: 10 }, { size: 70 }]);
            layout(root(), panelEls(), [300, 696], 1000);
            mouse(gutters()[0]!, 'mousedown', 302);
            await nextTick();
            expect(root().getAttribute('data-resizing')).toBe('true');
            mouse(document, 'mousemove', 402);
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(40% - 4px)', 'calc(59.6% - 4px)']);
            mouse(document, 'mousemove', -2000);
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(10% - 4px)', 'calc(90% - 4px)']);
            mouse(document, 'mouseup', -2000);
            await nextTick();
            expect(root().getAttribute('data-resizing')).toBeNull();
            expect(handles()[0]!.getAttribute('aria-valuenow')).toBe('10.0000');
            expect(splitter.emitted('resizestart')).toHaveLength(1);
            expect(splitter.emitted('resize')).toHaveLength(2);
            expect((splitter.emitted('resizeend')![0]![0] as { sizes: number[] }).sizes).toEqual([10, 90]);
            // Released: further moves do nothing.
            mouse(document, 'mousemove', 600);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(10% - 4px)');
        });

        it('removes its document listeners on mouseup and on unmount mid-drag', () => {
            const spy = spyListeners();
            const { root, panelEls, gutters, wrapper } = mountSplitter([{ size: 50 }, { size: 50 }]);
            layout(root(), panelEls(), [498, 498], 1000);
            mouse(gutters()[0]!, 'mousedown', 500);
            mouse(document, 'mouseup', 500);
            mouse(gutters()[0]!, 'mousedown', 500);
            wrapper.unmount();
            expect(spy.added(['mousemove', 'mouseup'], [document])).toHaveLength(4);
            expect(spy.leaked(['mousemove', 'mouseup', 'touchmove', 'touchend'], [document])).toEqual([]);
            spy.restore();
        });

        it('resizes with a touch drag read from changedTouches', () => {
            const { root, panelEls, gutters } = mountSplitter([{ size: 50 }, { size: 50 }], { layout: 'vertical' });
            layout(root(), panelEls(), [198, 198], 400, 'height');
            const touch = (target: EventTarget, type: string, pageY: number) => {
                const event = new Event(type, { bubbles: true, cancelable: true });
                Object.defineProperty(event, 'changedTouches', { value: [{ pageX: 0, pageY }] });
                target.dispatchEvent(event);
                return event;
            };
            expect(touch(gutters()[0]!, 'touchstart', 200).defaultPrevented).toBe(true);
            touch(gutters()[0]!, 'touchmove', 240);
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(59.5% - 4px)', 'calc(39.5% - 4px)']);
            touch(gutters()[0]!, 'touchend', 240);
            touch(gutters()[0]!, 'touchmove', 300);
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(59.5% - 4px)');
        });
    });

    describe('state', () => {
        it('saves the sizes under stateKey at the end of a resize and restores them on mount', async () => {
            const first = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
            layout(first.root(), first.panelEls(), [300, 696], 1000);
            mouse(first.gutters()[0]!, 'mousedown', 300);
            mouse(document, 'mousemove', 400);
            mouse(document, 'mouseup', 400);
            const saved = JSON.parse(sessionStorage.getItem('split')!) as number[];
            expect(saved[0]).toBe(40);
            expect(saved[1]).toBeCloseTo(59.6);
            first.wrapper.unmount();
            const second = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
            expect(second.panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(40% - 4px)', 'calc(59.6% - 4px)']);
        });

        it('uses localStorage when stateStorage is local, and resetState goes back to the declared sizes', async () => {
            localStorage.setItem('split', JSON.stringify([20, 80]));
            const { panelEls, splitter } = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split', stateStorage: 'local' });
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(20% - 4px)');
            localStorage.clear();
            (splitter.vm as unknown as { resetState(): void }).resetState();
            expect(panelEls()[0]!.style.flexBasis).toBe('calc(30% - 4px)');
        });
    });

    it('marks a panel holding a Splitter as nested, and the inner Splitter as borderless and growing', async () => {
        const Harness = defineComponent({
            components: { Splitter, SplitterPanel },
            template: `
                <Splitter>
                    <SplitterPanel :size="30">Panel 1</SplitterPanel>
                    <SplitterPanel :size="70">
                        <Splitter layout="vertical">
                            <SplitterPanel :size="15">Panel 2</SplitterPanel>
                            <SplitterPanel :size="50">Panel 3</SplitterPanel>
                        </Splitter>
                    </SplitterPanel>
                </Splitter>`
        });
        const wrapper = tracked(mount(Harness, { attachTo: document.body }));
        await nextTick();
        const [outer, inner] = wrapper.findAll('[data-slot=splitter]');
        expect(outer!.attributes('data-nested')).toBeUndefined();
        expect(inner!.attributes('data-nested')).toBe('true');
        expect(inner!.classes()).toEqual(expect.arrayContaining(['grow', 'min-h-0', 'min-w-0', 'border-0']));
        const panels = wrapper.findAll<HTMLElement>('[data-slot=splitter-panel]');
        expect(panels.map((p) => p.attributes('data-nested'))).toEqual([undefined, 'true', undefined, undefined]);
        expect(panels.map((p) => p.element.style.flexBasis)).toEqual(['calc(30% - 4px)', 'calc(70% - 4px)', 'calc(15% - 4px)', 'calc(50% - 4px)']);
    });
});
