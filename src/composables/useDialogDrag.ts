import { onScopeDispose, toValue, type MaybeRefOrGetter } from 'vue';

interface DragOptions {
    draggable: MaybeRefOrGetter<boolean>;
    keepInViewport: MaybeRefOrGetter<boolean>;
    minX: MaybeRefOrGetter<number>;
    minY: MaybeRefOrGetter<number>;
    onDragStart: (event: MouseEvent) => void;
    onDragEnd: (event: MouseEvent | undefined) => void;
}

function viewport(): { width: number; height: number } {
    const root = document.documentElement;
    return { width: window.innerWidth || root.clientWidth || document.body.clientWidth, height: window.innerHeight || root.clientHeight || document.body.clientHeight };
}

/**
 * PrimeVue Dialog's header drag (dialog/Dialog.vue initDrag and the document drag listeners): a mouse down on the
 * header outside its buttons starts it, document mouse moves shift the dialog by the pointer delta, and with
 * keepInViewport an axis only moves while the dialog stays inside the viewport and past minX or minY.
 */
export function useDialogDrag(options: DragOptions) {
    let container: HTMLElement | null = null;
    let dragging = false;
    let lastPageX = 0;
    let lastPageY = 0;
    let bound = false;

    function initDrag(event: MouseEvent): void {
        const target = event.target as Element | null;
        // PrimeVue checks only the nearest div, so a button's own markup inside the actions still counts as the actions.
        if (target?.closest('div')?.getAttribute('data-slot') === 'dialog-header-actions') return;
        if (!toValue(options.draggable)) return;
        container = (event.currentTarget as Element | null)?.closest<HTMLElement>('[data-slot=dialog-content]') ?? null;
        if (!container) return;
        dragging = true;
        lastPageX = event.pageX;
        lastPageY = event.pageY;
        container.style.margin = '0';
        document.body.setAttribute('data-p-unselectable-text', 'true');
        document.body.style.userSelect = 'none';
        options.onDragStart(event);
    }

    // The dialog is centred with a translate, or anchored by bottom and right for some positions. The first move pins it
    // at its drawn place by left and top alone, so an axis that cannot move stays put (as PrimeVue's flex-placed dialog
    // does when only its other axis gets a position) and a bottom anchor does not stretch it between top and bottom.
    function pin(element: HTMLElement, marginLeft: number, marginTop: number): void {
        if (element.style.position === 'fixed') return;
        const rect = element.getBoundingClientRect();
        element.style.translate = 'none';
        element.style.position = 'fixed';
        element.style.right = 'auto';
        element.style.bottom = 'auto';
        element.style.left = `${rect.left - marginLeft}px`;
        element.style.top = `${rect.top - marginTop}px`;
    }

    function onMouseMove(event: MouseEvent): void {
        if (!dragging || !container) return;
        const width = container.offsetWidth;
        const height = container.offsetHeight;
        const deltaX = event.pageX - lastPageX;
        const deltaY = event.pageY - lastPageY;
        const style = getComputedStyle(container);
        const marginLeft = parseFloat(style.marginLeft) || 0;
        const marginTop = parseFloat(style.marginTop) || 0;
        pin(container, marginLeft, marginTop);
        const offset = container.getBoundingClientRect();
        const leftPos = offset.left + deltaX;
        const topPos = offset.top + deltaY;
        const view = viewport();

        if (toValue(options.keepInViewport)) {
            if (leftPos >= toValue(options.minX) && leftPos + width < view.width) {
                lastPageX = event.pageX;
                container.style.left = `${leftPos - marginLeft}px`;
            }
            if (topPos >= toValue(options.minY) && topPos + height < view.height) {
                lastPageY = event.pageY;
                container.style.top = `${topPos - marginTop}px`;
            }
        } else {
            lastPageX = event.pageX;
            container.style.left = `${leftPos - marginLeft}px`;
            lastPageY = event.pageY;
            container.style.top = `${topPos - marginTop}px`;
        }
    }

    function onMouseUp(event: MouseEvent): void {
        if (!dragging) return;
        dragging = false;
        document.body.removeAttribute('data-p-unselectable-text');
        document.body.style.userSelect = '';
        options.onDragEnd(event);
    }

    // Bound while the dialog shows, as PrimeVue binds them on enter and drops them after leave.
    function bind(): void {
        if (bound || !toValue(options.draggable)) return;
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        bound = true;
    }

    function unbind(): void {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        bound = false;
    }

    // PrimeVue ends a drag still running when the dialog starts to leave, by calling its mouse up listener with no event.
    function end(): void {
        if (dragging) {
            dragging = false;
            document.body.removeAttribute('data-p-unselectable-text');
            document.body.style.userSelect = '';
            options.onDragEnd(undefined);
        }
        container = null;
    }

    // PrimeVue's beforeUnmount only drops the listeners; no dragend is emitted from a component going away.
    onScopeDispose(() => {
        if (dragging) {
            document.body.removeAttribute('data-p-unselectable-text');
            document.body.style.userSelect = '';
        }
        dragging = false;
        container = null;
        unbind();
    });

    return { initDrag, bind, unbind, end };
}
