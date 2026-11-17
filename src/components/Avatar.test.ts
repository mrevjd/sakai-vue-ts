import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import Avatar from './Avatar.vue';
import { IconUser } from './icons';

const src = 'https://primefaces.org/cdn/primevue/images/avatar/amyelsner.png';

describe('Avatar', () => {
    // B92: primevue/avatar renders the img element alone, from the first render, with no fallback content.
    it('renders the image element at once, with nothing else, before the image has loaded', () => {
        const wrapper = mount(Avatar, { props: { image: src } });
        const imgs = wrapper.findAll('img');
        expect(imgs).toHaveLength(1);
        expect(imgs[0]!.attributes('src')).toBe(src);
        expect(imgs[0]!.isVisible()).toBe(true);
        expect(wrapper.text()).toBe('');
    });

    it('keeps the image element when it fails to load and emits error', async () => {
        const wrapper = mount(Avatar, { props: { image: 'https://example.invalid/missing.png' } });
        const error = new Event('error');
        wrapper.get('img').element.dispatchEvent(error);
        await wrapper.vm.$nextTick();
        expect(wrapper.find('img').exists()).toBe(true);
        expect(wrapper.emitted('error')).toEqual([[error]]);
    });

    it('uses ariaLabel as the image alt text and labels the root', () => {
        const wrapper = mount(Avatar, { props: { image: src, ariaLabel: 'Amy Elsner', ariaLabelledby: 'who' } });
        expect(wrapper.get('img').attributes('alt')).toBe('Amy Elsner');
        expect(wrapper.attributes('aria-label')).toBe('Amy Elsner');
        expect(wrapper.attributes('aria-labelledby')).toBe('who');
        expect(
            mount(Avatar, { props: { image: src } })
                .get('img')
                .attributes('alt')
        ).toBeUndefined();
    });

    // The pages write it kebab-case in templates; it must still reach the prop, not land as a bare attribute.
    it('takes alt text from a kebab-case aria-label', () => {
        const wrapper = mount(Avatar, { props: { image: src }, attrs: { 'aria-label': 'Amy Elsner' } });
        expect(wrapper.get('img').attributes('alt')).toBe('Amy Elsner');
    });

    // primevue/avatar render order: label, then the icon slot, then icon, then image.
    it('renders the label before an icon or an image', () => {
        const labelled = mount(Avatar, { props: { label: 'P', icon: IconUser, image: src } });
        expect(labelled.text()).toBe('P');
        expect(labelled.find('img').exists()).toBe(false);
        expect(labelled.find('svg').exists()).toBe(false);
        const iconOnly = mount(Avatar, { props: { icon: IconUser, image: src } });
        expect(iconOnly.find('svg').exists()).toBe(true);
        expect(iconOnly.find('img').exists()).toBe(false);
        const slotIcon = mount(Avatar, { props: { icon: IconUser }, slots: { icon: () => h('i', { 'data-test': 'slot-icon' }) } });
        expect(slotIcon.find('[data-test=slot-icon]').exists()).toBe(true);
        expect(slotIcon.find('svg').exists()).toBe(false);
    });

    it('lets the default slot replace the content', () => {
        expect(mount(Avatar, { props: { label: 'P' }, slots: { default: 'Own' } }).text()).toBe('Own');
    });

    it('is square by default and circle on request, in the normal size by default', () => {
        const square = mount(Avatar, { props: { label: 'U' } });
        expect(square.attributes('data-shape')).toBe('square');
        expect(square.attributes('data-size')).toBe('normal');
        const circle = mount(Avatar, { props: { label: 'U', shape: 'circle', size: 'xlarge' } });
        expect(circle.attributes('data-shape')).toBe('circle');
        expect(circle.attributes('data-size')).toBe('xlarge');
    });
});
