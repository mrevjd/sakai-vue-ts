import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import Galleria from './Galleria.vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { restoreViewportWidth, setViewportWidth, touch } from '@/test/viewport';

const fifteen = Array.from({ length: 15 }, (_, index) => ({ itemImageSrc: `/${index}.jpg`, thumbnailImageSrc: `/${index}-s.jpg`, alt: `Image ${index}` }));
// MediaDoc's galleriaResponsiveOptions, as main passed them.
const responsiveOptions = [
    { breakpoint: '1024px', numVisible: 5 },
    { breakpoint: '960px', numVisible: 4 },
    { breakpoint: '768px', numVisible: 3 },
    { breakpoint: '560px', numVisible: 1 }
];

function mountGalleria(props: Record<string, unknown> = {}) {
    return tracked(
        mount(Galleria, {
            props: { value: fifteen, numVisible: 5, ...props },
            slots: {
                item: `<template #item="{ item }"><img :src="item.itemImageSrc" :alt="item.alt" data-testid="item" /></template>`,
                thumbnail: `<template #thumbnail="{ item }"><img :src="item.thumbnailImageSrc" :alt="item.alt" /></template>`
            },
            attachTo: document.body
        })
    );
}

type Wrapper = ReturnType<typeof mountGalleria>;
const thumbs = (wrapper: Wrapper) => wrapper.findAll<HTMLElement>('[role=tab] > [data-slot=galleria-thumbnail]');
const tabs = (wrapper: Wrapper) => wrapper.findAll<HTMLElement>('[role=tab]');
const strip = (wrapper: Wrapper) => wrapper.get<HTMLElement>('[role=tablist]').element;
const active = (wrapper: Wrapper) => tabs(wrapper).findIndex((tab) => tab.attributes('aria-selected') === 'true');
const key = (code: string) => {
    const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
    (document.activeElement as HTMLElement).dispatchEvent(event);
    return event;
};

afterEach(() => {
    unmountTracked();
    restoreViewportWidth();
    document.body.innerHTML = '';
});

describe('Galleria main item (B120)', () => {
    it('renders only the active item, with no item navigators, no tab stop and no arrow keys', async () => {
        const wrapper = mountGalleria();
        expect(wrapper.findAll('[data-testid=item]')).toHaveLength(1);
        const item = wrapper.get('[data-slot=galleria-item]');
        expect(item.attributes('role')).toBe('group');
        expect(item.attributes('aria-roledescription')).toBe('Slide');
        expect(item.attributes('aria-label')).toBe('1');
        expect(wrapper.find('[data-slot=galleria-item-prev]').exists()).toBe(false);
        expect(wrapper.find('[data-slot=galleria-item-next]').exists()).toBe(false);
        // The only tab stops are the thumbnail navigators and the active thumbnail.
        expect(wrapper.findAll('[tabindex="0"]').map((el) => el.attributes('aria-label'))).toEqual(['Page 1']);
        item.element.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true, cancelable: true }));
        await nextTick();
        expect(wrapper.emitted('update:activeIndex')).toBeUndefined();
        expect(wrapper.get<HTMLImageElement>('[data-testid=item]').attributes('src')).toBe('/0.jpg');
    });

    it('shows Previous and Next on the item with showItemNavigators, disabled at the ends', async () => {
        const wrapper = mountGalleria({ showItemNavigators: true });
        const prev = () => wrapper.get('[data-slot=galleria-item-prev]');
        const next = () => wrapper.get('[data-slot=galleria-item-next]');
        expect(prev().attributes('disabled')).toBeDefined();
        await next().trigger('click');
        expect(wrapper.emitted('update:activeIndex')!.at(-1)).toEqual([1]);
        expect(wrapper.get<HTMLImageElement>('[data-testid=item]').attributes('src')).toBe('/1.jpg');
        await prev().trigger('click');
        expect(wrapper.emitted('update:activeIndex')!.at(-1)).toEqual([0]);
        await wrapper.setProps({ activeIndex: 14 });
        expect(next().attributes('disabled')).toBeDefined();
        expect(prev().attributes('disabled')).toBeUndefined();
    });

    it('wraps round with circular', async () => {
        const wrapper = mountGalleria({ showItemNavigators: true, circular: true });
        expect(wrapper.get('[data-slot=galleria-item-prev]').attributes('disabled')).toBeUndefined();
        await wrapper.get('[data-slot=galleria-item-prev]').trigger('click');
        expect(wrapper.emitted('update:activeIndex')!.at(-1)).toEqual([14]);
    });

    it('renders nothing without items', () => {
        const wrapper = tracked(mount(Galleria, { props: { value: [] } }));
        expect(wrapper.find('[role=region]').exists()).toBe(false);
    });
});

