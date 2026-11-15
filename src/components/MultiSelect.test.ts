import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import MultiSelect from './MultiSelect.vue';
import { tracked, unmountTracked } from '@/test/tracked';

const options = [
    { name: 'Australia', code: 'AU' },
    { name: 'Brazil', code: 'BR' },
    { name: 'China', code: 'CN' }
];

// Restoring spies here, not at the end of a test, so a failing assertion cannot leave one installed.
afterEach(() => {
    unmountTracked();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

function mountMulti(props: Record<string, unknown>, slots?: Record<string, string>): ReturnType<typeof mount> {
    return tracked(mount(MultiSelect, { props: { modelValue: [], options, optionLabel: 'name', ...props }, slots, attachTo: document.body }));
}

async function open(wrapper: ReturnType<typeof mount>): Promise<void> {
    await wrapper.get('[data-slot=multi-select-trigger]').trigger('click');
    await nextTick();
}

function items(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=option]'));
}

function selectAll(): HTMLElement | null {
    return document.body.querySelector<HTMLElement>('[data-slot=multi-select-select-all]');
}

function filterInput(): HTMLInputElement {
    return document.body.querySelector<HTMLInputElement>('[data-slot=multi-select-content] input')!;
}

async function filterBy(text: string): Promise<void> {
    const input = filterInput();
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
}

describe('MultiSelect', () => {
    it('shows the placeholder, then chips for each picked option', async () => {
        const wrapper = mountMulti({ placeholder: 'Select Countries' });
        expect(wrapper.get('[data-slot=multi-select-trigger]').text()).toBe('Select Countries');
        await open(wrapper);
        items()[0]!.click();
        await nextTick();
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[options[0]]]);
        await wrapper.setProps({ modelValue: [options[0], options[2]] });
        expect(wrapper.findAll('[data-slot=multi-select-chip]').map((c) => c.text())).toEqual(['Australia', 'China']);
    });

    it('collapses to a count past maxSelectedLabels and offers select all', async () => {
        const wrapper = mountMulti({ modelValue: [options[0], options[1], options[2]], maxSelectedLabels: 2 });
        expect(wrapper.get('[data-slot=multi-select-trigger]').text()).toBe('3 items selected');
        await open(wrapper);
        selectAll()!.click();
        await nextTick();
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[]]);
    });

    it('removes a chip from its control without opening the list', async () => {
        const wrapper = mountMulti({ modelValue: [options[0], options[1]], display: 'chip' });
        await wrapper.findAll('[data-slot=multi-select-chip-remove]')[0]!.trigger('click');
        await nextTick();
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[options[1]]]);
        expect(wrapper.get('[data-slot=multi-select-trigger]').attributes('aria-expanded')).not.toBe('true');
        expect(items()).toHaveLength(0);
    });

    it('renders the option slot', async () => {
        const wrapper = mountMulti({}, { option: `<template #option="{ option }"><span data-testid="opt">{{ option.code }}</span></template>` });
        await open(wrapper);
        expect(Array.from(document.body.querySelectorAll('[data-testid=opt]')).map((el) => el.textContent)).toEqual(['AU', 'BR', 'CN']);
    });

    describe('toggle all (PrimeVue showToggleAll, onToggleAll, allSelected)', () => {
        it('shows the select-all checkbox by default, beside the filter in one header', async () => {
            const wrapper = mountMulti({ filter: true });
            await open(wrapper);
            const header = document.body.querySelector('[data-slot=multi-select-header]')!;
            expect(header.contains(selectAll())).toBe(true);
            expect(header.contains(filterInput())).toBe(true);
        });

        it('hides it for showToggleAll false and whenever a selectionLimit is set', async () => {
            const hidden = mountMulti({ showToggleAll: false });
            await open(hidden);
            expect(selectAll()).toBeNull();
            expect(document.body.querySelector('[data-slot=multi-select-header]')).toBeNull();
            hidden.unmount();
            const limited = mountMulti({ selectionLimit: 2 });
            await open(limited);
            expect(selectAll()).toBeNull();
        });

        it('selects only the options the filter leaves visible, and unchecking clears the whole value', async () => {
            const wrapper = mountMulti({ filter: true, modelValue: [options[0]] });
            await open(wrapper);
            await filterBy('chi');
            expect(items().map((item) => item.textContent?.trim())).toEqual(['China']);
            expect(selectAll()!.getAttribute('data-state')).toBe('unchecked');
            selectAll()!.click();
            await nextTick();
            // PrimeVue replaces the value with the visible options, dropping Australia, which the filter hides.
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[options[2]]]);
            await wrapper.setProps({ modelValue: [options[2]] });
            expect(selectAll()!.getAttribute('data-state')).toBe('checked');
            selectAll()!.click();
            await nextTick();
            expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([[]]);
        });

        it('takes a controlled selectAll and emits selectall-change instead of changing the value', async () => {
            const wrapper = mountMulti({ selectAll: true });
            await open(wrapper);
            expect(selectAll()!.getAttribute('data-state')).toBe('checked');
            selectAll()!.click();
            await nextTick();
            expect(wrapper.emitted('selectall-change')!.at(-1)![0]).toMatchObject({ checked: false });
            expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        });

        it('disables the unchosen options once selectionLimit is reached', async () => {
            const wrapper = mountMulti({ selectionLimit: 1, modelValue: [options[1]] });
            await open(wrapper);
            expect(items().map((item) => item.hasAttribute('data-disabled'))).toEqual([true, false, true]);
        });
    });

    describe('filter (PrimeVue FilterService contains)', () => {
        it('folds case and accents, has no placeholder unless given one, and keeps its text when reopened', async () => {
            const wrapper = mountMulti({ filter: true, options: [...options, { name: "Côte d'Ivoire", code: 'CI' }] });
            await open(wrapper);
            expect(filterInput().hasAttribute('placeholder')).toBe(false);
            await filterBy('COTE');
            expect(items().map((item) => item.textContent?.trim())).toEqual(["Côte d'Ivoire"]);
            expect(wrapper.emitted('filter')!.at(-1)![0]).toMatchObject({ value: 'COTE' });
            await open(wrapper);
            await open(wrapper);
            // resetFilterOnHide is off by default, so the list comes back filtered.
            expect(filterInput().value).toBe('COTE');
            expect(items()).toHaveLength(1);
        });

        it('clears its text on close with resetFilterOnHide', async () => {
            const wrapper = mountMulti({ filter: true, resetFilterOnHide: true });
            await open(wrapper);
            await filterBy('chi');
            await open(wrapper);
            await open(wrapper);
            expect(filterInput().value).toBe('');
            expect(items()).toHaveLength(3);
        });

        it('passes filterPlaceholder through', async () => {
            const wrapper = mountMulti({ filter: true, filterPlaceholder: 'Find' });
            await open(wrapper);
            expect(filterInput().getAttribute('placeholder')).toBe('Find');
        });
    });

    describe('list (PrimeVue scrollHeight)', () => {
        it('caps the items at scrollHeight (14rem by default) in a scrolling list that leaves the header outside', async () => {
            const wrapper = mountMulti({ filter: true });
            await open(wrapper);
            const list = document.body.querySelector<HTMLElement>('[data-slot=multi-select-list]')!;
            expect(list).not.toBeNull();
            expect(list.style.maxHeight).toBe('14rem');
            expect(list.className).toContain('overflow-auto');
            expect(Array.from(list.querySelectorAll('[role=option]'))).toEqual(items());
            expect(list.contains(document.body.querySelector('[data-slot=multi-select-header]'))).toBe(false);
            // The vendored panel's own 18rem cap with overflow hidden, which counted the header against it.
            expect(document.body.querySelector('[data-slot=multi-select-content]')!.className).not.toContain('max-h-72');
            await wrapper.setProps({ scrollHeight: '20rem' });
            expect(list.style.maxHeight).toBe('20rem');
        });

        it('scrolls the option the arrow keys reach into view', async () => {
            const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
            const wrapper = mountMulti({ filter: true });
            await open(wrapper);
            // Reka holds highlight scrolling back until its popper reports itself placed, which takes real frames.
            await new Promise((resolve) => setTimeout(resolve, 50));
            const field = filterInput();
            field.focus();
            for (let press = 0; press < 3; press++) field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }));
            await nextTick();
            const reached = items().find((item) => item.hasAttribute('data-highlighted'));
            expect(reached).toBeDefined();
            expect(scrolled.mock.contexts).toContain(reached);
        });
    });
});
