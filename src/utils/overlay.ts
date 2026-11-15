// Ports of the @primeuix/utils pieces PrimeVue's popup overlays position and stack themselves with, so a
// component ported from PrimeVue opens where and above what the original did.

function hiddenElementDimensions(element: HTMLElement): { width: number; height: number } {
    const { visibility, display } = element.style;
    const rect = element.getBoundingClientRect();
    element.style.visibility = 'hidden';
    element.style.display = 'block';
    const dimensions = { width: rect.width || element.offsetWidth, height: rect.height || element.offsetHeight };
    element.style.display = display;
    element.style.visibility = visibility;
    return dimensions;
}

function viewport(): { width: number; height: number } {
    const root = document.documentElement;
    return { width: window.innerWidth || root.clientWidth || document.body.clientWidth, height: window.innerHeight || root.clientHeight || document.body.clientHeight };
}

const windowScrollTop = () => (window.pageYOffset || document.documentElement.scrollTop) - (document.documentElement.clientTop || 0);
const windowScrollLeft = () => (window.pageXOffset || document.documentElement.scrollLeft) - (document.documentElement.clientLeft || 0);

// PrimeVue reads the gutter from its theme's `--p-anchor-gutter` variable; this template defines none unless a
// stylesheet sets it, and then PrimeVue's own fallbacks apply.
function anchorGutter(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--p-anchor-gutter').trim();
}

// @primeuix/utils absolutePosition: under the target with left edges aligned; above it when there is no room
// below; right edges aligned when there is no room to the right.
export function absolutePosition(element: HTMLElement, target: HTMLElement, gutter = true): void {
    const dimensions = element.offsetParent ? { width: element.offsetWidth, height: element.offsetHeight } : hiddenElementDimensions(element);
    const targetOffset = target.getBoundingClientRect();
    const scrollTop = windowScrollTop();
    const scrollLeft = windowScrollLeft();
    const view = viewport();
    let top: number;
    let origin = 'top';

    if (targetOffset.top + target.offsetHeight + dimensions.height > view.height) {
        top = targetOffset.top + scrollTop - dimensions.height;
        origin = 'bottom';
        if (top < 0) top = scrollTop;
    } else {
        top = target.offsetHeight + targetOffset.top + scrollTop;
    }

    const left = targetOffset.left + dimensions.width > view.width ? Math.max(0, targetOffset.left + scrollLeft + target.offsetWidth - dimensions.width) : targetOffset.left + scrollLeft;

    if (getComputedStyle(element).direction === 'rtl') element.style.insetInlineEnd = `${left}px`;
    else element.style.insetInlineStart = `${left}px`;
    element.style.top = `${top}px`;
    element.style.transformOrigin = origin;
    if (gutter) element.style.marginTop = origin === 'bottom' ? `calc(${anchorGutter() || '2px'} * -1)` : anchorGutter();
}

// @primeuix/utils relativePosition, for an overlay left inside its component (appendTo 'self'): under the target,
// or above it when there is no room below, and shifted left by what would cross the viewport's right edge.
export function relativePosition(element: HTMLElement, target: HTMLElement, gutter = true): void {
    const dimensions = element.offsetParent ? { width: element.offsetWidth, height: element.offsetHeight } : hiddenElementDimensions(element);
    const targetHeight = target.offsetHeight;
    const targetOffset = target.getBoundingClientRect();
    const view = viewport();
    let top: number;
    let origin = 'top';

    if (targetOffset.top + targetHeight + dimensions.height > view.height) {
        top = -1 * dimensions.height;
        origin = 'bottom';
        if (targetOffset.top + top < 0) top = -1 * targetOffset.top;
    } else {
        top = targetHeight;
    }

    let left: number;
    if (dimensions.width > view.width) left = targetOffset.left * -1;
    else if (targetOffset.left + dimensions.width > view.width) left = (targetOffset.left + dimensions.width - view.width) * -1;
    else left = 0;

    element.style.top = `${top}px`;
    element.style.insetInlineStart = `${left}px`;
    element.style.transformOrigin = origin;
    if (gutter) element.style.marginTop = origin === 'bottom' ? `calc(${anchorGutter() || '2px'} * -1)` : anchorGutter();
}

