import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { caret, press, typeText } from '@/test/typing';
import InputNumber from './InputNumber.vue';

// Branches of primevue/inputnumber 4.5.5 beyond the basics in InputNumber.test.ts. The suffix, fraction, Delete and
// de-DE traces were also run against PrimeVue's own InputNumber in jsdom (a throwaway harness outside the repo).
// Slot functions take the scope each slot is given, typed loosely here per test.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mountField(props: Record<string, unknown> = {}, slots: Record<string, (scope: any) => unknown> = {}) {
    const wrapper = tracked(mount(InputNumber, { props: { locale: 'en-US', ...props }, slots, attachTo: document.body }));
    const input = wrapper.get('[data-slot=input-number-input]').element as HTMLInputElement;
    input.focus();
    return { wrapper, input };
}

const emitted = (wrapper: ReturnType<typeof mountField>['wrapper']) => wrapper.emitted('update:modelValue')?.map(([value]) => value);

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
});

describe('InputNumber editing with affixes, Delete and locales', () => {
    it('moves a Backspace at the very end over the suffix before deleting', () => {
        const { input } = mountField({ modelValue: 12, suffix: ' km' });
        expect(input.value).toBe('12 km');
        caret(input, 5);
        press(input, 'Backspace');
        expect(input.value).toBe('1 km');
        expect(input.selectionStart).toBe(1);
    });

    it('keeps a typed decimal sign and fraction ahead of the suffix', () => {
        const { input } = mountField({ modelValue: null, suffix: ' km', maxFractionDigits: 2 });
        typeText(input, '1.');
        expect(input.value).toBe('1. km');
        typeText(input, '5');
        expect(input.value).toBe('1.5 km');
        expect(input.selectionStart).toBe(3);
    });

    it('steps a typed digit over the prefix', () => {
        const { input } = mountField({ modelValue: null, prefix: '~' });
        typeText(input, '42');
        expect(input.value).toBe('~42');
        expect(input.selectionStart).toBe(3);
    });

    it('deletes forward, a group separator with the digit after it', () => {
        const { input } = mountField({ modelValue: 1234 });
        caret(input, 1);
        press(input, 'Delete');
        expect([input.value, input.selectionStart]).toEqual(['134', 1]);
        caret(input, 1);
        press(input, 'Delete');
        expect([input.value, input.selectionStart]).toEqual(['14', 1]);
    });

    it('edits in a German locale: point groups, comma is the decimal sign, a typed point is refused', () => {
        const { input } = mountField({ modelValue: null, locale: 'de-DE', maxFractionDigits: 2 });
        typeText(input, '1234');
        expect(input.value).toBe('1.234');
        press(input, 'Backspace');
        typeText(input, ',5.');
        expect(input.value).toBe('123,5');
    });
});

describe('InputNumber keys and focus', () => {
    it('puts back an edit made with Ctrl or Meta held (a cut), and lets the next plain edit through', async () => {
        const { input } = mountField({ modelValue: 1234 });
        press(input, 'x', { ctrlKey: true });
        input.value = '1,2';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(input.value).toBe('1,234');
        press(input, 'z', { metaKey: true });
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(input.value).toBe('1,234');
        input.value = '9';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(input.value).toBe('9');
    });

    it('commits on Tab', () => {
        const { wrapper, input } = mountField({ modelValue: null });
        typeText(input, '0042');
        press(input, 'Tab');
        expect(input.value).toBe('42');
        expect(emitted(wrapper)).toEqual([42]);
    });

    it('spins no further than min and max', () => {
        const top = mountField({ modelValue: 3, min: 0, max: 3 });
        press(top.input, 'ArrowUp');
        expect([top.input.value, emitted(top.wrapper)]).toEqual(['3', [3]]);
        const bottom = mountField({ modelValue: 0, min: 0, max: 3 });
        press(bottom.input, 'ArrowDown');
        expect([bottom.input.value, emitted(bottom.wrapper)]).toEqual(['0', [0]]);
    });

    it('selects the text on focus with highlightOnFocus, and not without it', async () => {
        const plain = tracked(mount(InputNumber, { props: { modelValue: 1234, locale: 'en-US' }, attachTo: document.body }));
        const plainInput = plain.get('input').element as HTMLInputElement;
        plainInput.setSelectionRange(2, 2);
        plainInput.focus();
        expect([plainInput.selectionStart, plainInput.selectionEnd]).toEqual([2, 2]);
        const highlight = tracked(mount(InputNumber, { props: { modelValue: 1234, locale: 'en-US', highlightOnFocus: true }, attachTo: document.body }));
        const input = highlight.get('input').element as HTMLInputElement;
        input.focus();
        expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    });
});

