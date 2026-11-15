import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import StarRating from './StarRating.vue';

// PrimeVue's Rating is a group of native radios sharing a name (primevue/rating 4.5.5). Its arrow keys are the
// browser's, run in Chromium against the main build: Right and Down check the next star, Left and Up the previous,
// wrapping at both ends, and from no rating the focused first star moves on to star 2 (Left goes to star 5).
const radios = (wrapper: ReturnType<typeof mountRating>) => wrapper.findAll('input[type=radio]').map((radio) => radio.element as HTMLInputElement);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mountRating(props: Record<string, unknown>, slots: Record<string, (scope: any) => unknown> = {}) {
    return tracked(mount(StarRating, { props, slots, attachTo: document.body }));
}

function key(target: HTMLElement, name: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
}

const last = (wrapper: ReturnType<typeof mountRating>) => wrapper.emitted('update:modelValue')?.at(-1)?.[0];

afterEach(unmountTracked);

describe('StarRating', () => {
    it('renders one radio per star in one named group, with PrimeVue labels, and marks the filled ones', () => {
        const wrapper = mountRating({ modelValue: 3 });
        const inputs = radios(wrapper);
        expect(inputs).toHaveLength(5);
        expect(inputs.map((input) => input.checked)).toEqual([false, false, true, false, false]);
        expect(new Set(inputs.map((input) => input.name)).size).toBe(1);
        expect(inputs[0]!.name).not.toBe('');
        expect(inputs.map((input) => input.getAttribute('aria-label'))).toEqual(['1 star', '2 stars', '3 stars', '4 stars', '5 stars']);
        expect(wrapper.findAll('[data-filled=true]')).toHaveLength(3);
    });

    it('gives each rating its own group name', () => {
        expect(radios(mountRating({ modelValue: null }))[0]!.name).not.toBe(radios(mountRating({ modelValue: null }))[0]!.name);
    });

    it('emits the clicked value, focuses its radio, and clears when the current value is clicked again', async () => {
        const wrapper = mountRating({ modelValue: 3 });
        const options = wrapper.findAll('[data-slot=star-rating-option]');
        await options[4]!.trigger('click');
        expect(last(wrapper)).toBe(5);
        expect(document.activeElement).toBe(radios(wrapper)[4]);
        expect(wrapper.emitted('change')!.at(-1)![0]).toMatchObject({ value: 5 });
        await wrapper.setProps({ modelValue: 5 });
        await options[4]!.trigger('click');
        expect(last(wrapper)).toBeNull();
    });

    it('moves from the focused star with ArrowRight and ArrowDown to the next, wrapping after the last', async () => {
        const wrapper = mountRating({ modelValue: null });
        const inputs = radios(wrapper);
        inputs[0]!.focus();
        expect(key(inputs[0]!, 'ArrowRight').defaultPrevented).toBe(true);
        expect(last(wrapper)).toBe(2);
        expect(document.activeElement).toBe(inputs[1]);
        await wrapper.setProps({ modelValue: 2 });
        key(inputs[1]!, 'ArrowDown');
        expect(last(wrapper)).toBe(3);
        expect(document.activeElement).toBe(inputs[2]);
        await wrapper.setProps({ modelValue: 5 });
        inputs[4]!.focus();
        key(inputs[4]!, 'ArrowRight');
        expect(last(wrapper)).toBe(1);
        expect(document.activeElement).toBe(inputs[0]);
    });

    it('moves with ArrowLeft and ArrowUp to the previous star, wrapping before the first', async () => {
        const wrapper = mountRating({ modelValue: null });
        const inputs = radios(wrapper);
        inputs[0]!.focus();
        key(inputs[0]!, 'ArrowLeft');
        expect(last(wrapper)).toBe(5);
        expect(document.activeElement).toBe(inputs[4]);
        await wrapper.setProps({ modelValue: 5 });
        key(inputs[4]!, 'ArrowUp');
        expect(last(wrapper)).toBe(4);
        await wrapper.setProps({ modelValue: 1 });
        inputs[0]!.focus();
        key(inputs[0]!, 'ArrowUp');
        expect(last(wrapper)).toBe(5);
    });

    it('keeps a readonly rating focusable, as its radios are in PrimeVue, but unchanged by keys and clicks', async () => {
        const wrapper = mountRating({ modelValue: 2, readonly: true });
        const inputs = radios(wrapper);
        expect(inputs.every((input) => !input.disabled && input.tabIndex === 0)).toBe(true);
        inputs[1]!.focus();
        expect(key(inputs[1]!, 'ArrowRight').defaultPrevented).toBe(true);
        await wrapper.findAll('[data-slot=star-rating-option]')[0]!.trigger('click');
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        inputs[3]!.dispatchEvent(click);
        expect(click.defaultPrevented).toBe(true);
        // A cancelled click leaves the clicked radio unchecked. The browser also gives the check back to the star
        // that had it, which jsdom does not do (its canceled activation restores only the clicked radio).
        expect(inputs[3]!.checked).toBe(false);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('disables its radios when disabled', async () => {
        const wrapper = mountRating({ modelValue: 2, disabled: true });
        expect(radios(wrapper).every((input) => input.disabled)).toBe(true);
        await wrapper.findAll('[data-slot=star-rating-option]')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('renders the stars count it is given', () => {
        expect(radios(mountRating({ modelValue: null, stars: 10 }))).toHaveLength(10);
    });

    it('draws onIcon and offIcon classes in place of the stars', () => {
        const wrapper = mountRating({ modelValue: 2, onIcon: 'my-on', offIcon: 'my-off' });
        expect(wrapper.findAll('span.my-on')).toHaveLength(2);
        expect(wrapper.findAll('span.my-off')).toHaveLength(3);
    });

    // PrimeVue's onicon and officon slots get the star's value and a toggleCallback that runs its onChange, which goes
    // through onOptionSelect: an already selected star is cleared.
    it('gives the icon slots the value and a toggleCallback that selects, or clears the selected star', async () => {
        const wrapper = mountRating(
            { modelValue: 2 },
            {
                onicon: ({ value, toggleCallback }: { value: number; toggleCallback: (event: Event) => void }) => h('i', { 'data-on': value, onClick: (event: Event) => (event.stopPropagation(), toggleCallback(event)) }),
                officon: ({ value, toggleCallback }: { value: number; toggleCallback: (event: Event) => void }) => h('i', { 'data-off': value, onClick: (event: Event) => (event.stopPropagation(), toggleCallback(event)) })
            }
        );
        expect(wrapper.findAll('[data-on]').map((icon) => icon.attributes('data-on'))).toEqual(['1', '2']);
        expect(wrapper.findAll('[data-off]').map((icon) => icon.attributes('data-off'))).toEqual(['3', '4', '5']);
        await wrapper.get('[data-off="4"]').trigger('click');
        expect(last(wrapper)).toBe(4);
        await wrapper.setProps({ modelValue: 4 });
        await wrapper.get('[data-on="4"]').trigger('click');
        expect(last(wrapper)).toBeNull();
    });

    it('emits focus and blur from its radios, and change and value-change with each new value', async () => {
        const wrapper = mountRating({ modelValue: null });
        const inputs = radios(wrapper);
        inputs[0]!.focus();
        key(inputs[0]!, 'ArrowRight');
        inputs[1]!.blur();
        expect(wrapper.emitted('focus')!.length).toBeGreaterThanOrEqual(1);
        expect(wrapper.emitted('blur')!.length).toBeGreaterThanOrEqual(1);
        expect(wrapper.emitted('change')!.at(-1)![0]).toMatchObject({ value: 2 });
        expect(wrapper.emitted('value-change')).toEqual([[2]]);
    });

    it('falls back to five stars when stars is not a finite number', () => {
        expect(radios(mountRating({ modelValue: null, stars: Number.NaN }))).toHaveLength(5);
        expect(radios(mountRating({ modelValue: null, stars: 0 }))).toHaveLength(1);
    });
});
