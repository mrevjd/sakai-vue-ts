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

// primevue/utils blockBodyScroll and unblockBodyScroll: the page stops scrolling and the body is padded by the
// scrollbar's width so the content does not shift. PrimeVue keeps no count, so closing one of two blocking
// overlays unblocked the page under the other; this counts them.
let scrollBlocks = 0;
let savedBodyStyle: { overflow: string; paddingRight: string } | null = null;

export function blockBodyScroll(): void {
    scrollBlocks += 1;
    if (scrollBlocks > 1) return;
    const body = document.body;
    savedBodyStyle = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    const scrollbarWidth = window.innerWidth - document.documentElement.offsetWidth;
    body.style.setProperty('--p-scrollbar-width', `${scrollbarWidth}px`);
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) body.style.paddingRight = `${scrollbarWidth}px`;
}

export function unblockBodyScroll(): void {
    if (scrollBlocks === 0) return;
    scrollBlocks -= 1;
    if (scrollBlocks > 0) return;
    const body = document.body;
    body.style.removeProperty('--p-scrollbar-width');
    body.style.overflow = savedBodyStyle?.overflow ?? '';
    body.style.paddingRight = savedBodyStyle?.paddingRight ?? '';
    savedBodyStyle = null;
}
