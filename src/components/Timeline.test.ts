import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Timeline from './Timeline.vue';

const events = [
    { status: 'Ordered', date: '15/10/2020 10:30' },
    { status: 'Processing', date: '15/10/2020 14:00' },
    { status: 'Shipped', date: '15/10/2020 16:15' }
];

const slots = {
    content: `<template #content="{ item }"><span data-testid="content">{{ item.status }}</span></template>`,
    opposite: `<template #opposite="{ item }"><small data-testid="opposite">{{ item.date }}</small></template>`
};

describe('Timeline', () => {
    it('renders one event per item with opposite, marker and content, and a connector between events', () => {
        const wrapper = mount(Timeline, { props: { value: events }, slots });
        expect(wrapper.findAll('[data-slot=timeline-event]')).toHaveLength(3);
        expect(wrapper.findAll('[data-testid=content]').map((c) => c.text())).toEqual(['Ordered', 'Processing', 'Shipped']);
        expect(wrapper.findAll('[data-testid=opposite]')).toHaveLength(3);
        expect(wrapper.findAll('[data-slot=timeline-connector]')).toHaveLength(2);
        expect(wrapper.findAll('[data-slot=timeline-marker]')).toHaveLength(3);
    });

    it('records the alignment and layout on the root and alternates event direction', () => {
        const alternate = mount(Timeline, { props: { value: events, align: 'alternate' }, slots });
        expect(alternate.get('[data-slot=timeline]').attributes('data-align')).toBe('alternate');
        expect(alternate.findAll('[data-slot=timeline-event]').map((e) => e.attributes('data-side'))).toEqual(['left', 'right', 'left']);
        const horizontal = mount(Timeline, { props: { value: events, layout: 'horizontal', align: 'bottom' }, slots });
        expect(horizontal.get('[data-slot=timeline]').attributes('data-layout')).toBe('horizontal');
        expect(horizontal.findAll('[data-slot=timeline-event]').map((e) => e.attributes('data-side'))).toEqual(['right', 'right', 'right']);
    });

    it('renders a custom marker slot', () => {
        const wrapper = mount(Timeline, { props: { value: events }, slots: { ...slots, marker: `<template #marker="{ item }"><b data-testid="marker">{{ item.status[0] }}</b></template>` } });
        expect(wrapper.findAll('[data-testid=marker]').map((m) => m.text())).toEqual(['O', 'P', 'S']);
    });

    // PrimeVue renders the timeline as an ordered list of events, so assistive technology announces a list and its count.
    it('renders an ordered list with one list item per event', () => {
        const wrapper = mount(Timeline, { props: { value: events }, slots });
        expect(wrapper.get('[data-slot=timeline]').element.tagName).toBe('OL');
        expect(wrapper.findAll('[data-slot=timeline-event]').map((e) => e.element.tagName)).toEqual(['LI', 'LI', 'LI']);
    });

    // PrimeVue's text-align rules cover only left, right and vertical alternate, so horizontal labels keep the inherited
    // start alignment under the marker, and both blocks take the horizontal 1rem 0 padding (an empty opposite included).
    it.each(['top', 'bottom', 'alternate'] as const)('leaves horizontal %s labels start-aligned with 1rem block padding', (align) => {
        const wrapper = mount(Timeline, { props: { value: events, layout: 'horizontal', align }, slots });
        for (const block of [...wrapper.findAll('[data-slot=timeline-opposite]'), ...wrapper.findAll('[data-slot=timeline-content]')]) {
            expect(block.classes()).not.toContain('text-center');
            expect(block.classes()).toContain('py-4');
            expect(block.classes().filter((c) => /^p[tb]-/.test(c))).toEqual([]);
        }
    });
});
