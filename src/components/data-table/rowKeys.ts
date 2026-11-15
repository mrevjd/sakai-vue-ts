// Row keyboard handling for DataTable, ported from PrimeVue 4.5.5: DataTable's onRowKeyDown for a selectionMode
// table, TreeTableRow's onKeyDown for a table with sub-rows. PrimeVue moves the roving tab stop by writing tabIndex
// on the rows directly, on top of the value bound at render; the same writes are kept here so the tab order (its
// quirks included) matches the original pages.

import { nextTick } from 'vue';

const SELECTABLE_ROW = 'tr[data-selectable-row]';
const ROW_TOGGLE = '[data-slot=data-table-row-toggle]';

// PrimeVue's isClickable: an event that lands on a control inside a row or header is the control's.
export function isClickable(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest('button, a, input, textarea, [role=checkbox], [role=radio]') !== null;
}

function focusRowChange(from: HTMLElement, to: HTMLElement): void {
    from.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
}

function selectableSibling(row: Element, forward: boolean): HTMLElement | null {
    let next = forward ? row.nextElementSibling : row.previousElementSibling;
    while (next && !next.matches(SELECTABLE_ROW)) next = forward ? next.nextElementSibling : next.previousElementSibling;
    return next as HTMLElement | null;
}

export interface SelectionRowKeys {
    /** The row's index among the rows rendered on the current page. */
    rowIndex: number;
    pageLength: number;
    /** PrimeVue's onRowClick for the rendered row at an index, called with this key event. */
    activate: (index: number) => void;
    /** The Shift branch of onSpaceKey, which runs after `activate`. */
    shiftSpace: () => void;
    /** Ctrl+Shift+Home and End emit the page's rows from `start` up to, not including, `end` as the selection. */
    selectSlice: (start: number, end: number) => void;
}

/** Keys on a row of a selectionMode table. Only keys on the row itself count, as PrimeVue binds keydown.self. */
export function onSelectionRowKeydown(event: KeyboardEvent, keys: SelectionRowKeys): void {
    if (event.target !== event.currentTarget) return;
    const row = event.currentTarget as HTMLElement;
    switch (event.code) {
        case 'ArrowDown': {
            const next = selectableSibling(row, true);
            if (next) focusRowChange(row, next);
            if (event.shiftKey) keys.activate(Math.min(keys.rowIndex + 1, keys.pageLength - 1));
            event.preventDefault();
            break;
        }
        case 'ArrowUp': {
            const previous = selectableSibling(row, false);
            if (previous) focusRowChange(row, previous);
            if (event.shiftKey) keys.activate(Math.max(keys.rowIndex - 1, 0));
            event.preventDefault();
            break;
        }
        case 'Home': {
            const first = row.closest('table')?.querySelector<HTMLElement>(SELECTABLE_ROW);
            if (first) focusRowChange(row, first);
            if (event.ctrlKey && event.shiftKey) keys.selectSlice(0, keys.rowIndex + 1);
            event.preventDefault();
            break;
        }
        case 'End': {
            const all = row.closest('table')?.querySelectorAll<HTMLElement>(SELECTABLE_ROW);
            const last = all?.[all.length - 1];
            if (last) focusRowChange(row, last);
            if (event.ctrlKey && event.shiftKey) keys.selectSlice(keys.rowIndex, keys.pageLength);
            event.preventDefault();
            break;
        }
        case 'Enter':
        case 'NumpadEnter':
            keys.activate(keys.rowIndex);
            event.preventDefault();
            break;
        case 'Space':
            keys.activate(keys.rowIndex);
            if (event.shiftKey) keys.shiftSpace();
            event.preventDefault();
            break;
        case 'Tab':
            onSelectionRowTab(row, keys.rowIndex);
            break;
        default:
            // PrimeVue swallows every other key on a focused row, so typing does not scroll or find in page.
            if (!(event.code === 'KeyC' && (event.metaKey || event.ctrlKey))) event.preventDefault();
    }
}

// On Tab the stop moves to the first selected row, else to the first row, so re-entering lands there.
function onSelectionRowTab(row: HTMLElement, rowIndex: number): void {
    const body = row.parentElement;
    if (!body) return;
    const rows = Array.from(body.querySelectorAll<HTMLElement>(SELECTABLE_ROW));
    if (rows.length === 0) return;
    const firstSelected = body.querySelector<HTMLElement>(`${SELECTABLE_ROW}[data-state=selected]`);
    const focused = body.querySelector<HTMLElement>(`${SELECTABLE_ROW}[tabindex="0"]`);
    if (firstSelected) {
        firstSelected.tabIndex = 0;
        if (focused && focused !== firstSelected) focused.tabIndex = -1;
    } else {
        rows[0]!.tabIndex = 0;
        if (focused !== rows[0] && rows[rowIndex]) rows[rowIndex]!.tabIndex = -1;
    }
}

