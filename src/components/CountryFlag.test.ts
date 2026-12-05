import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CountryFlag from './CountryFlag.vue';

describe('CountryFlag', () => {
    // Spec 11.6: one locally served flag-icons SVG per code replaces the PrimeFaces-hosted sprite and flags.css.
    it('renders the local flag file for the code', () => {
        const img = mount(CountryFlag, { props: { code: 'gb' } }).get('img');
        expect(img.attributes('src')).toBe('/demo/images/flag/gb.svg');
        expect(img.attributes('alt')).toBe('flag');
    });

    // CustomerService writes codes in lower case, CountryService and InputDoc's MultiSelect in upper case.
    it('lower-cases the code, since the files are named in lower case', () => {
        expect(
            mount(CountryFlag, { props: { code: 'US' } })
                .get('img')
                .attributes('src')
        ).toBe('/demo/images/flag/us.svg');
    });

    it('takes an alt text', () => {
        expect(
            mount(CountryFlag, { props: { code: 'fr', alt: 'France' } })
                .get('img')
                .attributes('alt')
        ).toBe('France');
    });

    // The sprite drew every flag in a 44 by 30 cell, so a width alone (TableDoc's 24px) keeps the height main rendered.
    it('keeps the sprite cell proportions and fills them, whatever width the call site gives', () => {
        const img = mount(CountryFlag, { props: { code: 'de' }, attrs: { style: 'width: 24px' } }).get('img');
        const style = (img.element as HTMLImageElement).style;
        expect(style.width).toBe('24px');
        expect(style.aspectRatio).toBe('44 / 30');
        expect(style.objectFit).toBe('cover');
        expect(style.verticalAlign).toBe('middle');
    });

    it('passes classes and an explicit height through', () => {
        const img = mount(CountryFlag, { props: { code: 'jp' }, attrs: { class: 'mr-2', style: 'width: 18px; height: 12px' } }).get('img');
        expect(img.classes()).toContain('mr-2');
        expect((img.element as HTMLImageElement).style.height).toBe('12px');
    });
});
