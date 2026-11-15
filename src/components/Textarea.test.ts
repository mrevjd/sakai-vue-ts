import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import Textarea from './Textarea.vue';
import { tracked, unmountTracked } from '@/test/tracked';

// jsdom has no layout: the observer the component builds on mount is captured so a test can fire it, and the
// element's scrollHeight and offsetParent are given values a browser would report.
let observerCallbacks: (() => void)[] = [];
let disconnects = 0;
class ResizeObserverProbe {
    constructor(callback: () => void) {
        observerCallbacks.push(callback);
    }
    observe(): void {
        // fired by hand through observerCallbacks
    }
    unobserve(): void {
        // nothing observed for real
    }
    disconnect(): void {
        disconnects++;
    }
}

function layout(el: HTMLElement, scroll: { height: number }, visible = true): void {
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => scroll.height });
    Object.defineProperty(el, 'offsetParent', { configurable: true, get: () => (visible ? document.body : null) });
}

// The setup file defines window.ResizeObserver writable but not configurable, so it is swapped by assignment.
const SetupResizeObserver = window.ResizeObserver;

beforeEach(() => {
    observerCallbacks = [];
    disconnects = 0;
    window.ResizeObserver = ResizeObserverProbe as unknown as typeof ResizeObserver;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback: FrameRequestCallback) => {
        callback(0);
        return 0;
    });
});

afterEach(() => {
    unmountTracked();
    window.ResizeObserver = SetupResizeObserver;
    vi.restoreAllMocks();
});

describe('Textarea', () => {
    it('keeps a fixed rows-tall box with its resize grip when autoResize is off', async () => {
        const wrapper = tracked(mount(Textarea, { props: { modelValue: '' }, attrs: { rows: '4' }, attachTo: document.body }));
        const el = wrapper.get<HTMLTextAreaElement>('[data-slot=textarea]').element;
        layout(el, { height: 400 });
        expect(el.getAttribute('rows')).toBe('4');
        // field-sizing: content ignores rows and grows with the text; fixed sizing is what makes rows the height.
        expect(el.className).toContain('field-sizing-fixed');
        expect(el.className).not.toContain('field-sizing-content');
        expect(el.className).not.toContain('resize-none');
        observerCallbacks.forEach((callback) => callback());
        await wrapper.get('textarea').setValue('a\nb\nc\nd\ne\nf');
        expect(el.style.height).toBe('');
        expect(observerCallbacks).toHaveLength(0);
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['a\nb\nc\nd\ne\nf']);
    });

    it('sizes an autoResize textarea to its content when first observed, without a grip', () => {
        const wrapper = tracked(mount(Textarea, { props: { modelValue: '', autoResize: true }, attrs: { rows: '3' }, attachTo: document.body }));
        const el = wrapper.get<HTMLTextAreaElement>('[data-slot=textarea]').element;
        layout(el, { height: 62 });
        expect(el.className).toContain('resize-none');
        expect(el.className).toContain('overflow-hidden');
        expect(observerCallbacks).toHaveLength(1);
        observerCallbacks[0]!();
        expect(el.style.height).toBe('62px');
    });

    it('grows on input and shrinks back when text is removed', async () => {
        const scroll = { height: 62 };
        const wrapper = tracked(mount(Textarea, { props: { modelValue: '', autoResize: true }, attrs: { rows: '3' }, attachTo: document.body }));
        const el = wrapper.get<HTMLTextAreaElement>('[data-slot=textarea]').element;
        layout(el, scroll);
        observerCallbacks[0]!();
        scroll.height = 122;
        await wrapper.get('textarea').setValue('a\nb\nc\nd\ne\nf');
        expect(el.style.height).toBe('122px');
        // A browser never reports scrollHeight below the box's own client height (the border-box height less its
        // 2px of border), so the content's 62px only shows once the height has been set back to auto.
        Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => (el.style.height === 'auto' ? 62 : parseInt(el.style.height, 10) - 2) });
        await wrapper.get('textarea').setValue('a');
        expect(el.style.height).toBe('62px');
    });

    it('resizes when the model changes from outside', async () => {
        const scroll = { height: 62 };
        const wrapper = tracked(mount(Textarea, { props: { modelValue: '', autoResize: true }, attrs: { rows: '3' }, attachTo: document.body }));
        const el = wrapper.get<HTMLTextAreaElement>('[data-slot=textarea]').element;
        layout(el, scroll);
        observerCallbacks[0]!();
        scroll.height = 142;
        await wrapper.setProps({ modelValue: 'one\ntwo\nthree\nfour\nfive\nsix\nseven' });
        await nextTick();
        expect(el.style.height).toBe('142px');
    });

    it('leaves a hidden textarea alone, as PrimeVue skips one with no offsetParent', async () => {
        const wrapper = tracked(mount(Textarea, { props: { modelValue: '', autoResize: true }, attachTo: document.body }));
        const el = wrapper.get<HTMLTextAreaElement>('[data-slot=textarea]').element;
        layout(el, { height: 90 }, false);
        observerCallbacks[0]!();
        await wrapper.get('textarea').setValue('text');
        expect(el.style.height).toBe('');
    });

    it('disconnects its observer on unmount', () => {
        const wrapper = mount(Textarea, { props: { modelValue: '', autoResize: true }, attachTo: document.body });
        wrapper.unmount();
        expect(disconnects).toBe(1);
    });
});
