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