/** After a mouse click or a key press PrimeVue sets the row's stop to -1, keeping some row at 0. */
export function onTreeRowActivate(row: HTMLElement, checkable: boolean): void {
    if (!checkable || !row.parentElement) return;
    row.tabIndex = -1;
    const rows = Array.from(row.parentElement.querySelectorAll<HTMLElement>('tr'));
    if (rows.every((element) => element.tabIndex === -1)) rows[0]!.tabIndex = 0;
}

export interface TreeRowKeys {
    depth: number;
    expanded: boolean;
    /** The checkbox selection mode, where Enter and Space toggle the row's checkbox. */
    checkable: boolean;
    toggleChecked: () => void;
}

// A leaf keeps its toggle with visibility hidden, which TreeTableRow reads from the inline style.
function visibleToggle(row: Element): HTMLElement | null {
    const toggle = row.querySelector<HTMLElement>(ROW_TOGGLE);
    return toggle && toggle.style.visibility !== 'hidden' ? toggle : null;
}

// TreeTableRow's findBeforeClickableNode: the nearest row above that shows a toggle, which is not always the parent.
function previousExpandable(row: Element): HTMLElement | null {
    let previous = row.previousElementSibling;
    while (previous && !visibleToggle(previous)) previous = previous.previousElementSibling;
    return previous as HTMLElement | null;
}

/** Keys on a row of a table with sub-rows. TreeTableRow binds plain keydown, so keys from controls inside count too. */
export function onTreeRowKeydown(event: KeyboardEvent, keys: TreeRowKeys): void {
    const row = event.currentTarget as HTMLElement;
    const toggle = visibleToggle(row);
    switch (event.code) {
        case 'ArrowDown': {
            const next = row.nextElementSibling as HTMLElement | null;
            if (next) focusRowChange(row, next);
            event.preventDefault();
            break;
        }
        case 'ArrowUp': {
            const previous = row.previousElementSibling as HTMLElement | null;
            if (previous) focusRowChange(row, previous);
            event.preventDefault();
            break;
        }
        case 'ArrowRight':
            if (!toggle) return;
            if (!keys.expanded) toggle.click();
            // TreeTableRow then runs its ArrowDown step on the next tick, so focus reaches the first child once it has
            // rendered, or the next row of one already expanded. A trusted keydown runs that tick before dispatch ends,
            // while event.currentTarget is still set; the row is captured here so the step works however it is run.
            void nextTick(() => {
                // The table may have unmounted in between; a detached row has nowhere to move focus to.
                if (!row.isConnected) return;
                const next = row.nextElementSibling as HTMLElement | null;
                if (next) focusRowChange(row, next);
            });
            event.preventDefault();
            break;
        case 'ArrowLeft': {
            if (keys.depth === 0 && !keys.expanded) return;
            if (keys.expanded && toggle) {
                toggle.click();
                return;
            }
            const target = previousExpandable(row);
            if (target) focusRowChange(row, target);
            break;
        }
        case 'Home':
            row.parentElement?.querySelector<HTMLElement>(`tr[aria-level="${keys.depth + 1}"]`)?.focus();
            event.preventDefault();
            break;
        case 'End': {
            const level = row.parentElement?.querySelectorAll<HTMLElement>(`tr[aria-level="${keys.depth + 1}"]`);
            level?.[level.length - 1]?.focus();
            event.preventDefault();
            break;
        }
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
            if (isClickable(event.target)) return;
            event.preventDefault();
            onTreeRowActivate(row, keys.checkable);
            if (keys.checkable) keys.toggleChecked();
            break;
        case 'Tab':
            onTreeRowTab(row);
            break;
    }
}

// On Tab the stop moves to the first checked row, else to the first row.
function onTreeRowTab(row: HTMLElement): void {
    if (!row.parentElement) return;
    const rows = Array.from(row.parentElement.querySelectorAll<HTMLElement>('tr'));
    for (const element of rows) element.tabIndex = -1;
    const checked = rows.find((element) => element.getAttribute('aria-checked') === 'true');
    (checked ?? rows[0]!).tabIndex = 0;
}
