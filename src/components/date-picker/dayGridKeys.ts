const TRIGGER = '[data-slot=calendar-cell-trigger]';

export interface DayGridActions {
    /** Focuses a day cell and makes it the grid's tabbable one. */
    focus(trigger: HTMLElement): void;
    /** PrimeVue's navBackward or navForward (Shift moves a year), then focus on the new grid's last or first selectable day. */
    page(direction: -1 | 1, shiftKey: boolean): void;
    /** Alt+ArrowUp: hide the overlay. */
    close(): void;
}

// PrimeVue checks data-p-disabled; Reka marks the days that cannot be picked (other-month days here) data-disabled.
function selectable(trigger: HTMLElement | null | undefined): trigger is HTMLElement {
    return !!trigger && !trigger.hasAttribute('data-disabled');
}

function triggerIn(cell: Element | undefined): HTMLElement | null {
    return cell?.querySelector<HTMLElement>(TRIGGER) ?? null;
}

/**
 * PrimeVue's onDateCellKeydown for the keys whose behaviour differs from Reka's, worked on the rendered grid as
 * PrimeVue works on its table: ArrowUp and ArrowDown take the nearest selectable day in the same column, and page
 * when none is left; ArrowLeft and ArrowRight the nearest selectable day in the same week row, paging at the row's
 * end (so ArrowRight on a Saturday goes to the next month); Home and End the row's first and last day, paging when
 * that day cannot be picked; PageUp and PageDown page; Alt+ArrowUp closes. Every page reads Shift, as PrimeVue's
 * navBackward and navForward do, so Shift turns it into a year. Returns whether the key was one of these.
 */
export function onDayGridKeydown(event: KeyboardEvent, actions: DayGridActions): boolean {
    const trigger = (event.target as HTMLElement | null)?.closest<HTMLElement>(TRIGGER);
    const cell = trigger?.closest('td');
    const row = cell?.parentElement;
    if (!trigger || !cell || !row?.parentElement) return false;
    const rows = [...row.parentElement.children];
    const rowIndex = rows.indexOf(row);
    const cells = [...row.children];
    const cellIndex = cells.indexOf(cell);
    const inColumn = (candidates: Element[]) => candidates.map((candidate) => triggerIn(candidate.children[cellIndex])).find(selectable);
    const inRow = (candidates: Element[]) => candidates.map(triggerIn).find(selectable);
    const go = (target: HTMLElement | undefined, direction: -1 | 1) => (target ? actions.focus(target) : actions.page(direction, event.shiftKey));

    switch (event.code) {
        case 'ArrowDown':
            go(inColumn(rows.slice(rowIndex + 1)), 1);
            break;
        case 'ArrowUp':
            if (event.altKey) actions.close();
            else go(inColumn(rows.slice(0, rowIndex).reverse()), -1);
            break;
        case 'ArrowLeft':
            go(inRow(cells.slice(0, cellIndex).reverse()), -1);
            break;
        case 'ArrowRight':
            go(inRow(cells.slice(cellIndex + 1)), 1);
            break;
        case 'Home': {
            const first = triggerIn(cells[0]);
            go(selectable(first) ? first : undefined, -1);
            break;
        }
        case 'End': {
            const last = triggerIn(cells[cells.length - 1]);
            go(selectable(last) ? last : undefined, 1);
            break;
        }
        case 'PageUp':
            actions.page(-1, event.shiftKey);
            break;
        case 'PageDown':
            actions.page(1, event.shiftKey);
            break;
        default:
            return false;
    }
    event.preventDefault();
    return true;
}
