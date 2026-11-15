import type { Component, InjectionKey } from 'vue';
import { resolveFieldData } from '@/utils/fieldSort';

export interface TreeNodeLike {
    key: string;
    label: string;
    /** A PrimeIcons class string from the demo data or a component; both render through resolveIcon. */
    icon?: string | Component;
    data?: unknown;
    children?: TreeNodeLike[];
    /** `false` keeps the node out of the selection: clicks on it do nothing and it has no checkbox. */
    selectable?: boolean;
    /** PrimeVue's lazy-loading flag: `false` marks a node without children as expandable. */
    leaf?: boolean;
}

export type TreeSelectionMode = 'single' | 'multiple' | 'checkbox';

export interface CheckboxSelection {
    checked: boolean;
    partialChecked: boolean;
}

// PrimeVue's selectionKeys shape: `true` per key in single and multiple modes, the object in checkbox mode.
export type TreeSelectionKeys = Record<string, boolean | CheckboxSelection>;

/** What a TreeNode reports to the Tree for a click or an Enter, Space or NumpadEnter on it. */
export interface NodeClick {
    originalEvent: Event;
    nodeTouched: boolean;
    node: TreeNodeLike;
}

/** A checkbox change as it bubbles up the nodes, each ancestor recomputing its own state into selectionKeys. */
export interface CheckboxChange {
    node: TreeNodeLike;
    check: boolean;
    selectionKeys: TreeSelectionKeys;
}

/** Provided by TreeSelect, as PrimeVue's Tree injects $pcTreeSelect to leave the empty message to its host. */
export const IN_TREE_SELECT: InjectionKey<true> = Symbol('in-tree-select');

export function findNode(nodes: TreeNodeLike[], key: string): TreeNodeLike | undefined {
    for (const node of nodes) {
        if (node.key === key) return node;
        const child = node.children ? findNode(node.children, key) : undefined;
        if (child) return child;
    }
    return undefined;
}

// Integer-like keys ('1') enumerate before every other key whatever the insertion order, so the
// record cannot carry tree order; comparing path segments restores it for PrimeVue's `a-b-c` keys.
function compareKeys(a: string, b: string): number {
    const left = a.split('-');
    const right = b.split('-');
    const shared = Math.min(left.length, right.length);
    for (let i = 0; i < shared; i++) {
        const x = left[i]!;
        const y = right[i]!;
        if (x === y) continue;
        return /^\d+$/.test(x) && /^\d+$/.test(y) ? Number(x) - Number(y) : x.localeCompare(y);
    }
    return left.length - right.length;
}

export function selectedKeys(selection: TreeSelectionKeys | null | undefined): string[] {
    if (!selection) return [];
    return Object.entries(selection)
        .filter(([, value]) => value === true || (typeof value === 'object' && value.checked))
        .map(([key]) => key)
        .sort(compareKeys);
}

export function isLeaf(node: TreeNodeLike): boolean {
    return node.leaf === false ? false : !(node.children && node.children.length);
}

export function isChecked(keys: TreeSelectionKeys | null | undefined, key: string): boolean {
    const entry = keys?.[key];
    return typeof entry === 'object' && entry.checked;
}

export function isPartialChecked(keys: TreeSelectionKeys | null | undefined, key: string): boolean {
    const entry = keys?.[key];
    return typeof entry === 'object' && entry.partialChecked;
}

/** PrimeVue TreeNode's propagateDown: the node and its descendants take the new state, writing into `keys`. */
export function propagateDown(node: TreeNodeLike, check: boolean, keys: TreeSelectionKeys): void {
    if (check && node.selectable !== false) keys[node.key] = { checked: true, partialChecked: false };
    else delete keys[node.key];
    for (const child of node.children ?? []) propagateDown(child, check, keys);
}

/**
 * PrimeVue TreeNode's propagateUp, run by each ancestor as a child's change bubbles: checked when every child is
 * checked and the change was a check, partial when some child is checked or partial, otherwise absent.
 */
export function propagateUp(node: TreeNodeLike, check: boolean, previous: TreeSelectionKeys): TreeSelectionKeys {
    const keys = { ...previous };
    const children = node.children ?? [];
    let checkedChildCount = 0;
    let childPartialSelected = false;
    for (const child of children) {
        if (isChecked(keys, child.key)) checkedChildCount++;
        else if (isPartialChecked(keys, child.key)) childPartialSelected = true;
    }
    if (check && checkedChildCount === children.length) keys[node.key] = { checked: true, partialChecked: false };
    else if (childPartialSelected || (checkedChildCount > 0 && checkedChildCount !== children.length)) keys[node.key] = { checked: false, partialChecked: true };
    else delete keys[node.key];
    return keys;
}

