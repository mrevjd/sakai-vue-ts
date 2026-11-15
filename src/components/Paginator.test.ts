import { mount } from '@vue/test-utils';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import Paginator from './Paginator.vue';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function keydown(target: Element, key: string): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

function openOptions(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role=listbox] [role=option]'));
}

// Picks a Select option the way a keyboard user does: Enter on the trigger, then Enter on the option.
async function pick(box: Element, label: string): Promise<string[]> {
    (box as HTMLElement).focus();
    keydown(box, 'Enter');
    await settle();
    const labels = openOptions().map((option) => option.textContent!.trim());
    const option = openOptions().find((candidate) => candidate.textContent!.trim() === label);
    expect(option, `no option ${label}`).toBeTruthy();
    keydown(option!, 'Enter');
    await settle();
    await nextTick();
    return labels;
}

// The accessible names of the paginator's controls in DOM order, so a test can read the template's order.
function parts(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper
        .get('[data-slot=paginator]')
        .findAll('[aria-label], [data-testid=data-table-report]')
        .map((part) => part.attributes('aria-label') ?? 'report');
}

const pageLabels = (wrapper: ReturnType<typeof mount>): string[] => wrapper.findAll('[aria-label^="Page "]').map((link) => link.text());

describe('Paginator', () => {
    // jsdom lacks pointer capture, which Reka's Select trigger calls.
    const proto = Element.prototype as Partial<Pick<Element, 'hasPointerCapture' | 'releasePointerCapture'>>;
    const stubbed = !proto.hasPointerCapture;
    beforeAll(() => {
        if (!stubbed) return;
        proto.hasPointerCapture = () => false;
        proto.releasePointerCapture = () => undefined;
    });
    afterAll(() => {
        if (!stubbed) return;
        delete proto.hasPointerCapture;
        delete proto.releasePointerCapture;
    });

    describe('dropdowns', () => {
        // PrimeVue's Select overlay opens below its field, left edges aligned; Reka's default item-aligned mode lays
        // the list over the trigger instead, and only popper placement reports a side and an alignment.
        it.each(['Rows per page', 'Jump to page dropdown'])('opens the %s list below the field, aligned to its start', async (label) => {
            const wrapper = mount(Paginator, { props: { pageCount: 5, total: 50, page: 0, pageSize: 10, pageSizeOptions: [5, 10], template: 'RowsPerPageDropdown JumpToPageDropdown' }, attachTo: document.body });
            const trigger = wrapper.get(`[aria-label="${label}"]`).element as HTMLElement;
            trigger.focus();
            keydown(trigger, 'Enter');
            await settle();
            const content = document.body.querySelector('[data-slot=select-content]')!;
            expect(content.getAttribute('data-side')).toBe('bottom');
            expect(content.getAttribute('data-align')).toBe('start');
            keydown(openOptions()[0]!, 'Escape');
            await settle();
            wrapper.unmount();
        });
    });

    describe('template', () => {
        it('renders only the parts the template names, in its order, with the default report text', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 0, pageSize: 2, template: 'NextPageLink CurrentPageReport PrevPageLink' } });
            expect(parts(wrapper)).toEqual(['Next page', 'report', 'Previous page']);
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('(1 of 3)');
        });

        it('uses the given report template when the template names CurrentPageReport', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 1, pageSize: 2, template: 'CurrentPageReport', reportTemplate: '{first}-{last} of {totalRecords}' } });
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('3-4 of 6');
        });

        it('skips RowsPerPageDropdown without options', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, template: 'PageLinks RowsPerPageDropdown' } });
            expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(false);
        });

        it('jumps to a page from JumpToPageDropdown', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 0, pageSize: 2, template: 'JumpToPageDropdown' }, attachTo: document.body });
            expect(await pick(wrapper.get('[aria-label="Jump to page dropdown"]').element, '3')).toEqual(['1', '2', '3']);
            expect(wrapper.emitted('update:page')).toEqual([[2]]);
            wrapper.unmount();
        });

        it('jumps to a typed page from JumpToPageInput on Enter and steps with the arrow keys', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 5, total: 10, page: 0, pageSize: 2, template: 'JumpToPageInput' }, attachTo: document.body });
            const input = wrapper.get<HTMLInputElement>('[aria-label="Jump to page input"]');
            expect(input.element.value).toBe('1');
            await input.setValue('4');
            expect(wrapper.emitted('update:page')).toBeUndefined();
            keydown(input.element, 'Enter');
            expect(wrapper.emitted('update:page')).toEqual([[3]]);
            await wrapper.setProps({ page: 3 });
            keydown(input.element, 'ArrowUp');
            expect(wrapper.emitted('update:page')!.at(-1)).toEqual([4]);
            await input.setValue('9');
            await input.trigger('blur');
            expect(wrapper.emitted('update:page')).toHaveLength(2);
            wrapper.unmount();
        });

        describe('JumpToPageInput as InputNumber', () => {
            // The runtime's default locale, which InputNumber also uses when no locale is given.
            const group = new Intl.NumberFormat(undefined, { useGrouping: true }).format(1000000).replace(/\d/g, '').charAt(0);
            const grouped = (value: number) => new Intl.NumberFormat(undefined, { useGrouping: true }).format(value);
            const make = (page = 0) => mount(Paginator, { props: { pageCount: 2000, total: 4000, page, pageSize: 2, template: 'JumpToPageInput' }, attachTo: document.body });
            const inputOf = (wrapper: ReturnType<typeof make>) => wrapper.get<HTMLInputElement>('[aria-label="Jump to page input"]').element;
            // Dispatches a key and reports whether the browser's own handling was left to run.
            const press = (input: HTMLInputElement, type: 'keypress' | 'keydown', key: string) => {
                const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
                input.dispatchEvent(event);
                return !event.defaultPrevented;
            };
            const paste = (input: HTMLInputElement, text: string) => {
                const event = new Event('paste', { bubbles: true, cancelable: true });
                Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
                input.dispatchEvent(event);
                return !event.defaultPrevented;
            };

            it('inserts typed digits itself and regroups as it goes, refusing letters, the group and the decimal sign', () => {
                const wrapper = make();
                const input = inputOf(wrapper);
                input.focus();
                input.setSelectionRange(1, 1);
                expect(['2', '3', '4'].map((key) => press(input, 'keypress', key))).toEqual([false, false, false]);
                expect(input.value).toBe(grouped(1234));
                expect(input.selectionStart).toBe(grouped(1234).length);
                // InputNumber keeps every printable key from the browser, so a refused key leaves the box alone.
                expect(['a', '.', group].map((key) => press(input, 'keypress', key))).toEqual([false, false, false]);
                expect(input.value).toBe(grouped(1234));
                expect(wrapper.emitted('update:page')).toBeUndefined();
                press(input, 'keydown', 'Enter');
                expect(wrapper.emitted('update:page')).toEqual([[1233]]);
                wrapper.unmount();
            });

            it('pastes a grouped number and refuses text that does not parse to a whole number', () => {
                const wrapper = make();
                const input = inputOf(wrapper);
                input.focus();
                input.setSelectionRange(0, 1);
                expect(paste(input, `1${group}234`)).toBe(false);
                expect(input.value).toBe(grouped(1234));
                for (const text of ['abc', '2x', '2.5']) {
                    expect(paste(input, text)).toBe(false);
                    expect(input.value).toBe(grouped(1234));
                }
                wrapper.unmount();
            });

            it('shows the current page grouped and writes a committed value back grouped', async () => {
                const wrapper = make(1233);
                const input = wrapper.get<HTMLInputElement>('[aria-label="Jump to page input"]');
                expect(input.element.value).toBe(grouped(1234));
                await input.setValue('1234');
                await input.trigger('blur');
                expect(input.element.value).toBe(grouped(1234));
                expect(wrapper.emitted('update:page')).toBeUndefined();
                // A lone minus parses to null and formats as empty; the page -1 it commits is ignored.
                await input.setValue('-');
                await input.trigger('blur');
                expect(input.element.value).toBe('');
                await input.setValue('007');
                await input.trigger('blur');
                expect(input.element.value).toBe('7');
                expect(wrapper.emitted('update:page')).toEqual([[6]]);
                await wrapper.setProps({ page: 1499 });
                expect(input.element.value).toBe(grouped(1500));
                wrapper.unmount();
            });

            it('backspaces over a group separator by removing the digit before it', () => {
                const wrapper = make(1233);
                const input = inputOf(wrapper);
                input.focus();
                input.setSelectionRange(2, 2);
                expect(press(input, 'keydown', 'Backspace')).toBe(false);
                expect(input.value).toBe('234');
                expect(input.selectionStart).toBe(0);
                wrapper.unmount();
            });

            it('is a spinbutton whose aria-valuenow follows edits, commits and the page, as InputNumber keeps it', async () => {
                const wrapper = mount(Paginator, { props: { pageCount: 10, total: 20, page: 0, pageSize: 2, template: 'JumpToPageInput' }, attachTo: document.body });
                const spin = wrapper.get<HTMLInputElement>('[role=spinbutton][aria-label="Jump to page input"]');
                // InputNumber binds aria-valuemin and aria-valuemax to min and max, which JumpToPageInput leaves unset.
                expect(spin.attributes('aria-valuemin')).toBeUndefined();
                expect(spin.attributes('aria-valuemax')).toBeUndefined();
                expect(spin.attributes('aria-valuenow')).toBe('1');
                const input = spin.element;
                input.focus();
                input.setSelectionRange(1, 1);
                press(input, 'keypress', '2');
                // updateInput writes the parsed value on every edit, before anything is committed.
                expect(spin.attributes('aria-valuenow')).toBe('12');
                input.setSelectionRange(0, input.value.length);
                press(input, 'keydown', 'Backspace');
                // setAttribute with the null an empty box parses to, as InputNumber does.
                expect(spin.attributes('aria-valuenow')).toBe('null');
                await spin.trigger('blur');
                // The committed null becomes the model value, and Vue drops an attribute bound to null.
                expect(spin.attributes('aria-valuenow')).toBeUndefined();
                press(input, 'keypress', '3');
                press(input, 'keydown', 'Enter');
                await nextTick();
                expect(spin.attributes('aria-valuenow')).toBe('3');
                await wrapper.setProps({ page: 4 });
                expect(spin.attributes('aria-valuenow')).toBe('5');
                wrapper.unmount();
            });

            it('undoes an edit made with a modifier key held, as InputNumber restores the text on the next input', async () => {
                const wrapper = make(1233);
                const spin = wrapper.get<HTMLInputElement>('[role=spinbutton][aria-label="Jump to page input"]');
                await spin.trigger('keydown', { key: 'x', ctrlKey: true });
                // The browser's own cut lands, and the input event that follows puts the text back.
                await spin.setValue('');
                expect(spin.element.value).toBe(grouped(1234));
                // Only that one input is undone; a later one without a modifier stands until blur.
                await spin.setValue('56');
                expect(spin.element.value).toBe('56');
                wrapper.unmount();
            });
        });

        it('disables the rows-per-page select when there are no records', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 0, total: 0, pageSizeOptions: [5, 10] } });
            expect(wrapper.get('[aria-label="Rows per page"]').attributes('disabled')).toBeDefined();
        });
    });

    describe('pageLinkSize', () => {
        it('shows that many links around the current page, as PrimeVue computes them', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 10, total: 100, page: 5, pageLinkSize: 3 } });
            expect(pageLabels(wrapper)).toEqual(['5', '6', '7']);
            await wrapper.setProps({ pageLinkSize: 4 });
            expect(pageLabels(wrapper)).toEqual(['4', '5', '6', '7']);
            await wrapper.setProps({ page: 9 });
            expect(pageLabels(wrapper)).toEqual(['7', '8', '9', '10']);
            await wrapper.setProps({ pageCount: 2, total: 20, page: 1 });
            expect(pageLabels(wrapper)).toEqual(['1', '2']);
        });

        it('defaults to five links', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 10, total: 100, page: 0 } });
            expect(pageLabels(wrapper)).toEqual(['1', '2', '3', '4', '5']);
        });
    });

    describe('alwaysShow', () => {
        it('hides the paginator for a single page only when alwaysShow is false', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 1, total: 2, alwaysShow: false } });
            expect(wrapper.find('[data-slot=paginator]').exists()).toBe(false);
            await wrapper.setProps({ pageCount: 2, total: 4 });
            expect(wrapper.find('[data-slot=paginator]').exists()).toBe(true);
            await wrapper.setProps({ pageCount: 1, total: 2, alwaysShow: true });
            expect(wrapper.find('[data-slot=paginator]').exists()).toBe(true);
        });
    });

    describe('page event', () => {
        it('emits the new state with every page change', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 0, pageSize: 2 } });
            await wrapper.get('[aria-label="Next page"]').trigger('click');
            expect(wrapper.emitted('page')).toEqual([[{ page: 1, first: 2, rows: 2, pageCount: 3 }]]);
            await wrapper.get('[aria-label="Last page"]').trigger('click');
            expect(wrapper.emitted('page')!.at(-1)).toEqual([{ page: 2, first: 4, rows: 2, pageCount: 3 }]);
        });

        it('keeps the first row in view when the rows per page change, as PrimeVue does, instead of returning to page 1', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 5, total: 50, page: 2, pageSize: 10, pageSizeOptions: [5, 10, 25] }, attachTo: document.body });
            await pick(wrapper.get('[aria-label="Rows per page"]').element, '5');
            expect(wrapper.emitted('update:pageSize')).toEqual([[5]]);
            expect(wrapper.emitted('update:page')).toEqual([[4]]);
            expect(wrapper.emitted('page')).toEqual([[{ page: 4, first: 20, rows: 5, pageCount: 10 }]]);
            wrapper.unmount();
        });

        it('adopts new rows that put the offset past the last page without emitting, then reports them on the next page change', async () => {
            // PrimeVue's onRowChange sets d_rows, then changePage ignores page 20 of 1 and emits nothing.
            const wrapper = mount(Paginator, {
                props: { pageCount: 3, total: 5, page: 50, pageSize: 2, first: 100, pageSizeOptions: [1, 2, 5], template: 'PageLinks CurrentPageReport RowsPerPageDropdown', reportTemplate: '{rows} a page, {totalPages} pages' },
                attachTo: document.body
            });
            await pick(wrapper.get('[aria-label="Rows per page"]').element, '5');
            expect(wrapper.emitted('update:pageSize')).toBeUndefined();
            expect(wrapper.emitted('update:page')).toBeUndefined();
            expect(wrapper.emitted('page')).toBeUndefined();
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('5 a page, 1 pages');
            expect(pageLabels(wrapper)).toEqual(['1']);
            // jsdom leaves a closed Select's value text empty, so the select's value is read from its open list.
            const trigger = wrapper.get('[aria-label="Rows per page"]').element as HTMLElement;
            trigger.focus();
            keydown(trigger, 'Enter');
            await settle();
            expect(
                openOptions()
                    .filter((option) => option.getAttribute('aria-selected') === 'true')
                    .map((option) => option.textContent!.trim())
            ).toEqual(['5']);
            keydown(openOptions()[0]!, 'Escape');
            await settle();
            await wrapper.get('[aria-label="Page 1"]').trigger('click');
            expect(wrapper.emitted('update:pageSize')).toEqual([[5]]);
            expect(wrapper.emitted('update:page')).toEqual([[0]]);
            expect(wrapper.emitted('page')).toEqual([[{ page: 0, first: 0, rows: 5, pageCount: 1 }]]);
            wrapper.unmount();
        });
    });

    describe('first', () => {
        it('reports from an offset that is not a page boundary', () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 1, pageSize: 2, first: 3, template: 'CurrentPageReport', reportTemplate: '{first}-{last}' } });
            expect(wrapper.get('[data-testid=data-table-report]').text()).toBe('4-5');
        });
    });

    describe('clamp', () => {
        it('moves to the last page when the records shrink below the current page, but not when they drop to zero', async () => {
            const wrapper = mount(Paginator, { props: { pageCount: 3, total: 6, page: 2, pageSize: 2 } });
            await wrapper.setProps({ pageCount: 2, total: 3 });
            expect(wrapper.emitted('update:page')).toEqual([[1]]);
            expect(wrapper.emitted('page')).toEqual([[{ page: 1, first: 2, rows: 2, pageCount: 2 }]]);
            await wrapper.setProps({ page: 1, pageCount: 0, total: 0 });
            expect(wrapper.emitted('update:page')).toHaveLength(1);
        });
    });

    describe('slots', () => {
        it('renders start and end content around the controls with the current state', () => {
            const wrapper = mount(Paginator, {
                props: { pageCount: 3, total: 6, page: 1, pageSize: 2 },
                slots: {
                    start: `<template #start="{ state }"><span data-testid="start">{{ state.page }} {{ state.first }} {{ state.rows }}</span></template>`,
                    end: `<template #end><span data-testid="end">end</span></template>`
                }
            });
            const root = wrapper.get('[data-slot=paginator]').element;
            expect(wrapper.get('[data-testid=start]').text()).toBe('1 2 2');
            expect(root.firstElementChild!.contains(wrapper.get('[data-testid=start]').element)).toBe(true);
            expect(root.lastElementChild!.contains(wrapper.get('[data-testid=end]').element)).toBe(true);
        });

        it('replaces every control with the container slot and its callbacks', async () => {
            const wrapper = mount(Paginator, {
                props: { pageCount: 3, total: 5, page: 1, pageSize: 2 },
                slots: {
                    container: `<template #container="{ first, last, rows, page, pageCount, pageLinks, totalRecords, nextPageCallback, changePageCallback, rowChangeCallback }">
                        <span data-testid="state">{{ first }}-{{ last }} {{ rows }} {{ page }}/{{ pageCount }} [{{ pageLinks.join(',') }}] {{ totalRecords }}</span>
                        <button data-testid="next" @click="nextPageCallback($event)">next</button>
                        <button data-testid="jump" @click="changePageCallback(0)">jump</button>
                        <button data-testid="rows" @click="rowChangeCallback(1)">rows</button>
                    </template>`
                }
            });
            expect(wrapper.find('[aria-label="Next page"]').exists()).toBe(false);
            expect(wrapper.get('[data-testid=state]').text()).toBe('3-4 2 1/3 [1,2,3] 5');
            await wrapper.get('[data-testid=rows]').trigger('click');
            expect(wrapper.emitted('update:pageSize')).toEqual([[1]]);
            expect(wrapper.emitted('page')).toEqual([[{ page: 2, first: 2, rows: 1, pageCount: 5 }]]);
            // The parent owns the page count, so it passes the five pages that one row a page makes.
            await wrapper.setProps({ page: 2, pageSize: 1, pageCount: 5 });
            await wrapper.get('[data-testid=next]').trigger('click');
            await wrapper.get('[data-testid=jump]').trigger('click');
            expect(wrapper.emitted('update:page')).toEqual([[2], [3], [0]]);
        });
    });
});
