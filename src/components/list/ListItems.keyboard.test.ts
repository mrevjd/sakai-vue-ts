import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { press } from '@/test/typing';
import ListItems from './ListItems.vue';
import OrderList from './OrderList.vue';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
}

const items: Item[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: `Item ${id}` }));

function make(modelValue: Item[] = items) {
    return tracked(
        mount(OrderList<Item>, {
            props: { modelValue, dataKey: 'id' },
            slots: { option: `<template #option="{ option }">{{ option.name }}</template>` },
            attachTo: document.body
        })
    );
}

type Wrapper = ReturnType<typeof make>;
const listbox = (wrapper: Wrapper) => wrapper.get('[role=listbox]').element as HTMLElement;
const options = (wrapper: Wrapper) => wrapper.findAll('[data-slot=list-item]');
const selectedIds = (wrapper: Wrapper) => options(wrapper).flatMap((option, index) => (option.attributes('aria-selected') === 'true' ? [items[index]!.id] : []));

// The option PrimeVue's Listbox treats as focused: the list keeps DOM focus and points at it with aria-activedescendant.
function focusedIndex(wrapper: Wrapper): number {
    const active = listbox(wrapper).getAttribute('aria-activedescendant');
    return active === null ? -1 : options(wrapper).findIndex((option) => option.attributes('id') === active);
}

async function key(wrapper: Wrapper, name: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
    const { keydown } = press(listbox(wrapper), name, init);
    await nextTick();
    return keydown;
}

async function focusList(wrapper: Wrapper): Promise<void> {
    listbox(wrapper).focus();
    await nextTick();
}

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('List focus', () => {
    it('is one tab stop: the list takes focus and points at the first option, or the first selected one', async () => {
        const wrapper = make();
        expect(listbox(wrapper).getAttribute('tabindex')).toBe('0');
        expect(options(wrapper).every((option) => option.attributes('tabindex') === undefined)).toBe(true);
        await focusList(wrapper);
        expect(document.activeElement).toBe(listbox(wrapper));
        expect(focusedIndex(wrapper)).toBe(0);
        await options(wrapper)[1]!.trigger('click');
        await options(wrapper)[3]!.trigger('click');
        listbox(wrapper).blur();
        await nextTick();
        expect(focusedIndex(wrapper)).toBe(-1);
        await focusList(wrapper);
        expect(focusedIndex(wrapper)).toBe(1);
    });

    it('moves the focused option on mouse down and on hover while the list has focus', async () => {
        const wrapper = make();
        await options(wrapper)[2]!.trigger('mousemove');
        expect(focusedIndex(wrapper)).toBe(-1);
        await options(wrapper)[2]!.trigger('mousedown');
        await focusList(wrapper);
        expect(focusedIndex(wrapper)).toBe(2);
        await options(wrapper)[4]!.trigger('mousemove');
        expect(focusedIndex(wrapper)).toBe(4);
        await key(wrapper, 'ArrowUp');
        expect(focusedIndex(wrapper)).toBe(3);
    });
});

