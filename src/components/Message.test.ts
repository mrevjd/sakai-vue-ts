import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Message from './Message.vue';
import { IconTimesCircle } from './icons';

describe('Message', () => {
    it('maps severity to the alert variant and renders the text', () => {
        const wrapper = mount(Message, { props: { severity: 'warn' }, slots: { default: 'Warn Message' } });
        expect(wrapper.get('[data-slot=alert]').attributes('data-variant')).toBe('warning');
        expect(wrapper.text()).toContain('Warn Message');
        expect(
            mount(Message, { props: { severity: 'error' } })
                .get('[data-slot=alert]')
                .attributes('data-variant')
        ).toBe('destructive');
    });

    it('closes from its button and emits close', async () => {
        const wrapper = mount(Message, { props: { severity: 'info', closable: true }, slots: { default: 'Info' } });
        await wrapper.get('[aria-label="Close"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);
        expect(wrapper.find('[data-slot=alert]').exists()).toBe(false);
    });

    // B87: primevue/message renders its icon span only when `icon` is set; there is no per-severity default.
    it('shows no icon unless one is passed, for every severity', () => {
        for (const severity of ['success', 'info', 'warn', 'error', 'secondary', 'contrast'] as const) {
            expect(
                mount(Message, { props: { severity }, slots: { default: 'Text' } })
                    .find('svg')
                    .exists()
            ).toBe(false);
        }
        expect(
            mount(Message, { props: { severity: 'error', icon: IconTimesCircle } })
                .find('svg')
                .exists()
        ).toBe(true);
    });

    // primevue/message root: role alert, aria-live assertive, aria-atomic true.
    it('announces assertively and atomically, as PrimeVue does', () => {
        const alert = mount(Message, { slots: { default: 'Text' } }).get('[role=alert]');
        expect(alert.attributes('aria-live')).toBe('assertive');
        expect(alert.attributes('aria-atomic')).toBe('true');
    });

    // PrimeVue draws the text wrapper only when the default slot is given (the icon-only email message has none).
    it('renders no text wrapper without default slot content', () => {
        expect(
            mount(Message, { props: { icon: IconTimesCircle } })
                .find('[data-slot=alert-description]')
                .exists()
        ).toBe(false);
        expect(
            mount(Message, { slots: { default: 'Text' } })
                .find('[data-slot=alert-description]')
                .exists()
        ).toBe(true);
    });
});