/**
 * PrimeVue Tree's handleSelectionWithoutMetaKey (metaKeySelection defaults to false): a click toggles the node, alone
 * in single mode and alongside the others in multiple mode.
 */
export function toggleNodeSelection(mode: 'single' | 'multiple', keys: TreeSelectionKeys | null | undefined, node: TreeNodeLike): { keys: TreeSelectionKeys; selected: boolean } {
    const selected = keys?.[node.key] === true;
    if (mode === 'single') return selected ? { keys: {}, selected: false } : { keys: { [node.key]: true }, selected: true };
    const next = { ...keys };
    if (selected) delete next[node.key];
    else next[node.key] = true;
    return { keys: next, selected: !selected };
}

/**
 * The keys to expand so every selected node shows: TreeSelect's updateTreeState. PrimeVue builds each path in one
 * array shared across siblings, so a node visited earlier in the walk (Work, for a selected Invoices.txt) is
 * expanded too; that stray expansion is not copied, only the selected node's own ancestors are returned.
 */
export function ancestorKeysOfSelected(nodes: TreeNodeLike[], keys: TreeSelectionKeys, checkbox: boolean): string[] {
    const isSelected = (node: TreeNodeLike): boolean => (checkbox ? isChecked(keys, node.key) : Boolean(keys[node.key]));
    const result = new Set<string>();
    const visit = (node: TreeNodeLike, path: string[]): void => {
        if (isSelected(node)) for (const key of path) result.add(key);
        for (const child of node.children ?? []) visit(child, [...path, node.key]);
    };
    for (const node of nodes) visit(node, []);
    return [...result];
}

export interface TreeFilterOptions {
    /** PrimeVue's filterBy: comma-separated field paths, or a function of the node. */
    filterBy?: string | ((node: TreeNodeLike) => unknown);
    filterMode?: 'lenient' | 'strict';
    filterLocale?: string;
}

interface FilterParams {
    fields: (string | ((node: TreeNodeLike) => unknown))[];
    text: string;
    strict: boolean;
    locale?: string;
}

// PrimeVue Tree's findFilteredNodes: replaces the copy's children with copies of the ones that match.
function findFilteredNodes(node: TreeNodeLike, params: FilterParams): boolean {
    if (!node.children) return false;
    const childNodes = [...node.children];
    node.children = [];
    let matched = false;
    for (const childNode of childNodes) {
        const copy = { ...childNode };
        if (isFilterMatched(copy, params)) {
            matched = true;
            node.children.push(copy);
        }
    }
    return matched;
}

// PrimeVue Tree's isFilterMatched: a node whose own field matches keeps all its children (lenient), unless strict
// mode asks a parent to keep only the descendants that match too.
function isFilterMatched(node: TreeNodeLike, params: FilterParams): boolean {
    let matched = false;
    for (const field of params.fields) {
        const value = String(resolveFieldData(node, field)).toLocaleLowerCase(params.locale);
        if (value.indexOf(params.text) > -1) matched = true;
    }
    if (!matched || (params.strict && !isLeaf(node))) matched = findFilteredNodes(node, params) || matched;
    return matched;
}

/** PrimeVue Tree's valueToRender: the nodes as given for a blank filter, else filteredValue. Nothing is expanded. */
export function filterNodes(nodes: TreeNodeLike[], filterValue: string | null | undefined, options: TreeFilterOptions = {}): TreeNodeLike[] {
    if (!filterValue || filterValue.trim().length === 0) return nodes;
    const { filterBy = 'label', filterMode = 'lenient', filterLocale } = options;
    const params: FilterParams = {
        fields: typeof filterBy === 'function' ? [filterBy] : filterBy.split(','),
        text: filterValue.trim().toLocaleLowerCase(filterLocale),
        strict: filterMode === 'strict',
        locale: filterLocale
    };
    const filtered: TreeNodeLike[] = [];
    for (const node of nodes) {
        const copy = { ...node };
        const matched = params.strict ? findFilteredNodes(copy, params) || isFilterMatched(copy, params) : isFilterMatched(copy, params) || findFilteredNodes(copy, params);
        if (matched) filtered.push(copy);
    }
    return filtered;
}