describe('List keyboard', () => {
    it('moves focus with ArrowUp, ArrowDown, Home and End without selecting', async () => {
        const wrapper = make();
        await focusList(wrapper);
        expect((await key(wrapper, 'ArrowDown')).defaultPrevented).toBe(true);
        expect(focusedIndex(wrapper)).toBe(1);
        await key(wrapper, 'End');
        expect(focusedIndex(wrapper)).toBe(4);
        await key(wrapper, 'ArrowDown');
        expect(focusedIndex(wrapper)).toBe(4);
        await key(wrapper, 'Home');
        expect(focusedIndex(wrapper)).toBe(0);
        await key(wrapper, 'ArrowUp');
        expect(focusedIndex(wrapper)).toBe(0);
        expect(selectedIds(wrapper)).toEqual([]);
    });

    it('toggles the focused option with Space, Enter and NumpadEnter, keeping the rest of the selection', async () => {
        const wrapper = make();
        await options(wrapper)[0]!.trigger('click');
        await focusList(wrapper);
        await key(wrapper, 'ArrowDown');
        expect((await key(wrapper, ' ')).defaultPrevented).toBe(true);
        expect(selectedIds(wrapper)).toEqual(['a', 'b']);
        await key(wrapper, 'Enter');
        expect(selectedIds(wrapper)).toEqual(['a']);
        await key(wrapper, 'Enter', { code: 'NumpadEnter' });
        expect(selectedIds(wrapper)).toEqual(['a', 'b']);
    });

    it('selects every option with Ctrl+A or Cmd+A, and again leaves them all selected', async () => {
        const wrapper = make();
        await focusList(wrapper);
        expect((await key(wrapper, 'a', { ctrlKey: true })).defaultPrevented).toBe(true);
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c', 'd', 'e']);
        await key(wrapper, 'a', { metaKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    it('extends a range with Shift+Arrow from the option focused when Shift went down', async () => {
        const wrapper = make();
        await options(wrapper)[4]!.trigger('click');
        await focusList(wrapper);
        await key(wrapper, 'Home');
        await key(wrapper, 'ArrowDown');
        await key(wrapper, 'ArrowDown');
        await key(wrapper, 'Shift', { code: 'ShiftLeft', shiftKey: true });
        await key(wrapper, 'ArrowUp', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['b', 'c']);
        await key(wrapper, 'ArrowUp', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c']);
        await key(wrapper, 'ArrowDown', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['b', 'c']);
        expect(focusedIndex(wrapper)).toBe(1);
    });

    it('without a Shift keydown first, takes the range from the nearest selected option', async () => {
        const wrapper = make();
        await options(wrapper)[0]!.trigger('click');
        await focusList(wrapper);
        await key(wrapper, 'ArrowDown', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b']);
    });

    it('selects to the first or last option with Shift+Ctrl+Home and Shift+Ctrl+End', async () => {
        const wrapper = make();
        await focusList(wrapper);
        await key(wrapper, 'ArrowDown');
        await key(wrapper, 'ArrowDown');
        await key(wrapper, 'Shift', { code: 'ShiftLeft', shiftKey: true });
        await key(wrapper, 'End', { shiftKey: true, ctrlKey: true });
        expect(selectedIds(wrapper)).toEqual(['c', 'd', 'e']);
        expect(focusedIndex(wrapper)).toBe(4);
        await key(wrapper, 'Home', { shiftKey: true, ctrlKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c']);
        await key(wrapper, 'End', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c']);
    });

    it('selects from the focused option to the nearest selected one with Shift+Space', async () => {
        const wrapper = make();
        await options(wrapper)[3]!.trigger('click');
        await focusList(wrapper);
        await key(wrapper, 'Home');
        await key(wrapper, ' ', { shiftKey: true });
        expect(selectedIds(wrapper)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('scrolls the first or last option into view with PageUp and PageDown without moving focus', async () => {
        const scrolled: Element[] = [];
        vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
            scrolled.push(this);
        });
        const wrapper = make();
        await focusList(wrapper);
        scrolled.length = 0;
        expect((await key(wrapper, 'PageDown')).defaultPrevented).toBe(true);
        await nextTick();
        expect(scrolled).toEqual([options(wrapper)[4]!.element]);
        await key(wrapper, 'PageUp');
        await nextTick();
        expect(scrolled.at(-1)).toBe(options(wrapper)[0]!.element);
        expect(focusedIndex(wrapper)).toBe(0);
    });

    it('swallows printable keys and, as PrimeVue with object options and no optionLabel, moves nothing on them', async () => {
        const wrapper = make();
        await focusList(wrapper);
        await key(wrapper, 'ArrowDown');
        expect((await key(wrapper, 'd')).defaultPrevented).toBe(true);
        expect(focusedIndex(wrapper)).toBe(1);
    });
});

describe('List type-ahead', () => {
    it('moves to the next option whose label starts with what was typed in the last 500ms', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const fruits = ['apple', 'banana', 'blueberry', 'cherry', 'blackcurrant'];
        const wrapper = tracked(mount(ListItems<string>, { props: { items: fruits, keyOf: (fruit: string) => fruit, selected: [], label: 'Fruit' }, attachTo: document.body }));
        const ul = wrapper.get('[role=listbox]').element as HTMLElement;
        const active = () => wrapper.findAll('[role=option]').findIndex((o) => o.attributes('id') === ul.getAttribute('aria-activedescendant'));
        ul.focus();
        await nextTick();
        press(ul, 'b');
        await nextTick();
        expect(active()).toBe(1);
        press(ul, 'l');
        await nextTick();
        expect(active()).toBe(2);
        vi.advanceTimersByTime(500);
        press(ul, 'b');
        await nextTick();
        // The search starts at the focused option itself, so a fresh "b" stays on blueberry.
        expect(active()).toBe(2);
        vi.advanceTimersByTime(500);
        press(ul, 'c');
        await nextTick();
        expect(active()).toBe(3);
    });
});