describe('InputNumber buttons', () => {
    it('spins with Space, Enter and NumpadEnter on a spin button and stops on keyup', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const { wrapper, input } = mountField({ modelValue: 0, showButtons: true });
        const increment = wrapper.get('[data-slot=input-number-increment]');
        const decrement = wrapper.get('[data-slot=input-number-decrement]');
        await increment.trigger('keydown', { code: 'Space' });
        await increment.trigger('keyup', { code: 'Space' });
        await increment.trigger('keydown', { code: 'NumpadEnter' });
        await increment.trigger('keyup', { code: 'NumpadEnter' });
        await decrement.trigger('keydown', { code: 'Enter' });
        await decrement.trigger('keyup', { code: 'Enter' });
        await increment.trigger('keydown', { code: 'KeyA' });
        vi.advanceTimersByTime(1000);
        expect(input.value).toBe('1');
        expect(emitted(wrapper)).toEqual([1, 2, 1]);
    });

    it('drops its hold timer when it unmounts mid-hold', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const { wrapper } = mountField({ modelValue: 0, showButtons: true });
        await wrapper.get('[data-slot=input-number-increment]').trigger('mousedown');
        wrapper.unmount();
        // A live hold timer would fire and schedule the next 40 ms repeat; a cleared one schedules nothing.
        const schedule = vi.spyOn(globalThis, 'setTimeout');
        vi.advanceTimersByTime(2000);
        expect(schedule).not.toHaveBeenCalled();
        schedule.mockRestore();
    });

    // Run against PrimeVue's InputNumber in jsdom: a field that starts empty holds undefined (BaseEditableHolder's
    // $formDefaultValue watcher), which compares false; once a blur writes null, null counts as 0.
    it('disables increment at max and decrement at min by PrimeVue arithmetic, a written null counting as 0', async () => {
        const { wrapper, input } = mountField({ modelValue: null, max: 0, min: 5, showButtons: true });
        const disabled = () => ['increment', 'decrement'].map((kind) => wrapper.get(`[data-slot=input-number-${kind}]`).attributes('data-disabled'));
        expect(disabled()).toEqual([undefined, undefined]);
        input.blur();
        await nextTick();
        expect(disabled()).toEqual(['true', 'true']);
        const open = mountField({ modelValue: null, max: 10, min: -1, showButtons: true });
        expect(open.wrapper.get('[data-slot=input-number-increment]').attributes('data-disabled')).toBeUndefined();
        expect(open.wrapper.get('[data-slot=input-number-decrement]').attributes('data-disabled')).toBeUndefined();
    });

    it('puts the increment button above and the decrement below the field in the vertical layout, with no clear icon', () => {
        const { wrapper } = mountField({ modelValue: 1, showButtons: true, buttonLayout: 'vertical', showClear: true });
        const children = [...wrapper.element.children].map((child) => child.getAttribute('data-slot'));
        expect(children).toEqual(['input-number-input', 'input-number-increment', 'input-number-decrement']);
        expect(wrapper.attributes('data-layout')).toBe('vertical');
    });

    it('takes custom buttons with their listeners, custom icons and an icon class', async () => {
        const { wrapper, input } = mountField(
            { modelValue: 0, showButtons: true, decrementButtonIcon: 'my-minus' },
            {
                incrementbutton: ({ listeners }: { listeners: Record<string, (event: Event) => void> }) => h('button', { 'data-testid': 'up', onMousedown: listeners.mousedown, onMouseup: listeners.mouseup }, 'up'),
                decrementicon: () => h('i', { 'data-testid': 'down-icon' })
            }
        );
        await wrapper.get('[data-testid=up]').trigger('mousedown');
        await wrapper.get('[data-testid=up]').trigger('mouseup');
        expect(input.value).toBe('1');
        expect(wrapper.find('[data-testid=down-icon]').exists()).toBe(true);
        const iconOnly = mountField({ modelValue: 0, showButtons: true, incrementButtonIcon: 'my-plus' });
        expect(iconOnly.wrapper.find('[data-slot=input-number-increment] span.my-plus').exists()).toBe(true);
    });

    it('hands the clear icon slot a callback that empties the field', async () => {
        const { wrapper } = mountField({ modelValue: 5, showClear: true }, { clearicon: ({ clearCallback }: { clearCallback: () => void }) => h('button', { 'data-testid': 'clear', onClick: clearCallback }) });
        await wrapper.get('[data-testid=clear]').trigger('click');
        await nextTick();
        expect(emitted(wrapper)!.at(-1)).toBeNull();
    });

    it('accepts an object for inputClass', () => {
        const { input } = mountField({ modelValue: 1, inputClass: { 'my-field': true, 'not-me': false } });
        expect(input.classList.contains('my-field')).toBe(true);
        expect(input.classList.contains('not-me')).toBe(false);
    });
});