describe('Galleria thumbnail navigators (B121 a)', () => {
    const prev = (wrapper: Wrapper) => wrapper.get('button[aria-label="Previous Page"]');
    const next = (wrapper: Wrapper) => wrapper.get('button[aria-label="Next Page"]');

    it('disables Previous on the first item and Next on the last', async () => {
        const wrapper = mountGalleria();
        expect(prev(wrapper).attributes('disabled')).toBeDefined();
        expect(next(wrapper).attributes('disabled')).toBeUndefined();
        await next(wrapper).trigger('click');
        expect(active(wrapper)).toBe(1);
        expect(prev(wrapper).attributes('disabled')).toBeUndefined();
        await thumbs(wrapper)[14]!.trigger('click');
        expect(active(wrapper)).toBe(14);
        expect(next(wrapper).attributes('disabled')).toBeDefined();
        await prev(wrapper).trigger('click');
        expect(active(wrapper)).toBe(13);
    });

    it('disables both when every thumbnail fits', async () => {
        const wrapper = mountGalleria({ value: fifteen.slice(0, 3) });
        await thumbs(wrapper)[1]!.trigger('click');
        expect(prev(wrapper).attributes('disabled')).toBeDefined();
        expect(next(wrapper).attributes('disabled')).toBeDefined();
    });

    it('hides them with showThumbnailNavigators false', () => {
        const wrapper = mountGalleria({ showThumbnailNavigators: false });
        expect(wrapper.find('button[aria-label="Previous Page"]').exists()).toBe(false);
        expect(wrapper.find('button[aria-label="Next Page"]').exists()).toBe(false);
    });
});

describe('Galleria thumbnail keyboard (B121 b)', () => {
    it('is one tab stop: the arrows, Home and End move focus, Enter and Space select, Tab resets', async () => {
        const wrapper = mountGalleria();
        const tabStops = () => thumbs(wrapper).flatMap((thumb, index) => (thumb.attributes('tabindex') === '0' ? [index] : []));
        expect(tabStops()).toEqual([0]);
        thumbs(wrapper)[0]!.element.focus();
        key('ArrowRight');
        await nextTick();
        expect(document.activeElement).toBe(thumbs(wrapper)[1]!.element);
        expect(tabStops()).toEqual([1]);
        expect(wrapper.emitted('update:activeIndex')).toBeUndefined();
        expect(active(wrapper)).toBe(0);
        key('End');
        await nextTick();
        expect(document.activeElement).toBe(thumbs(wrapper)[14]!.element);
        key('ArrowRight');
        await nextTick();
        expect(document.activeElement).toBe(thumbs(wrapper)[14]!.element);
        key('Home');
        await nextTick();
        expect(document.activeElement).toBe(thumbs(wrapper)[0]!.element);
        key('ArrowLeft');
        await nextTick();
        expect(document.activeElement).toBe(thumbs(wrapper)[0]!.element);
        key('ArrowRight');
        key('ArrowRight');
        await nextTick();
        expect(key('Enter').defaultPrevented).toBe(true);
        await nextTick();
        expect(wrapper.emitted('update:activeIndex')!.at(-1)).toEqual([2]);
        expect(active(wrapper)).toBe(2);
        key('ArrowRight');
        await nextTick();
        expect(key('Space').defaultPrevented).toBe(true);
        await nextTick();
        expect(active(wrapper)).toBe(3);
        key('ArrowRight');
        key('ArrowRight');
        await nextTick();
        expect(key('NumpadEnter').defaultPrevented).toBe(true);
        await nextTick();
        expect(active(wrapper)).toBe(5);
        key('ArrowLeft');
        await nextTick();
        expect(tabStops()).toEqual([4]);
        key('Tab');
        await nextTick();
        // Tab hands the single tab stop back to the active thumbnail before focus leaves.
        expect(tabStops()).toEqual([5]);
    });

    it('prevents the page scroll for Home, End and the vertical arrows', () => {
        const wrapper = mountGalleria();
        thumbs(wrapper)[0]!.element.focus();
        for (const code of ['Home', 'End', 'ArrowUp', 'ArrowDown']) expect(key(code).defaultPrevented, code).toBe(true);
    });

    it('labels the strip as tabs of pages', () => {
        const wrapper = mountGalleria();
        const tab = tabs(wrapper)[0]!;
        expect(tab.attributes('aria-selected')).toBe('true');
        expect(tabs(wrapper)[1]!.attributes('aria-selected')).toBe('false');
        expect(tab.attributes('aria-controls')).toBe(wrapper.get('[data-slot=galleria-item]').attributes('id'));
        expect(thumbs(wrapper)[0]!.attributes('aria-label')).toBe('Page 1');
        expect(thumbs(wrapper)[0]!.attributes('aria-current')).toBe('page');
        expect(thumbs(wrapper)[1]!.attributes('aria-current')).toBeUndefined();
    });
});

