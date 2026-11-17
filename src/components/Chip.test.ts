import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { pressSpaceOnFocusedButton } from '@/test/keys';
import { tracked, unmountTracked } from '@/test/tracked';
import { IconApple } from './icons';
import Chip from './Chip.vue';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

function removable(label = 'Thriller') {
    return tracked(mount(Chip, { attachTo: document.body, props: { label, removable: true } }));
}

function focusRemove(): HTMLElement {
    const remove = document.querySelector<HTMLElement>('[data-slot=chip-remove]')!;
    remove.focus();
    expect(document.activeElement).toBe(remove);
    return remove;
}

function press(key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(event);
    return event;
}

// primevue/chip: close() sets visible false, so the chip disappears, then emits remove with the event.
describe('Chip', () => {
    it('hides itself when the remove control is clicked and emits remove with the event', async () => {
        const wrapper = removable();
        await wrapper.get('[data-slot=chip-remove]').trigger('click');
        expect(wrapper.find('[data-slot=chip]').exists()).toBe(false);
        expect(wrapper.emitted('remove')).toHaveLength(1);
        expect(wrapper.emitted('remove')![0]![0]).toBeInstanceOf(MouseEvent);
    });

    it('hides itself on Backspace from the remove control', async () => {
        const wrapper = removable();
        focusRemove();
        press('Backspace');
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-slot=chip]').exists()).toBe(false);
        expect(wrapper.emitted('remove')).toHaveLength(1);
        expect(wrapper.emitted('remove')![0]![0]).toBeInstanceOf(KeyboardEvent);
    });

    // A button also clicks itself on Enter, so the handler takes Enter over to emit remove once, not twice.
    it('hides itself on Enter from the remove control, once, cancelling the button’s own click', async () => {
        const wrapper = removable();
        focusRemove();
        const event = press('Enter');
        await wrapper.vm.$nextTick();
        expect(event.defaultPrevented).toBe(true);
        expect(wrapper.find('[data-slot=chip]').exists()).toBe(false);
        expect(wrapper.emitted('remove')).toHaveLength(1);
    });

    it('stays on other keys', async () => {
        const wrapper = removable();
        focusRemove();
        press('Delete');
        press('a');
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-slot=chip]').exists()).toBe(true);
        expect(wrapper.emitted('remove')).toBeUndefined();
    });

    it('labels the chip with its label, as PrimeVue does, and has no remove control unless removable', () => {
        const wrapper = tracked(mount(Chip, { props: { label: 'Action' } }));
        expect(wrapper.get('[data-slot=chip]').attributes('aria-label')).toBe('Action');
        expect(wrapper.find('[data-slot=chip-remove]').exists()).toBe(false);
    });

    // A native button clicks itself on Space; PrimeVue's svg icon has no Space handling, so this is the button's own.
    it('hides itself on Space from the remove control, through the button click, once', async () => {
        const wrapper = removable();
        await pressSpaceOnFocusedButton(focusRemove());
        expect(wrapper.find('[data-slot=chip]').exists()).toBe(false);
        expect(wrapper.emitted('remove')).toHaveLength(1);
        expect(wrapper.emitted('remove')![0]![0]).toBeInstanceOf(MouseEvent);
    });

    // primevue/chip: the label is a div, drawn when label is not null.
    it('draws the label in a div, and none without a label', () => {
        const label = tracked(mount(Chip, { props: { label: 'Action' } })).get('[data-slot=chip-label]');
        expect(label.element.tagName).toBe('DIV');
        expect(label.text()).toBe('Action');
        expect(
            tracked(mount(Chip, { props: { icon: IconApple } }))
                .find('[data-slot=chip-label]')
                .exists()
        ).toBe(false);
    });

    // primevue/chip: the default slot's fallback is the image, icon and label together, so slot content replaces all three.
    it('lets the default slot replace the image, icon and label, keeping the remove control', () => {
        const wrapper = tracked(mount(Chip, { props: { label: 'Amy', image: 'amy.png', icon: IconApple, removable: true }, slots: { default: '<b data-test="own">Own</b>' } }));
        expect(wrapper.find('[data-test=own]').exists()).toBe(true);
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.find('[data-slot=chip-label]').exists()).toBe(false);
        expect(wrapper.find('[data-slot=chip] > svg').exists()).toBe(false);
        expect(wrapper.find('[data-slot=chip-remove]').exists()).toBe(true);
    });
});
