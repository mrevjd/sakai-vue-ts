import { describe, expect, it } from 'vitest';
import { ancestorKeysOfSelected, filterNodes, findNode, propagateDown, propagateUp, selectedKeys, toggleNodeSelection, type TreeNodeLike, type TreeSelectionKeys } from './model';

const nodes: TreeNodeLike[] = [
    {
        key: '0',
        label: 'Documents',
        children: [
            {
                key: '0-0',
                label: 'Work',
                children: [
                    { key: '0-0-0', label: 'Expenses.doc' },
                    { key: '0-0-1', label: 'Resume.doc' }
                ]
            },
            { key: '0-1', label: 'Home', children: [{ key: '0-1-0', label: 'Invoices.txt' }] }
        ]
    },
    { key: '1', label: 'Events', children: [{ key: '1-0', label: 'Meeting' }] }
];

const checked = { checked: true, partialChecked: false };
const partial = { checked: false, partialChecked: true };

describe('tree model helpers', () => {
    it('finds a node by key at any depth', () => {
        expect(findNode(nodes, '0-1-0')?.label).toBe('Invoices.txt');
        expect(findNode(nodes, 'missing')).toBeUndefined();
    });

    it('reads the checked keys back out of a selection record in either shape', () => {
        expect(selectedKeys({ '0-0-0': checked, '0-0': partial, '1': true })).toEqual(['0-0-0', '1']);
        expect(selectedKeys(null)).toEqual([]);
    });

    it('checks a node and its descendants, skipping the unselectable ones, and unchecks them all', () => {
        const locked: TreeNodeLike = {
            key: 'p',
            label: 'P',
            children: [
                { key: 'a', label: 'A', selectable: false },
                { key: 'b', label: 'B' }
            ]
        };
        const keys: TreeSelectionKeys = {};
        propagateDown(locked, true, keys);
        expect(keys).toEqual({ p: checked, b: checked });
        propagateDown(locked, false, keys);
        expect(keys).toEqual({});
    });

    it('recomputes a parent from its children: checked, partial, or dropped', () => {
        const work = nodes[0]!.children![0]!;
        expect(propagateUp(work, true, { '0-0-0': checked, '0-0-1': checked })['0-0']).toEqual(checked);
        expect(propagateUp(work, true, { '0-0-0': checked })['0-0']).toEqual(partial);
        expect(propagateUp(work, false, { '0-0': checked, '0-0-1': checked })['0-0']).toEqual(partial);
        expect(propagateUp(work, false, { '0-0': checked })).toEqual({});
        // A partial child makes its parent partial even with no child checked.
        expect(propagateUp(nodes[0]!, true, { '0-0': partial })['0']).toEqual(partial);
    });

    it('toggles a node alone in single mode and alongside the others in multiple mode', () => {
        const events = nodes[1]!;
        expect(toggleNodeSelection('single', { '0': true }, events)).toEqual({ keys: { '1': true }, selected: true });
        expect(toggleNodeSelection('single', { '1': true }, events)).toEqual({ keys: {}, selected: false });
        expect(toggleNodeSelection('multiple', { '0': true }, events)).toEqual({ keys: { '0': true, '1': true }, selected: true });
        expect(toggleNodeSelection('multiple', { '0': true, '1': true }, events)).toEqual({ keys: { '0': true }, selected: false });
    });

    // PrimeVue's own walk also expands Work here (its path array is shared across siblings); only real ancestors count.
    it('lists the ancestors of every selected node, in either record shape', () => {
        expect(ancestorKeysOfSelected(nodes, { '0-1-0': true }, false)).toEqual(['0', '0-1']);
        expect(ancestorKeysOfSelected(nodes, { '0-0-1': checked, '1-0': checked, '0-0': partial }, true)).toEqual(['0', '0-0', '1']);
        expect(ancestorKeysOfSelected(nodes, { '1': true }, false)).toEqual([]);
    });

    describe('filterNodes (PrimeVue filteredValue)', () => {
        it('returns the nodes as given for a blank filter', () => {
            expect(filterNodes(nodes, '')).toBe(nodes);
            expect(filterNodes(nodes, '   ')).toBe(nodes);
        });

        it('keeps the ancestors of a match, with only the matching branch, in lenient mode', () => {
            const result = filterNodes(nodes, ' Expenses ');
            expect(result.map((n) => n.key)).toEqual(['0']);
            expect(result[0]!.children!.map((n) => n.key)).toEqual(['0-0']);
            expect(result[0]!.children![0]!.children!.map((n) => n.key)).toEqual(['0-0-0']);
            expect(nodes[0]!.children).toHaveLength(2);
        });

        it('keeps every child of a node whose own label matches in lenient mode, but only matching ones in strict mode', () => {
            expect(filterNodes(nodes, 'work')[0]!.children![0]!.children!.map((n) => n.key)).toEqual(['0-0-0', '0-0-1']);
            expect(filterNodes(nodes, 'doc', { filterMode: 'strict' })[0]!.children![0]!.children!.map((n) => n.key)).toEqual(['0-0-0', '0-0-1']);
            // Strict mode drops the children that do not match, so a matching parent can stay with none.
            expect(filterNodes(nodes, 'documents', { filterMode: 'strict' })).toEqual([{ key: '0', label: 'Documents', children: [] }]);
        });

        it('matches on the filterBy fields', () => {
            const data: TreeNodeLike[] = [{ key: 'x', label: 'X', data: { tag: 'alpha' } }];
            expect(filterNodes(data, 'alpha')).toEqual([]);
            expect(filterNodes(data, 'alpha', { filterBy: 'data.tag' }).map((n) => n.key)).toEqual(['x']);
        });
    });
});
