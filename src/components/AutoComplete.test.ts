import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import AutoComplete from './AutoComplete.vue';
import { tracked, unmountTracked } from '@/test/tracked';

const countries = [
    { name: 'Australia', code: 'AU' },
    { name: 'Austria', code: 'AT' }
];

type Wrapper = ReturnType<typeof mount<typeof AutoComplete>>;

function mountAuto(props: Record<string, unknown>): Wrapper {
    return tracked(mount(AutoComplete, { props: { suggestions: [], optionLabel: 'name', ...props }, attachTo: document.body }));
}

// Suggestions in the open panel, not the chips (which carry role=option inside their own listbox in multiple mode).
function suggestions(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[data-slot=combobox-content] [role=option]'));
}

function panel(): Element | null {
    return document.body.querySelector('[data-slot=combobox-content]');
}

async function type(wrapper: Wrapper, text: string): Promise<void> {
    await wrapper.get('input').setValue(text);
}

// PrimeVue hides its overlay on a zero-delay timer, so a hide shows only once that timer has run.
async function flush(): Promise<void> {
    vi.advanceTimersByTime(0);
    await nextTick();
    await nextTick();
}

async function openWith(wrapper: Wrapper, text: string, list: unknown[]): Promise<void> {
    await type(wrapper, text);
    vi.advanceTimersByTime(300);
    await wrapper.setProps({ suggestions: list });
    await nextTick();
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('AutoComplete', () => {
    it('emits complete with the typed query and lists the suggestions the parent supplies', async () => {
        const wrapper = mountAuto({ modelValue: [], multiple: true, placeholder: 'Search' });
        await type(wrapper, 'au');
        vi.advanceTimersByTime(300);
        expect(wrapper.emitted('complete')!.at(-1)).toEqual([{ query: 'au' }]);
        await wrapper.setProps({ suggestions: countries });
        await nextTick();
        const options = suggestions();
        expect(options.map((o) => o.textContent?.trim())).toEqual(['Australia', 'Austria']);
        options[1]!.click();
        await nextTick();
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[countries[1]]]);
    });

    it('renders chips for a multiple value and removes one from its button', async () => {
        const wrapper = mountAuto({ modelValue: countries, multiple: true, display: 'chip' });
        expect(wrapper.findAll('[data-slot=auto-complete-chip]').map((c) => c.text())).toEqual(['Australia', 'Austria']);
        await wrapper.findAll('[aria-label="Remove Australia"]')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[countries[1]]]);
    });

    it('shows the dropdown button only when asked', () => {
        expect(mountAuto({ modelValue: null }).find('[data-slot=auto-complete-dropdown]').exists()).toBe(false);
        expect(mountAuto({ modelValue: null, dropdown: true }).find('[data-slot=auto-complete-dropdown]').exists()).toBe(true);
    });

    describe('searching (PrimeVue onInput and search)', () => {
        it('waits 300ms after the last keystroke before emitting complete', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await type(wrapper, 'a');
            vi.advanceTimersByTime(200);
            await type(wrapper, 'au');
            vi.advanceTimersByTime(299);
            expect(wrapper.emitted('complete')).toBeUndefined();
            vi.advanceTimersByTime(1);
            expect(wrapper.emitted('complete')).toEqual([[{ query: 'au' }]]);
        });

        it('honours delay and minLength', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, delay: 50, minLength: 2 });
            await type(wrapper, 'a');
            vi.advanceTimersByTime(500);
            expect(wrapper.emitted('complete')).toBeUndefined();
            await type(wrapper, 'au');
            vi.advanceTimersByTime(50);
            expect(wrapper.emitted('complete')).toEqual([[{ query: 'au' }]]);
        });

        it('does not search whitespace-only text', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await type(wrapper, '  ');
            vi.advanceTimersByTime(1000);
            expect(wrapper.emitted('complete')).toBeUndefined();
        });

        it('opens only when suggestions answer a search, so no empty message shows while the parent searches', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await type(wrapper, 'au');
            await nextTick();
            expect(panel()).toBeNull();
            vi.advanceTimersByTime(300);
            await nextTick();
            expect(panel()).toBeNull();
            expect(document.body.textContent).not.toContain('No results found');
            await wrapper.setProps({ suggestions: [] });
            await nextTick();
            expect(panel()).not.toBeNull();
            expect(panel()!.textContent).toContain('No results found');
        });

        it('ignores new suggestions that no search asked for', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await wrapper.setProps({ suggestions: countries });
            await nextTick();
            expect(panel()).toBeNull();
        });

        it('closes the list, cancels a pending search and emits clear when the text is emptied', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await openWith(wrapper, 'au', countries);
            expect(panel()).not.toBeNull();
            await type(wrapper, 'aus');
            await type(wrapper, '');
            await flush();
            vi.advanceTimersByTime(1000);
            expect(panel()).toBeNull();
            expect(wrapper.emitted('clear')).toHaveLength(1);
            expect(wrapper.emitted('complete')).toEqual([[{ query: 'au' }]]);
        });

        it('writes the typed text to a single model, as PrimeVue does, and an empty text writes an empty string', async () => {
            const wrapper = mountAuto({ modelValue: { name: 'Ada' } });
            expect(wrapper.get('input').element.value).toBe('Ada');
            await type(wrapper, 'Al');
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['Al']);
            await type(wrapper, '');
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['']);
            expect(wrapper.emitted('clear')).toHaveLength(1);
            vi.advanceTimersByTime(1000);
            expect(wrapper.emitted('complete')).toBeUndefined();
        });

        it('does not open on focus, even with suggestions from an earlier search', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await openWith(wrapper, 'au', countries);
            (document.activeElement as HTMLElement | null)?.blur();
            await wrapper.get('input').trigger('keydown', { key: 'Escape', code: 'Escape' });
            await flush();
            expect(panel()).toBeNull();
            wrapper.get('input').element.focus();
            await wrapper.get('input').trigger('focus');
            await flush();
            expect(panel()).toBeNull();
            expect(wrapper.emitted('complete')).toHaveLength(1);
        });

        it('does not search again on focus once a search has opened the list, as show() marks the field dirty', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, completeOnFocus: true });
            const field = wrapper.get('input').element;
            field.focus();
            await type(wrapper, 'au');
            await nextTick();
            // Leaving before the search fires clears dirty; the answer arriving afterwards sets it again.
            field.blur();
            vi.advanceTimersByTime(300);
            expect(wrapper.emitted('complete')).toEqual([[{ query: '' }], [{ query: 'au' }]]);
            await wrapper.setProps({ suggestions: countries });
            await nextTick();
            field.focus();
            expect(wrapper.emitted('complete')).toHaveLength(2);
        });

        it('searches the current text on first focus with completeOnFocus', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, completeOnFocus: true });
            await wrapper.get('input').trigger('focus');
            expect(wrapper.emitted('complete')).toEqual([[{ query: '' }]]);
        });
    });

    describe('dropdown button (PrimeVue onDropdownClick)', () => {
        it('searches blank at once when closed, and opens when the suggestions arrive', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, dropdown: true });
            await wrapper.get('[data-slot=auto-complete-dropdown]').trigger('click');
            expect(wrapper.emitted('complete')).toEqual([[{ query: '' }]]);
            expect(wrapper.emitted('dropdown-click')).toHaveLength(1);
            expect(document.activeElement).toBe(wrapper.get('input').element);
            await nextTick();
            expect(panel()).toBeNull();
            await wrapper.setProps({ suggestions: countries });
            await nextTick();
            expect(suggestions()).toHaveLength(2);
        });

        it('closes an open list without searching again', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, dropdown: true });
            await openWith(wrapper, 'au', countries);
            await wrapper.get('[data-slot=auto-complete-dropdown]').trigger('click');
            await flush();
            expect(panel()).toBeNull();
            expect(wrapper.emitted('complete')).toHaveLength(1);
            await wrapper.setProps({ suggestions: [...countries] });
            await nextTick();
            expect(panel()).toBeNull();
        });

        it('searches the current text with dropdownMode current', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true, dropdown: true, dropdownMode: 'current' });
            wrapper.get('input').element.value = 'br';
            await wrapper.get('[data-slot=auto-complete-dropdown]').trigger('click');
            expect(wrapper.emitted('complete')).toEqual([[{ query: 'br' }]]);
        });
    });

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

    describe('suggestion list', () => {
        it('caps the items at scrollHeight (14rem by default) in a scrolling list, with no cap on the panel itself', async () => {
            const wrapper = mountAuto({ modelValue: [], multiple: true });
            await openWith(wrapper, 'au', countries);
            const list = panel()!.querySelector<HTMLElement>('[data-slot=auto-complete-list]')!;
            expect(list).not.toBeNull();
            expect(list.style.maxHeight).toBe('14rem');
            expect(list.className).toContain('overflow-auto');
            expect(Array.from(list.querySelectorAll('[role=option]'))).toEqual(suggestions());
            // The vendored panel's own 18rem cap with overflow hidden is what clipped the 242 countries.
            expect(panel()!.className).not.toContain('max-h-72');
            await wrapper.setProps({ scrollHeight: '20rem' });
            expect(list.style.maxHeight).toBe('20rem');
        });

        it('scrolls the suggestion the arrow keys reach into view', async () => {
            // Reka holds highlight scrolling back until its popper reports itself placed, which takes real frames.
            vi.useRealTimers();
            const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
            const wrapper = mountAuto({ modelValue: [], multiple: true, delay: 0 });
            await type(wrapper, 'au');
            await new Promise((resolve) => setTimeout(resolve, 0));
            await wrapper.setProps({ suggestions: countries });
            await new Promise((resolve) => setTimeout(resolve, 50));
            const field = wrapper.get('input').element;
            field.focus();
            field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
            field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
            await nextTick();
            const reached = suggestions().find((option) => option.hasAttribute('data-highlighted'));
            expect(reached).toBeDefined();
            expect(scrolled.mock.contexts).toContain(reached);
            scrolled.mockRestore();
        });

        it('marks the suggestions already chosen with the selected style', async () => {
            const wrapper = mountAuto({ modelValue: [countries[1]], multiple: true });
            await openWith(wrapper, 'au', countries);
            const [first, second] = suggestions();
            expect(first!.getAttribute('aria-selected')).toBe('false');
            expect(second!.getAttribute('aria-selected')).toBe('true');
            expect(second!.getAttribute('data-state')).toBe('checked');
            // PrimeVue's p-autocomplete-option-selected: a style keyed on the checked state, apart from the highlight.
            expect(second!.className).toMatch(/data-\[state=checked\]:bg-/);
        });
    });

    describe('picking (PrimeVue onOptionSelect)', () => {
        it('adds a new pick in multiple mode, clears the text and closes the list', async () => {
            const wrapper = mountAuto({ modelValue: [countries[0]], multiple: true });
            await openWith(wrapper, 'au', countries);
            suggestions()[1]!.click();
            await flush();
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[countries[0], countries[1]]]);
            expect(wrapper.emitted('option-select')!.at(-1)![0]).toMatchObject({ value: countries[1] });
            expect(wrapper.get('input').element.value).toBe('');
            expect(panel()).toBeNull();
        });

        it('leaves the model alone when an already-selected suggestion is clicked again, and closes the list', async () => {
            const wrapper = mountAuto({ modelValue: [countries[0]], multiple: true });
            await openWith(wrapper, 'au', countries);
            suggestions()[0]!.click();
            await flush();
            expect(wrapper.emitted('update:modelValue')).toBeUndefined();
            expect(panel()).toBeNull();
        });

        it('keeps a single value when its suggestion is clicked again', async () => {
            const wrapper = mountAuto({ modelValue: countries[0] });
            await openWith(wrapper, 'Au', countries);
            suggestions()[0]!.click();
            await flush();
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([countries[0]]);
            expect(wrapper.get('input').element.value).toBe('Australia');
            expect(panel()).toBeNull();
        });
    });
});
