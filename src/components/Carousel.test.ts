import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import Carousel from './Carousel.vue';
import { pressSpaceOnFocusedButton } from '@/test/keys';
import { tracked, unmountTracked } from '@/test/tracked';
import { restoreViewportWidth, setViewportWidth, touch } from '@/test/viewport';

const ten = Array.from({ length: 10 }, (_, index) => ({ id: index, name: `Product ${index}` }));
// MediaDoc's carouselResponsiveOptions, as main passed them.
const responsiveOptions = [
    { breakpoint: '1024px', numVisible: 3, numScroll: 3 },
    { breakpoint: '768px', numVisible: 2, numScroll: 2 },
    { breakpoint: '560px', numVisible: 1, numScroll: 1 }
];

function mountCarousel(props: Record<string, unknown> = {}) {
    return tracked(
        mount(Carousel, {
            props: { value: ten, numVisible: 3, numScroll: 3, responsiveOptions, ...props },
            slots: { item: `<template #item="{ data, index }"><span data-testid="card">{{ data.name }}:{{ index }}</span></template>` },
            attachTo: document.body
        })
    );
}

const list = (wrapper: ReturnType<typeof mountCarousel>) => wrapper.get<HTMLElement>('[data-slot=carousel-item-list]').element;
const items = (wrapper: ReturnType<typeof mountCarousel>) => wrapper.findAll<HTMLElement>('[data-slot=carousel-item]');
const shown = (wrapper: ReturnType<typeof mountCarousel>) =>
    items(wrapper)
        .map((item, index) => (item.attributes('aria-hidden') === 'true' ? null : index))
        .filter((index) => index !== null);
const next = (wrapper: ReturnType<typeof mountCarousel>) => wrapper.get('button[aria-label="Next Page"]');
const prev = (wrapper: ReturnType<typeof mountCarousel>) => wrapper.get('button[aria-label="Previous Page"]');
const indicators = (wrapper: ReturnType<typeof mountCarousel>) => wrapper.findAll<HTMLButtonElement>('[data-slot=carousel-indicator] button');

afterEach(() => {
    unmountTracked();
    restoreViewportWidth();
    document.body.innerHTML = '';
});

describe('Carousel paging (B114)', () => {
    it('scrolls a page of numScroll items per click and lands the last page on the final items', async () => {
        const wrapper = mountCarousel();
        expect(items(wrapper)).toHaveLength(10);
        expect(shown(wrapper)).toEqual([0, 1, 2]);
        await next(wrapper).trigger('click');
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([1]);
        expect(shown(wrapper)).toEqual([3, 4, 5]);
        expect(list(wrapper).style.transform).toBe('translate3d(-100%, 0, 0)');
        await next(wrapper).trigger('click');
        await next(wrapper).trigger('click');
        // (10 - 3) % 3 leaves one item over, so the last page moves by one item rather than three.
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([3]);
        expect(shown(wrapper)).toEqual([7, 8, 9]);
        await prev(wrapper).trigger('click');
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([2]);
        expect(shown(wrapper)).toEqual([6, 7, 8]);
        expect(list(wrapper).style.transform).toBe('translate3d(-200%, 0, 0)');
    });

    it('disables Previous on the first page and Next on the last', async () => {
        const wrapper = mountCarousel();
        expect(prev(wrapper).attributes('disabled')).toBeDefined();
        expect(next(wrapper).attributes('disabled')).toBeUndefined();
        for (let i = 0; i < 3; i++) await next(wrapper).trigger('click');
        expect(next(wrapper).attributes('disabled')).toBeDefined();
        expect(prev(wrapper).attributes('disabled')).toBeUndefined();
    });

    it('follows the page v-model', async () => {
        const wrapper = mountCarousel({ page: 2 });
        expect(shown(wrapper)).toEqual([6, 7, 8]);
        await wrapper.setProps({ page: 0 });
        expect(shown(wrapper)).toEqual([0, 1, 2]);
    });

    it('slides with a transition and hides the off-page items once it ends', async () => {
        const wrapper = mountCarousel();
        expect(items(wrapper)[5]!.classes()).toContain('invisible');
        expect(items(wrapper)[0]!.classes()).not.toContain('invisible');
        await next(wrapper).trigger('click');
        expect(list(wrapper).style.transition).toBe('transform 500ms ease 0s');
        // Mid-slide every item shows, so the outgoing page is visible as it leaves.
        expect(items(wrapper).some((item) => item.classes().includes('invisible'))).toBe(false);
        // A transition ending inside a card (a button hover) is not the slide ending.
        items(wrapper)[4]!.element.dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'background-color' }));
        await nextTick();
        expect(items(wrapper).some((item) => item.classes().includes('invisible'))).toBe(false);
        list(wrapper).dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'transform' }));
        await nextTick();
        expect(list(wrapper).style.transition).toBe('');
        expect(items(wrapper)[0]!.classes()).toContain('invisible');
        expect(items(wrapper)[3]!.classes()).not.toContain('invisible');
    });
});

