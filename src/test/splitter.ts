import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { Splitter, SplitterPanel } from '@/components/splitter';
import { tracked } from './tracked';

// Shared by the Splitter test files: a Splitter of plain panels, and the hand-set geometry and events jsdom lacks.
export interface PanelSpec {
    size?: number;
    minSize?: number;
}

export interface MountedSplitter {
    wrapper: VueWrapper;
    splitter: VueWrapper;
    root(): HTMLElement;
    panelEls(): HTMLElement[];
    gutters(): HTMLElement[];
    handles(): HTMLElement[];
}

export function mountSplitter(panels: PanelSpec[], splitterProps: Record<string, unknown> = {}): MountedSplitter {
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
export function layout(root: HTMLElement, panels: HTMLElement[], sizes: number[], container: number, axis: 'width' | 'height' = 'width') {
    const prop = axis === 'width' ? 'offsetWidth' : 'offsetHeight';
    Object.defineProperty(root, prop, { configurable: true, value: container });
    panels.forEach((panel, i) => Object.defineProperty(panel, prop, { configurable: true, value: sizes[i] }));
}

export function key(target: HTMLElement, type: 'keydown' | 'keyup', code: string): KeyboardEvent {
    target.focus();
    const event = new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

// pageX and pageY are set on the event itself, so each test states the exact pointer position the Splitter reads.
export function mouse(target: EventTarget, type: string, pageX: number, pageY = 0): MouseEvent {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, { pageX: { value: pageX }, pageY: { value: pageY } });
    target.dispatchEvent(event);
    return event;
}

// jsdom has no Touch constructor, so a touch is a plain event carrying the one changedTouches entry the Splitter reads.
export function touch(target: EventTarget, type: string, pageX: number, pageY: number): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'changedTouches', { value: [{ pageX, pageY }] });
    target.dispatchEvent(event);
    return event;
}
