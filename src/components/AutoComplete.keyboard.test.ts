import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { countries, mountAuto, suggestions, type, type Wrapper } from '@/test/autoComplete';
import { unmountTracked } from '@/test/tracked';

// AutoComplete keyboard and focus: the chip keys, the first arrow and the container click, and the list keys.
// Everything here runs on the real clock, because Vue drops an event at a listener attached in the same
// millisecond the event was stamped, which a frozen fake clock makes of every bubbled or captured keydown.

afterEach(() => {
    unmountTracked();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('AutoComplete keyboard', () => {
    // Run against PrimeVue 4.5.5's AutoComplete in jsdom: one ArrowLeft from the empty input focuses the chip
    // container and highlights the last chip at once, because the input's keydown bubbles into the container's.
    describe('chip keyboard (PrimeVue onBackspaceKey, onArrowLeftKey, onMultipleContainerKeyDown)', () => {
        const three = [...countries, { name: 'Brazil', code: 'BR' }];

        // Vue drops an event at a listener attached in the same millisecond the event was stamped, which a frozen
        // fake clock makes every bubbled keydown; these tests need no timers, so they run on the real clock.
        beforeEach(() => {
            vi.useRealTimers();
        });

        async function press(code: string): Promise<void> {
            const target = document.activeElement as HTMLElement;
            target.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
            await nextTick();
        }

        function container(wrapper: Wrapper): HTMLElement {
            return wrapper.get('[data-slot=auto-complete]').element as HTMLElement;
        }

        function highlighted(wrapper: Wrapper): string | null {
            const id = container(wrapper).getAttribute('aria-activedescendant');
            return id ? (document.getElementById(id)?.textContent?.trim() ?? `missing ${id}`) : null;
        }

        it('removes the last value on Backspace in the empty input', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            wrapper.get('input').element.focus();
            await press('Backspace');
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([three.slice(0, 2)]);
            expect(wrapper.emitted('option-unselect')!.at(-1)![0]).toMatchObject({ value: three[2] });
        });

        it('leaves the values alone on Backspace while the input holds text', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            const field = wrapper.get('input').element;
            field.value = 'b';
            field.focus();
            await press('Backspace');
            expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        });

        it('moves from the empty input onto the last chip with ArrowLeft, then left along the chips', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            wrapper.get('input').element.focus();
            await press('ArrowLeft');
            expect(document.activeElement).toBe(container(wrapper));
            expect(highlighted(wrapper)).toBe('Brazil');
            expect(wrapper.findAll('[data-slot=auto-complete-chip]').map((chip) => chip.attributes('data-focused'))).toEqual([undefined, undefined, 'true']);
            await press('ArrowLeft');
            expect(highlighted(wrapper)).toBe('Austria');
            await press('ArrowLeft');
            await press('ArrowLeft');
            expect(highlighted(wrapper)).toBe('Australia');
        });

        it('returns to the input with ArrowRight past the last chip', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            wrapper.get('input').element.focus();
            await press('ArrowLeft');
            await press('ArrowLeft');
            await press('ArrowRight');
            expect(highlighted(wrapper)).toBe('Brazil');
            await press('ArrowRight');
            expect(document.activeElement).toBe(wrapper.get('input').element);
            expect(highlighted(wrapper)).toBeNull();
        });

        it('removes the highlighted chip on Backspace and refocuses the input', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            wrapper.get('input').element.focus();
            await press('ArrowLeft');
            await press('ArrowLeft');
            await press('Backspace');
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[three[0], three[2]]]);
            expect(document.activeElement).toBe(wrapper.get('input').element);
        });

        it('keeps the caret in the input on ArrowLeft while it holds text, or when there are no chips', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            const field = wrapper.get('input').element;
            field.value = 'b';
            field.focus();
            await press('ArrowLeft');
            expect(document.activeElement).toBe(field);
            expect(highlighted(wrapper)).toBeNull();
            const empty = mountAuto({ modelValue: [], multiple: true });
            empty.get('input').element.focus();
            await press('ArrowLeft');
            expect(document.activeElement).toBe(empty.get('input').element);
        });

        it('forgets the highlighted chip when the chip container loses focus', async () => {
            const wrapper = mountAuto({ modelValue: three, multiple: true });
            wrapper.get('input').element.focus();
            await press('ArrowLeft');
            container(wrapper).blur();
            await nextTick();
            expect(wrapper.findAll('[data-slot=auto-complete-chip]').some((chip) => chip.attributes('data-focused'))).toBe(false);
        });
    });

    // PrimeVue's autoOptionFocus is off: nothing is highlighted until an arrow key, and the first arrow goes to the
    // chosen suggestion (findFirstFocusedOptionIndex) unless the field was just clicked (onContainerClick's
    // `clicked`), when it goes to the first or last suggestion.
    describe('first arrow key and container click (PrimeVue onContainerClick, onArrowDownKey, onArrowUpKey)', () => {
        const three = [...countries, { name: 'Brazil', code: 'BR' }];

        beforeEach(() => {
            // Real clock: the anchor's capture listener and the input's own would share a frozen timestamp.
            vi.useRealTimers();
        });

        const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

        function highlighted(): string[] {
            return suggestions()
                .filter((option) => option.hasAttribute('data-highlighted'))
                .map((option) => option.textContent!.trim());
        }

        async function openThree(wrapper: Wrapper): Promise<HTMLInputElement> {
            const field = wrapper.get('input').element;
            field.focus();
            await type(wrapper, 'a');
            await wait();
            await wrapper.setProps({ suggestions: three });
            await wait(20);
            return field;
        }

        async function arrow(field: HTMLElement, code: 'ArrowDown' | 'ArrowUp'): Promise<void> {
            field.dispatchEvent(new KeyboardEvent('keydown', { key: code, code, bubbles: true, cancelable: true }));
            await wait(20);
        }

        it('highlights nothing when the list opens', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, delay: 0 });
            await openThree(wrapper);
            expect(suggestions()).toHaveLength(3);
            expect(highlighted()).toEqual([]);
        });

        it('sends the first ArrowDown to the chosen suggestion', async () => {
            const wrapper = mountAuto({ modelValue: [three[2]], multiple: true, delay: 0 });
            const field = await openThree(wrapper);
            await arrow(field, 'ArrowDown');
            expect(highlighted()).toEqual(['Brazil']);
        });

        it('sends the first ArrowDown to the first suggestion and ArrowUp to the last when nothing is chosen', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, delay: 0 });
            const field = await openThree(wrapper);
            await arrow(field, 'ArrowDown');
            expect(highlighted()).toEqual(['Australia']);
            const other = mountAuto({ modelValue: [], multiple: true, delay: 0 });
            wrapper.unmount();
            const otherField = await openThree(other);
            await arrow(otherField, 'ArrowUp');
            expect(highlighted()).toEqual(['Brazil']);
        });

        it('sends the first ArrowDown to the first suggestion after a click on the field, even with one chosen', async () => {
            const wrapper = mountAuto({ modelValue: [three[2]], multiple: true, delay: 0 });
            const field = await openThree(wrapper);
            wrapper.get('[data-slot=auto-complete]').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await arrow(field, 'ArrowDown');
            expect(highlighted()).toEqual(['Australia']);
        });

        it('focuses the input when the field around it is clicked', async () => {
            const wrapper = mountAuto({ modelValue: [three[0]], multiple: true });
            const chip = wrapper.get('[data-slot=auto-complete-chip]').element;
            chip.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            expect(document.activeElement).toBe(wrapper.get('input').element);
            (document.activeElement as HTMLElement).blur();
            wrapper.get('[data-slot=auto-complete]').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            expect(document.activeElement).toBe(wrapper.get('input').element);
        });

        it('does not take focus when disabled', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, disabled: true });
            wrapper.get('[data-slot=auto-complete]').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            expect(document.activeElement).not.toBe(wrapper.get('input').element);
        });
    });
});