describe('Carousel indicators (B115)', () => {
    it('renders one indicator per page with the current page marked', async () => {
        const wrapper = mountCarousel();
        expect(indicators(wrapper).map((button) => button.attributes('aria-label'))).toEqual(['Page 1', 'Page 2', 'Page 3', 'Page 4']);
        expect(indicators(wrapper)[0]!.attributes('aria-current')).toBe('page');
        await indicators(wrapper)[2]!.trigger('click');
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([2]);
        expect(shown(wrapper)).toEqual([6, 7, 8]);
        expect(indicators(wrapper)[2]!.attributes('aria-current')).toBe('page');
        expect(indicators(wrapper)[0]!.attributes('aria-current')).toBeUndefined();
    });

    it('is one tab stop: the arrows, Home and End move focus without paging, Space pages, Tab resets', async () => {
        const wrapper = mountCarousel();
        const tabStops = () => indicators(wrapper).map((button) => button.attributes('tabindex'));
        const key = (code: string) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
        expect(tabStops()).toEqual(['0', '-1', '-1', '-1']);
        indicators(wrapper)[0]!.element.focus();
        key('ArrowRight');
        await nextTick();
        expect(document.activeElement).toBe(indicators(wrapper)[1]!.element);
        expect(tabStops()).toEqual(['-1', '0', '-1', '-1']);
        expect(wrapper.emitted('update:page')).toBeUndefined();
        key('End');
        await nextTick();
        expect(document.activeElement).toBe(indicators(wrapper)[3]!.element);
        key('ArrowRight');
        await nextTick();
        expect(document.activeElement).toBe(indicators(wrapper)[3]!.element);
        key('Home');
        await nextTick();
        expect(document.activeElement).toBe(indicators(wrapper)[0]!.element);
        key('ArrowLeft');
        await nextTick();
        expect(document.activeElement).toBe(indicators(wrapper)[0]!.element);
        key('ArrowRight');
        key('ArrowRight');
        await nextTick();
        await pressSpaceOnFocusedButton(indicators(wrapper)[2]!.element);
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([2]);
        expect(tabStops()).toEqual(['-1', '-1', '0', '-1']);
        key('ArrowLeft');
        await nextTick();
        expect(tabStops()).toEqual(['-1', '0', '-1', '-1']);
        key('Tab');
        await nextTick();
        // Tab hands the single tab stop back to the current page's indicator before focus leaves.
        expect(tabStops()).toEqual(['-1', '-1', '0', '-1']);
    });

    it('prevents the page scroll for Home, End, the vertical arrows and the page keys', () => {
        const wrapper = mountCarousel();
        indicators(wrapper)[0]!.element.focus();
        for (const code of ['Home', 'End', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown']) {
            const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
            (document.activeElement as HTMLElement).dispatchEvent(event);
            expect(event.defaultPrevented, code).toBe(true);
        }
    });
});

describe('Carousel breakpoints (B116)', () => {
    const basis = (wrapper: ReturnType<typeof mountCarousel>) => items(wrapper)[0]!.element.style.flex;

    it.each([
        [1280, 3, '1 0 33.333333333333336%'],
        [1024, 3, '1 0 33.333333333333336%'],
        [769, 3, '1 0 33.333333333333336%'],
        [768, 2, '1 0 50%'],
        [561, 2, '1 0 50%'],
        [560, 1, '1 0 100%'],
        [375, 1, '1 0 100%']
    ])('at %ipx shows %i items', async (width, visible, flex) => {
        setViewportWidth(width);
        const wrapper = mountCarousel();
        await nextTick();
        expect(basis(wrapper)).toBe(flex);
        expect(shown(wrapper)).toHaveLength(visible);
        expect(indicators(wrapper)).toHaveLength(Math.ceil((10 - visible) / visible) + 1);
    });

    it('re-reads the breakpoint on resize and keeps the first shown item on the page it maps to', async () => {
        const wrapper = mountCarousel();
        await next(wrapper).trigger('click');
        expect(shown(wrapper)).toEqual([3, 4, 5]);
        setViewportWidth(700);
        await nextTick();
        // PrimeVue's calculatePosition: page = floor(page * oldNumScroll / newNumScroll) = floor(3 / 2) = 1.
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([1]);
        expect(shown(wrapper)).toEqual([2, 3]);
        expect(indicators(wrapper)).toHaveLength(5);
        setViewportWidth(1280);
        await nextTick();
        expect(wrapper.emitted('update:page')!.at(-1)).toEqual([0]);
        expect(shown(wrapper)).toEqual([0, 1, 2]);
    });
});

describe('Carousel layout (B117)', () => {
    it('lays Previous, the viewport and Next out in one row, the buttons beside the viewport rather than over it', () => {
        const wrapper = mountCarousel();
        const row = wrapper.get('[data-slot=carousel-content]').element;
        const children = [...row.children];
        expect(children).toHaveLength(3);
        expect(children[0]!.getAttribute('aria-label')).toBe('Previous Page');
        expect(children[1]!.getAttribute('data-slot')).toBe('carousel-viewport');
        expect(children[2]!.getAttribute('aria-label')).toBe('Next Page');
        for (const button of [children[0]!, children[2]!]) expect(button.classList.contains('absolute')).toBe(false);
    });

    it('renders header and footer slots and the empty message without items', () => {
        const wrapper = tracked(mount(Carousel, { props: { value: [] }, slots: { header: '<b data-testid="h">H</b>', footer: '<b data-testid="f">F</b>' } }));
        expect(wrapper.find('[data-testid=h]').exists()).toBe(true);
        expect(wrapper.find('[data-testid=f]').exists()).toBe(true);
        expect(wrapper.find('[data-slot=carousel-content]').exists()).toBe(false);
        expect(wrapper.text()).toContain('No available options');
    });
});

describe('Carousel input (B118)', () => {
    it('is not a tab stop, ignores the arrow keys and does not drag with the mouse', async () => {
        const wrapper = mountCarousel();
        const region = wrapper.get('[role=region]');
        expect(region.attributes('tabindex')).toBeUndefined();
        expect(region.attributes('aria-roledescription')).toBeUndefined();
        region.element.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true, cancelable: true }));
        const viewport = wrapper.get('[data-slot=carousel-viewport]').element;
        viewport.dispatchEvent(new PointerEvent('pointerdown', { clientX: 300, bubbles: true }));
        viewport.dispatchEvent(new MouseEvent('mousedown', { clientX: 300, bubbles: true }));
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 50, bubbles: true }));
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, bubbles: true }));
        window.dispatchEvent(new PointerEvent('pointerup', { clientX: 50, bubbles: true }));
        window.dispatchEvent(new MouseEvent('mouseup', { clientX: 50, bubbles: true }));
        await flushPromises();
        expect(wrapper.emitted('update:page')).toBeUndefined();
        expect(shown(wrapper)).toEqual([0, 1, 2]);
    });

    it('pages on a touch swipe past 20px and holds the page scroll while swiping', async () => {
        const wrapper = mountCarousel();
        const viewport = wrapper.get('[data-slot=carousel-viewport]').element;
        touch(viewport, 'touchstart', 200);
        expect(touch(viewport, 'touchmove', 190).defaultPrevented).toBe(false);
        expect(touch(viewport, 'touchmove', 150).defaultPrevented).toBe(true);
        touch(viewport, 'touchend', 150);
        await nextTick();
        expect(shown(wrapper)).toEqual([3, 4, 5]);
        touch(viewport, 'touchstart', 200);
        touch(viewport, 'touchend', 185);
        await nextTick();
        expect(shown(wrapper)).toEqual([3, 4, 5]);
        touch(viewport, 'touchstart', 100);
        touch(viewport, 'touchend', 160);
        await nextTick();
        expect(shown(wrapper)).toEqual([0, 1, 2]);
    });

    it('labels each item as PrimeVue does', () => {
        const wrapper = mountCarousel();
        const first = items(wrapper)[0]!;
        expect(first.attributes('role')).toBe('group');
        expect(first.attributes('aria-roledescription')).toBe('Slide');
        // PrimeVue passes the zero-based index to its '{slideNumber}' label.
        expect(first.attributes('aria-label')).toBe('0');
        expect(wrapper.get('[data-testid=card]').text()).toBe('Product 0:0');
    });
});
