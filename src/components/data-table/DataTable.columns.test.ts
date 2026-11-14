import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { tracked, unmountTracked } from '@/test/tracked';
import { createColumns, DataTable } from './index';

interface Item extends Record<string, unknown> {
    id: string;
    name: string;
}

const helper = createColumns<Item>();
const columns = helper.columns([helper.accessor('name', { header: 'Name', meta: { class: 'min-w-64', headerClass: 'min-w-64' } })]);
const items: Item[] = [
    { id: '1', name: 'a' },
    { id: '2', name: 'b' }
];

afterEach(unmountTracked);

function make(extra: Record<string, unknown> = {}) {
    return tracked(mount(DataTable<Item>, { props: { columns, data: items, rowKey: 'id', ...extra } }));
}

// PrimeVue puts a Column's style and class on its header cell and on every body cell, which is how a page sets widths.
describe('DataTable column widths (B56)', () => {
    it('puts meta class on the body cells and meta headerClass on the header cell', () => {
        const wrapper = make();
        expect(wrapper.get('th').classes()).toContain('min-w-64');
        expect(wrapper.findAll('tbody td').map((cell) => cell.classes().includes('min-w-64'))).toEqual([true, true]);
    });

    it('puts selectionColumnClass on the checkbox column header and body cells', () => {
        const wrapper = make({ selectable: true, selectionColumnClass: 'w-12' });
        const header = wrapper.get('[aria-label="Select all rows"]').element.closest('th')!;
        expect(header.classList).toContain('w-12');
        const cells = wrapper.findAll('[aria-label="Select row"]').map((checkbox) => checkbox.element.closest('td')!);
        expect(cells).toHaveLength(2);
        expect(cells.every((cell) => cell.classList.contains('w-12'))).toBe(true);
        expect(wrapper.findAll('th')[1]!.classes()).not.toContain('w-12');
    });

    it('leaves the checkbox column without a width class by default, as a PrimeVue Column without style', () => {
        const wrapper = make({ selectable: true });
        const header = wrapper.get('[aria-label="Select all rows"]').element.closest('th')!;
        expect(header.className).not.toMatch(/\bw-/);
    });
});
