import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ProgressBar from './ProgressBar.vue';

function parts(wrapper: ReturnType<typeof mount>) {
    const root = wrapper.get('[role=progressbar]');
    const value = root.find('[data-slot=progressbar-value]');
    const label = value.exists() ? value.find('[data-slot=progressbar-label]') : undefined;
    return { root, value, label };
}

// primevue/progressbar: the `value%` label sits inside the filled part, only when value is set, not 0, and showValue.
describe('ProgressBar', () => {
    it('exposes the value to assistive technology as PrimeVue does', () => {
        const { root } = parts(mount(ProgressBar, { props: { value: 42 } }));
        expect(root.attributes('aria-valuemin')).toBe('0');
        expect(root.attributes('aria-valuenow')).toBe('42');
        expect(root.attributes('aria-valuemax')).toBe('100');
    });

    it('fills to the value and draws the percentage inside the filled part', () => {
        const { value, label } = parts(mount(ProgressBar, { props: { value: 37 } }));
        expect((value.element as HTMLElement).style.width).toBe('37%');
        expect(label!.text()).toBe('37%');
    });

    it('draws no label at 0, without a value, or with showValue false', () => {
        expect(parts(mount(ProgressBar, { props: { value: 0 } })).label!.exists()).toBe(false);
        expect(parts(mount(ProgressBar)).label!.exists()).toBe(false);
        expect(parts(mount(ProgressBar, { props: { value: 50, showValue: false } })).label!.exists()).toBe(false);
    });

    it('lets the default slot replace the label text', () => {
        const { label } = parts(mount(ProgressBar, { props: { value: 10 }, slots: { default: '10 of 100' } }));
        expect(label!.text()).toBe('10 of 100');
    });

    it('draws an unsized bar with no label in indeterminate mode', () => {
        const { root, value, label } = parts(mount(ProgressBar, { props: { mode: 'indeterminate', value: 30 } }));
        expect(root.attributes('data-mode')).toBe('indeterminate');
        expect((value.element as HTMLElement).style.width).toBe('');
        expect(label!.exists()).toBe(false);
    });
});
