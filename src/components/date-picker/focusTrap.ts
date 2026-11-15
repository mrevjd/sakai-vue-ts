// @primeuix/utils getFocusableElements, as PrimeVue's DatePicker uses it to trap Tab inside its overlay.
const FOCUSABLE = [
    'button:not([tabindex="-1"]):not([disabled]):not([hidden])',
    '[href]:not([tabindex="-1"]):not([hidden])',
    'input:not([tabindex="-1"]):not([disabled]):not([hidden])',
    'select:not([tabindex="-1"]):not([disabled]):not([hidden])',
    'textarea:not([tabindex="-1"]):not([disabled]):not([hidden])',
    '[tabindex]:not([tabindex="-1"]):not([disabled]):not([hidden])',
    '[contenteditable]:not([tabindex="-1"]):not([disabled]):not([hidden])'
].join(', ');

// The calendar's own cells, PrimeVue's day, month and year spans, which it prefers as the first stop.
const CELL = '[data-slot=calendar-cell-trigger], [data-slot=date-picker-month], [data-slot=date-picker-year]';

// Walked element by element, so the list is in document order whatever the engine does with a selector list.
export function focusableElements(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('*')].filter((element) => {
        if (!element.matches(FOCUSABLE)) return false;
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden';
    });
}

/**
 * PrimeVue's DatePicker.trapFocus: Tab and Shift+Tab cycle through the panel's focusable elements, wrapping at
 * both ends. From outside the list (the field's ArrowDown), Tab goes to the calendar's tabbable cell, else the
 * first button, and Shift+Tab to the last element.
 */
export function trapFocus(root: HTMLElement, event: KeyboardEvent): void {
    event.preventDefault();
    const elements = focusableElements(root);
    if (elements.length === 0) return;
    const index = elements.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey) {
        elements[index <= 0 ? elements.length - 1 : index - 1]!.focus();
        return;
    }
    if (index === -1) {
        (elements.find((element) => element.matches(CELL)) ?? elements.find((element) => element.tagName === 'BUTTON') ?? elements[0]!).focus();
        return;
    }
    elements[index === elements.length - 1 ? 0 : index + 1]!.focus();
}
