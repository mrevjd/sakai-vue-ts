// The DOM walks of PrimeVue 4.5.5's TreeNode. Its keyboard handling moves through the rendered nested lists rather
// than a model of visible nodes, and moves the tab stop by writing tabIndex on the items directly; both are kept so
// focus and the tab order match the original pages.

export const TREE_ITEM = '[role=treeitem]';

/** The item holding this one, or null at the root. */
export function parentNodeElement(nodeElement: HTMLElement): HTMLElement | null {
    const parent = nodeElement.parentElement?.parentElement;
    return parent?.getAttribute('role') === 'treeitem' ? parent : null;
}

export function findNextSiblingOfAncestor(nodeElement: HTMLElement): HTMLElement | null {
    const parent = parentNodeElement(nodeElement);
    if (!parent) return null;
    return (parent.nextElementSibling as HTMLElement | null) ?? findNextSiblingOfAncestor(parent);
}

/** The deepest last item shown under this one: the item itself when collapsed. */
export function findLastVisibleDescendant(nodeElement: HTMLElement): HTMLElement {
    const children = nodeElement.children[1];
    const last = children?.children[children.children.length - 1] as HTMLElement | undefined;
    return last ? findLastVisibleDescendant(last) : nodeElement;
}

/** The item ArrowLeft moves to from a collapsed one: its parent item, staying inside this tree. */
export function findBeforeClickableNode(nodeElement: HTMLElement): HTMLElement | null {
    return nodeElement.closest('[role=group]')?.closest<HTMLElement>(TREE_ITEM) ?? null;
}

/**
 * The stop goes to `to` and focus to `focusTarget` (its last visible descendant for ArrowUp). PrimeVue gives the stop
 * to the sibling while focusing the descendant, so a later Tab back in lands on the sibling; that is kept.
 */
export function focusRowChange(from: HTMLElement, to: HTMLElement, focusTarget?: HTMLElement): void {
    from.tabIndex = -1;
    to.tabIndex = 0;
    (focusTarget ?? to).focus();
}

/** PrimeVue's setAllNodesTabIndexes: the first selected or checked item is the tree's one tab stop, else the first item. */
export function setAllNodesTabIndexes(anyNode: HTMLElement): void {
    const root = anyNode.closest('[role=tree]');
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(TREE_ITEM));
    if (nodes.length === 0) return;
    for (const node of nodes) node.tabIndex = -1;
    const first = nodes.find((node) => node.getAttribute('aria-selected') === 'true' || node.getAttribute('aria-checked') === 'true');
    (first ?? nodes[0]!).tabIndex = 0;
}
