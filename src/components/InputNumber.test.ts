import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { caret, press, typeText } from '@/test/typing';
import InputNumber from './InputNumber.vue';

// Expected text follows primevue/inputnumber 4.5.5 (onInputKeyDown, onInputKeyPress, insert, updateInput).
function mountField(props: Record<string, unknown> = {}) {
    const wrapper = tracked(mount(InputNumber, { props: { locale: 'en-US', ...props }, attachTo: document.body }));
    const input = wrapper.get('[data-slot=input-number-input]').element as HTMLInputElement;
    input.focus();
    return { wrapper, input };
}

const emitted = (wrapper: ReturnType<typeof mountField>['wrapper']) => wrapper.emitted('update:modelValue')?.map(([value]) => value);

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
});

describe('InputNumber', () => {
    it('is an empty spinbutton text field for an empty model, with no native number spinner', () => {
        const { input } = mountField({ modelValue: null });
        expect(input.type).toBe('text');
        expect(input.getAttribute('role')).toBe('spinbutton');
        expect(input.getAttribute('inputmode')).toBe('numeric');
        expect(input.value).toBe('');
        expect(input.hasAttribute('aria-valuenow')).toBe(false);
    });

    it('groups the digits as they are typed, keeps the caret after the last one, and commits on blur', async () => {
        const { wrapper, input } = mountField({ modelValue: null });
        typeText(input, '1234');
        expect(input.value).toBe('1,234');
        expect(input.selectionStart).toBe(5);
        expect(input.getAttribute('aria-valuenow')).toBe('1234');
        expect(emitted(wrapper)).toBeUndefined();
        input.blur();
        await nextTick();
        expect(emitted(wrapper)).toEqual([1234]);
        expect(input.value).toBe('1,234');
    });

    it('refuses e, plus, letters and a decimal sign in a whole-number field', () => {
        const { input } = mountField({ modelValue: null });
        for (const key of ['e', '+', 'x', '.']) {
            const { keypress } = press(input, key);
            expect(keypress?.defaultPrevented).toBe(true);
        }
        expect(input.value).toBe('');
        typeText(input, '12e3');
        expect(input.value).toBe('123');
    });

    it('leaves the mouse wheel and PageUp and PageDown to the browser', async () => {
        const { wrapper, input } = mountField({ modelValue: 5 });
        const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
        input.dispatchEvent(wheel);
        const { keydown: pageUp } = press(input, 'PageUp');
        const { keydown: pageDown } = press(input, 'PageDown');
        await nextTick();
        expect([wheel.defaultPrevented, pageUp.defaultPrevented, pageDown.defaultPrevented]).toEqual([false, false, false]);
        expect(input.value).toBe('5');
        expect(emitted(wrapper)).toBeUndefined();
    });

    it('spins by step with ArrowUp and ArrowDown and commits each step', async () => {
        const { wrapper, input } = mountField({ modelValue: 5, step: 2 });
        const { keydown } = press(input, 'ArrowUp');
        expect(keydown.defaultPrevented).toBe(true);
        expect(input.value).toBe('7');
        press(input, 'ArrowDown');
        press(input, 'ArrowDown');
        expect(input.value).toBe('3');
        expect(emitted(wrapper)).toEqual([7, 5, 3]);
    });

    it('spins a decimal step without floating point error', () => {
        const { input } = mountField({ modelValue: 0.1, step: 0.2, minFractionDigits: 1 });
        press(input, 'ArrowUp');
        expect(input.value).toBe('0.3');
        expect(input.getAttribute('inputmode')).toBe('decimal');
    });

    it('commits on Enter, held to min and max', async () => {
        const { wrapper, input } = mountField({ modelValue: null, min: 0, max: 10 });
        typeText(input, '25');
        press(input, 'Enter');
        expect(input.value).toBe('10');
        expect(emitted(wrapper)).toEqual([10]);
        expect(input.getAttribute('aria-valuemin')).toBe('0');
        expect(input.getAttribute('aria-valuemax')).toBe('10');
    });

    it('takes Home and End to min and max when they are set, and otherwise only keeps the caret', async () => {
        const bounded = mountField({ modelValue: 5, min: -3, max: 8 });
        press(bounded.input, 'Home');
        press(bounded.input, 'End');
        expect(emitted(bounded.wrapper)).toEqual([-3, 8]);
        const open = mountField({ modelValue: 5 });
        expect(press(open.input, 'Home').keydown.defaultPrevented).toBe(true);
        expect(emitted(open.wrapper)).toBeUndefined();
    });

    it('takes a minus sign only at the start, and none when min is not negative', () => {
        const { input } = mountField({ modelValue: 12 });
        caret(input, 1);
        press(input, '-');
        expect(input.value).toBe('12');
        caret(input, 0);
        press(input, '-');
        expect(input.value).toBe('-12');
        const positive = mountField({ modelValue: 12, min: 0 });
        caret(positive.input, 0);
        press(positive.input, '-');
        expect(positive.input.value).toBe('12');
    });

    it('turns a cleared field into 0 when allowEmpty is off', async () => {
        const { wrapper, input } = mountField({ modelValue: 7, allowEmpty: false });
        caret(input, 1);
        press(input, 'Backspace');
        expect(input.value).toBe('0');
        input.blur();
        await nextTick();
        expect(emitted(wrapper)).toEqual([0]);
    });

    it('backspaces over a group separator with the digit before it', () => {
        const { input } = mountField({ modelValue: 1234 });
        caret(input, 2);
        press(input, 'Backspace');
        expect(input.value).toBe('234');
        expect(input.selectionStart).toBe(0);
    });

    it('inserts a pasted number at the caret and ignores pasted text that is not one', () => {
        const { input } = mountField({ modelValue: null });
        const paste = (text: string) => {
            const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
            Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
            input.dispatchEvent(event);
            return event;
        };
        expect(paste('abc').defaultPrevented).toBe(true);
        expect(input.value).toBe('');
        paste('12345');
        expect(input.value).toBe('12,345');
    });

    it('emits input with the new value and the text before the edit', () => {
        const { wrapper, input } = mountField({ modelValue: 1 });
        caret(input, 1);
        press(input, '2');
        expect(wrapper.emitted('input')!.at(-1)![0]).toMatchObject({ value: 12, formattedValue: '1' });
    });

    it('leaves keys to the browser when readonly', () => {
        const { wrapper, input } = mountField({ modelValue: 5, readonly: true });
        expect(press(input, 'ArrowUp').keydown.defaultPrevented).toBe(false);
        expect(input.readOnly).toBe(true);
        expect(emitted(wrapper)).toBeUndefined();
    });

    it('steps the caret over characters that are not numerals with the arrow keys', () => {
        const { input } = mountField({ modelValue: 1, mode: 'currency', currency: 'USD' });
        expect(input.value).toBe('$1.00');
        caret(input, 1);
        expect(press(input, 'ArrowLeft').keydown.defaultPrevented).toBe(true);
        caret(input, 5);
        expect(press(input, 'ArrowRight').keydown.defaultPrevented).toBe(true);
        caret(input, 2);
        expect(press(input, 'ArrowRight').keydown.defaultPrevented).toBe(false);
    });

    it('moves the caret onto the number when the field is clicked', async () => {
        const { wrapper, input } = mountField({ modelValue: 1, mode: 'currency', currency: 'USD' });
        caret(input, 0);
        await wrapper.get('[data-slot=input-number-input]').trigger('click');
        expect(input.selectionStart).toBe(1);
    });

    describe('in currency mode', () => {
        it('formats as it is typed, overwrites the fraction digit by digit, and commits the number', async () => {
            const { wrapper, input } = mountField({ modelValue: null, mode: 'currency', currency: 'USD' });
            typeText(input, '1234');
            expect(input.value).toBe('$1,234.00');
            expect(input.selectionStart).toBe(6);
            typeText(input, '.5');
            expect(input.value).toBe('$1,234.50');
            expect(input.selectionStart).toBe(8);
            press(input, 'Backspace');
            expect(input.value).toBe('$1,234.00');
            expect(input.selectionStart).toBe(7);
            input.blur();
            await nextTick();
            expect(emitted(wrapper)).toEqual([1234]);
        });

        it('shows the model as currency', () => {
            expect(mountField({ modelValue: 70663.5, mode: 'currency', currency: 'USD' }).input.value).toBe('$70,663.50');
        });
    });

    describe('buttons', () => {
        it('has none without showButtons', () => {
            const { wrapper } = mountField({ modelValue: 1 });
            expect(wrapper.find('[data-slot=input-number-increment]').exists()).toBe(false);
            expect(wrapper.find('[data-slot=input-number-decrement]').exists()).toBe(false);
        });

        it('stacks an increment over a decrement button, out of the tab order and hidden from assistive technology', () => {
            const { wrapper } = mountField({ modelValue: 1, showButtons: true });
            const group = wrapper.get('[data-slot=input-number-button-group]');
            const buttons = group.findAll('button');
            expect(buttons.map((button) => button.attributes('data-slot'))).toEqual(['input-number-increment', 'input-number-decrement']);
            for (const button of buttons) {
                expect(button.attributes('tabindex')).toBe('-1');
                expect(button.attributes('aria-hidden')).toBe('true');
                expect(button.attributes('type')).toBe('button');
            }
        });

        it('puts the buttons either side of the field in the horizontal layout', () => {
            const { wrapper } = mountField({ modelValue: 1, showButtons: true, buttonLayout: 'horizontal' });
            expect(wrapper.find('[data-slot=input-number-button-group]').exists()).toBe(false);
            expect(wrapper.findAll('button').map((button) => button.attributes('data-slot'))).toEqual(['input-number-increment', 'input-number-decrement']);
        });

        it('spins on press, focusing the field, and repeats while held: after 500 ms, then every 40 ms', async () => {
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            const { wrapper, input } = mountField({ modelValue: 0, showButtons: true });
            input.blur();
            const increment = wrapper.get('[data-slot=input-number-increment]');
            const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
            increment.element.dispatchEvent(down);
            expect(down.defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(input);
            expect(input.value).toBe('1');
            vi.advanceTimersByTime(499);
            expect(input.value).toBe('1');
            vi.advanceTimersByTime(1);
            expect(input.value).toBe('2');
            vi.advanceTimersByTime(80);
            expect(input.value).toBe('4');
            await increment.trigger('mouseup');
            vi.advanceTimersByTime(200);
            expect(input.value).toBe('4');
            await wrapper.get('[data-slot=input-number-decrement]').trigger('mousedown');
            await wrapper.get('[data-slot=input-number-decrement]').trigger('mouseleave');
            vi.advanceTimersByTime(1000);
            expect(input.value).toBe('3');
            // The blur above commits the 0 first: InputNumber's onInputBlur always writes the model.
            expect(emitted(wrapper)).toEqual([0, 1, 2, 3, 4, 3]);
        });

        it('cannot be pressed at the bound it would pass', () => {
            const { wrapper } = mountField({ modelValue: 10, max: 10, min: 0, showButtons: true });
            expect(wrapper.get('[data-slot=input-number-increment]').attributes('data-disabled')).toBe('true');
            expect(wrapper.get('[data-slot=input-number-decrement]').attributes('data-disabled')).toBeUndefined();
        });
    });

    it('shows a clear icon while filled that empties the field and focuses it', async () => {
        const { wrapper, input } = mountField({ modelValue: 3, showClear: true });
        const clear = wrapper.get('[data-slot=input-number-clear]');
        expect((clear.element as HTMLElement).style.display).not.toBe('none');
        // Blurring first commits the 3, as onInputBlur always does, so the click has focus to give back.
        input.blur();
        await clear.trigger('click');
        expect(emitted(wrapper)).toEqual([3, null]);
        expect(document.activeElement).toBe(input);
        await wrapper.setProps({ modelValue: null });
        expect((wrapper.get('[data-slot=input-number-clear]').element as HTMLElement).style.display).toBe('none');
    });

    it('given only defaultValue, edits the field and emits value-change but not update:modelValue', () => {
        const { wrapper, input } = mountField({ defaultValue: 5 });
        expect(input.value).toBe('5');
        press(input, 'ArrowUp');
        expect(input.value).toBe('6');
        expect(wrapper.emitted('value-change')).toEqual([[6]]);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('puts its attributes on the root, as PrimeVue does, and its id on the input only through inputId', () => {
        const wrapper = tracked(mount(InputNumber, { props: { modelValue: 1, inputId: 'qty' }, attrs: { id: 'price', integeronly: '' } }));
        expect(wrapper.attributes('id')).toBe('price');
        expect(wrapper.attributes('integeronly')).toBe('');
        expect(wrapper.get('[data-slot=input-number-input]').attributes('id')).toBe('qty');
    });
});
