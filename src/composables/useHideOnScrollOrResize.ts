import { onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue';

const SCROLLABLE = /(auto|scroll)/;

function isScrollable(element: Element): boolean {
    const style = window.getComputedStyle(element);
    return SCROLLABLE.test(style.overflow) || SCROLLABLE.test(style.overflowX) || SCROLLABLE.test(style.overflowY);
}

// @primeuix/utils getScrollableParents: every ancestor up to (not including) the document whose overflow is auto
// or scroll, crossing shadow roots to their host. The window is not one of them, so a page scroll only counts
// when html or body is itself set to scroll.
export function scrollableParents(element: Element): Element[] {
    const parents: Element[] = [];
    let node: Node | null = element.parentNode;
    while (node && node.nodeType !== Node.DOCUMENT_NODE) {
        if (node instanceof ShadowRoot) node = node.host;
        if (node instanceof Element && isScrollable(node)) parents.push(node);
        node = node.parentNode;
    }
    return parents;
}

// @primeuix/utils isTouchDevice.
export function isTouchDevice(): boolean {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/**
 * PrimeVue's ConnectedOverlayScrollHandler and resize listener, shared by its ColumnFilter, Popover and
 * ConfirmPopup: while open, the overlay hides when any scrollable ancestor of its anchor scrolls, and when the
 * window resizes unless the device has touch. Reka's popovers instead follow the anchor and stay open.
 */
export function useHideOnScrollOrResize(anchor: MaybeRefOrGetter<Element | null | undefined>, open: MaybeRefOrGetter<boolean>, hide: () => void): void {
    let unbind: (() => void) | undefined;

    function release(): void {
        unbind?.();
        unbind = undefined;
    }

    function onResize(): void {
        if (!isTouchDevice()) hide();
    }

    // Post flush, so an anchor rendered in the same update as the open state is in the DOM to walk up from.
    watch(
        () => [toValue(open), toValue(anchor)] as const,
        ([isOpen, element]) => {
            release();
            if (!isOpen || !element) return;
            // Taken once on open, as PrimeVue does when its overlay enters.
            const parents = scrollableParents(element);
            for (const parent of parents) parent.addEventListener('scroll', hide);
            window.addEventListener('resize', onResize);
            unbind = () => {
                for (const parent of parents) parent.removeEventListener('scroll', hide);
                window.removeEventListener('resize', onResize);
            };
        },
        { immediate: true, flush: 'post' }
    );

    onScopeDispose(release);
}