// PrimeVue ContextMenu's position(): one pixel right of and below the pointer's page position, flipped to the
// left or above it when the menu would cross the viewport edge, and never past the scrolled top left corner.
export function pointerPosition(element: HTMLElement, pageX: number, pageY: number): void {
    const dimensions = element.offsetParent ? { width: element.offsetWidth, height: element.offsetHeight } : hiddenElementDimensions(element);
    const view = viewport();
    const scrollTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const scrollLeft = window.scrollX || document.documentElement.scrollLeft || document.body.scrollLeft || 0;
    let left = pageX + 1;
    let top = pageY + 1;
    if (left + dimensions.width - scrollLeft > view.width) left -= dimensions.width;
    if (top + dimensions.height - scrollTop > view.height) top -= dimensions.height;
    if (left < scrollLeft) left = scrollLeft;
    if (top < scrollTop) top = scrollTop;
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
}

export function getOuterWidth(element: Element | null | undefined): number {
    return element instanceof HTMLElement ? element.offsetWidth : 0;
}

// @primeuix/utils ZIndex: each overlay takes one more than the last one opened (plus the base when the last was
// of another kind), and gives its value back on clear.
export function createZIndex() {
    let stack: { key: string; value: number }[] = [];

    function last(key: string, base = 0): { key: string; value: number } {
        return stack[stack.length - 1] ?? { key, value: base };
    }

    return {
        set(key: string, element: HTMLElement | null | undefined, base: number): void {
            if (!element) return;
            const previous = last(key, base);
            const value = previous.value + (previous.key === key ? 0 : base) + 1;
            stack.push({ key, value });
            element.style.zIndex = String(value);
        },
        clear(element: HTMLElement | null | undefined): void {
            if (!element) return;
            const value = parseInt(element.style.zIndex, 10) || 0;
            stack = stack.filter((entry) => entry.value !== value);
            element.style.zIndex = '';
        }
    };
}

// One stack for the app, as PrimeVue's ZIndex is a module singleton.
export const ZIndex = createZIndex();

// PrimeVue's default `$primevue.config.zIndex.menu`.
export const MENU_Z_INDEX = 1000;

// PrimeVue's default `$primevue.config.zIndex.overlay`.
export const OVERLAY_Z_INDEX = 1000;

// PrimeVue's default `$primevue.config.zIndex.modal`.
export const MODAL_Z_INDEX = 1100;

// primevue/utils blockBodyScroll and unblockBodyScroll: the body gets the p-overflow-hidden class (overflow hidden and
// a right padding of --p-scrollbar-width, both important, in assets/layout/_utils.scss) so the page stops scrolling
// without shifting. PrimeVue keeps no count, so closing one of two blocking overlays unblocked the page under the
// other; this counts them.
//
// Reka's modal lock cannot be shared: its useBodyScrollLock also sets pointer-events none on the body
// (reka-ui shared/useBodyScrollLock.js), which would make a non-modal dialog and the page behind it unclickable. So the
// two locks stay separate and are kept from undoing each other: Reka saves and restores the body's inline overflow,
// which this never writes, and the important class holds while Reka's lock comes and goes.
let scrollBlocks = 0;

export function blockBodyScroll(): void {
    scrollBlocks += 1;
    if (scrollBlocks > 1) return;
    const body = document.body;
    body.style.setProperty('--p-scrollbar-width', `${window.innerWidth - document.documentElement.offsetWidth}px`);
    body.classList.add('p-overflow-hidden');
}

export function unblockBodyScroll(): void {
    if (scrollBlocks === 0) return;
    scrollBlocks -= 1;
    if (scrollBlocks > 0) return;
    const body = document.body;
    body.style.removeProperty('--p-scrollbar-width');
    body.classList.remove('p-overflow-hidden');
}

function isHiddenWithin(element: Element, container: Element): boolean {
    if (getComputedStyle(element).visibility === 'hidden') return true;
    for (let node: Element | null = element; node && node !== container; node = node.parentElement) {
        if (getComputedStyle(node).display === 'none') return true;
    }
    return false;
}

// The first and last tabbable elements of a container, by the rules of Reka's FocusScope (FocusScope/utils.js
// getTabbableEdges), so a check against them agrees with the edges FocusScope wraps at.
export function tabbableEdges(container: HTMLElement): [HTMLElement | undefined, HTMLElement | undefined] {
    const candidates: HTMLElement[] = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
        acceptNode: (node) => {
            const element = node as HTMLElement & { disabled?: boolean };
            const hiddenInput = element instanceof HTMLInputElement && element.type === 'hidden';
            if (element.disabled || element.hidden || hiddenInput) return NodeFilter.FILTER_SKIP;
            return element.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
    });
    while (walker.nextNode()) candidates.push(walker.currentNode as HTMLElement);
    const visible = candidates.filter((element) => !isHiddenWithin(element, container));
    return [visible[0], visible[visible.length - 1]];
}
