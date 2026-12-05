import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { Component } from 'vue';
import { IconDiscord, IconFacebook, IconGithub, IconGoogle, IconMicrosoft } from './icons';

const marks: [string, Component][] = [
    ['IconDiscord', IconDiscord],
    ['IconFacebook', IconFacebook],
    ['IconGithub', IconGithub],
    ['IconGoogle', IconGoogle]
];

describe('brand marks', () => {
    // Spec 11.6: the marks are filled shapes from Simple Icons, not stroked Lucide stand-ins, so they take the text colour.
    it.each(marks)('%s renders one filled path on the 24 unit grid', (_name, icon) => {
        const svg = mount(icon).get('svg');
        expect(svg.attributes('viewBox')).toBe('0 0 24 24');
        expect(svg.attributes('fill')).toBe('currentColor');
        expect(svg.attributes('stroke')).toBeUndefined();
        expect(svg.attributes('class') ?? '').not.toContain('lucide');
        const paths = svg.findAll('path');
        expect(paths).toHaveLength(1);
        expect(paths[0]!.attributes('d')!.length).toBeGreaterThan(100);
    });

    it('draws Microsoft as four filled squares, since Simple Icons no longer ships its mark', () => {
        const svg = mount(IconMicrosoft).get('svg');
        expect(svg.attributes('viewBox')).toBe('0 0 24 24');
        expect(svg.attributes('fill')).toBe('currentColor');
        const rects = svg.findAll('rect');
        expect(rects).toHaveLength(4);
        const corners = rects.map((rect) => `${rect.attributes('x')},${rect.attributes('y')}`);
        expect(new Set(corners).size).toBe(4);
        for (const rect of rects) expect(rect.attributes('width')).toBe(rect.attributes('height'));
    });

    // Call sites size and colour the marks with classes (size-6 text-primary) the way they do Lucide icons.
    it.each([...marks, ['IconMicrosoft', IconMicrosoft] as [string, Component]])('%s takes class once and hides itself from assistive tech', (_name, icon) => {
        const svg = mount(icon, { props: { class: 'size-6 text-primary' } }).get('svg');
        expect(svg.attributes('class')).toBe('size-6 text-primary');
        expect(svg.attributes('aria-hidden')).toBe('true');
    });

    it('lets a labelled mark be read out', () => {
        const svg = mount(IconGithub, { props: { 'aria-label': 'GitHub' } }).get('svg');
        expect(svg.attributes('aria-label')).toBe('GitHub');
        expect(svg.attributes('aria-hidden')).toBeUndefined();
        expect(svg.attributes('role')).toBe('img');
    });

    it('treats aria-labelledby as a label too', () => {
        const svg = mount(IconDiscord, { props: { 'aria-labelledby': 'brand-name' } }).get('svg');
        expect(svg.attributes('aria-hidden')).toBeUndefined();
        expect(svg.attributes('role')).toBe('img');
    });

    // A title attribute on an svg is a tooltip, not an accessible name (that takes aria-label or a <title> child).
    it('stays hidden from assistive tech when given only a title attribute', () => {
        const svg = mount(IconGoogle, { props: { title: 'Google' } }).get('svg');
        expect(svg.attributes('aria-hidden')).toBe('true');
        expect(svg.attributes('role')).toBeUndefined();
    });
});