describe('Galleria thumbnail strip position (B121 c)', () => {
    it.each([
        [5, 1, '0%'],
        [5, 2, '0%'],
        [5, 3, '-20%'],
        [5, 7, '-100%'],
        [5, 12, '-200%'],
        [5, 14, '-200%'],
        [4, 1, '0%'],
        [4, 2, '-25%'],
        [4, 11, '-250%'],
        [4, 12, '-250%'],
        [4, 13, '-275%']
    ])('with %i visible, selecting thumbnail %i shifts the strip by %s, keeping it at the median', async (numVisible, index, offset) => {
        const wrapper = mountGalleria({ numVisible });
        await thumbs(wrapper)[index]!.trigger('click');
        expect(strip(wrapper).style.transform).toBe(`translate3d(${offset}, 0, 0)`);
        const shown = tabs(wrapper).flatMap((tab, i) => (tab.attributes('data-in-view') === 'true' ? [i] : []));
        expect(shown).toHaveLength(numVisible);
        expect(shown).toContain(index);
    });

    it('slides with a transition that a transform transitionend clears', async () => {
        const wrapper = mountGalleria();
        expect(strip(wrapper).style.transition).toBe('');
        await thumbs(wrapper)[7]!.trigger('click');
        expect(strip(wrapper).style.transition).toBe('transform 500ms ease 0s');
        strip(wrapper).dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'opacity' }));
        await nextTick();
        expect(strip(wrapper).style.transition).toBe('transform 500ms ease 0s');
        strip(wrapper).dispatchEvent(Object.assign(new Event('transitionend', { bubbles: true }), { propertyName: 'transform' }));
        await nextTick();
        expect(strip(wrapper).style.transition).toBe('');
    });

    it.each([
        [1280, '1 0 20%'],
        [1000, '1 0 20%'],
        [900, '1 0 25%'],
        [700, '1 0 33.333333333333336%'],
        [500, '1 0 100%']
    ])('at %ipx sizes each thumbnail to %s', async (width, flex) => {
        setViewportWidth(width);
        const wrapper = mountGalleria({ responsiveOptions });
        await nextTick();
        expect(tabs(wrapper)[0]!.element.style.flex).toBe(flex);
    });

    it('changes the item on a touch swipe past 10px and holds the page scroll', async () => {
        const wrapper = mountGalleria();
        touch(strip(wrapper), 'touchstart', 200);
        expect(touch(strip(wrapper), 'touchmove', 195).defaultPrevented).toBe(true);
        touch(strip(wrapper), 'touchend', 150);
        await nextTick();
        expect(active(wrapper)).toBe(1);
        touch(strip(wrapper), 'touchstart', 200);
        touch(strip(wrapper), 'touchend', 192);
        await nextTick();
        expect(active(wrapper)).toBe(1);
        touch(strip(wrapper), 'touchstart', 100);
        touch(strip(wrapper), 'touchend', 160);
        await nextTick();
        expect(active(wrapper)).toBe(0);
    });
});
