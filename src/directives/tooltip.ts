import type { DirectiveBinding, ObjectDirective } from 'vue';
import { cn } from '@/lib/utils';
import { isTouchDevice, scrollableParents } from '@/composables/useHideOnScrollOrResize';
import { getOuterWidth, ZIndex } from '@/utils/overlay';
import { sanitizeTooltipHtml } from '@/utils/sanitize';

/**
 * PrimeVue 4.5.5's Tooltip directive (tooltip/index.mjs), used as `v-tooltip="'text'"` or with an options object.
 * It shows on mouse enter (on focus with the `.focus` modifier) after showDelay, to the right of the element unless a
 * `.top`, `.bottom` or `.left` modifier names another side, falling back through the other sides when the tooltip
 * would leave the viewport; it hides on mouse leave (blur), a click, Escape, an ancestor scroll and a window resize.
 * Import it as `vTooltip` in `<script setup>`. While shown the element is described by the tooltip, which PrimeVue
 * does not do.
 */
export interface TooltipOptions {
    value?: string;
    disabled?: boolean;
    /** False renders the value as HTML through sanitizeTooltipHtml (scripts, handlers, javascript: URLs, style elements and form controls removed; classes and styles kept). For developer-authored markup only, never user content. */
    escape?: boolean;
    class?: string;
    fitContent?: boolean;
    id?: string;
    showDelay?: number;
    hideDelay?: number;
    /** False keeps the tooltip open while the pointer moves from the element onto it. */
    autoHide?: boolean;
}

export type TooltipValue = string | TooltipOptions | null | undefined;

type Side = 'right' | 'left' | 'top' | 'bottom';
type Modifiers = Partial<Record<Side | 'focus', boolean>>;

interface TooltipState {
    modifiers: Modifiers;
    value: string;
    disabled: boolean;
    escape: boolean;
    class: string | null;
    fitContent: boolean;
    idAttr: string;
    showDelay: number;
    hideDelay: number;
    autoHide: boolean;
    tooltipId: string | null;
    position: Side | null;
    pendingShow: boolean;
    showTimer?: ReturnType<typeof setTimeout>;
    hideTimer?: ReturnType<typeof setTimeout>;
    listeners: Partial<Record<'mouseenter' | 'mouseleave' | 'click' | 'focus' | 'blur' | 'keydown', (event: Event) => void>>;
    onResize: () => void;
    onScrollHide: () => void;
    scrollParents: Element[] | null;
    describedBy: boolean;
}

// PrimeVue's default `$primevue.config.zIndex.tooltip`.
const TOOLTIP_Z_INDEX = 1100;

const states = new WeakMap<HTMLElement, TooltipState>();
let uid = 0;

const newId = () => `pv_id_${++uid}_tooltip`;

function getModifiers(binding: DirectiveBinding<TooltipValue>): Modifiers {
    if (binding.modifiers && Object.keys(binding.modifiers).length) return binding.modifiers as Modifiers;
    // v-tooltip:[{ position: 'top', event: 'focus' }]
    const arg = binding.arg as unknown;
    if (arg && typeof arg === 'object') {
        return Object.entries(arg as Record<string, string>).reduce<Modifiers>((modifiers, [key, value]) => {
            if (key === 'event' || key === 'position') modifiers[value as Side | 'focus'] = true;
            return modifiers;
        }, {});
    }
    return {};
}

function viewport(): { width: number; height: number } {
    const root = document.documentElement;
    return { width: window.innerWidth || root.clientWidth || document.body.clientWidth, height: window.innerHeight || root.clientHeight || document.body.clientHeight };
}

const outerHeight = (element: Element | null | undefined) => (element instanceof HTMLElement ? element.offsetHeight : 0);

// Reads the binding the way PrimeVue's beforeMount and updated do; false when there is nothing to show.
function readValue(state: TooltipState, value: TooltipValue): boolean {
    if (!value) return false;
    if (typeof value === 'string') {
        state.value = value;
        state.disabled = false;
        state.escape = true;
        state.class = null;
        state.fitContent = true;
        state.idAttr ||= newId();
        state.showDelay = 0;
        state.hideDelay = 0;
        state.autoHide = true;
        return true;
    }
    if (typeof value !== 'object' || !value.value || value.value.trim() === '') return false;
    state.value = value.value;
    state.disabled = value.disabled ?? false;
    state.escape = value.escape ?? true;
    state.class = value.class || '';
    state.fitContent = value.fitContent ?? true;
    state.idAttr = value.id || state.idAttr || newId();
    state.showDelay = value.showDelay || 0;
    state.hideDelay = value.hideDelay || 0;
    state.autoHide = value.autoHide ?? true;
    return true;
}

function tooltipElement(state: TooltipState): HTMLElement | null {
    return state.tooltipId ? document.getElementById(state.tooltipId) : null;
}

function isTooltipPart(node: EventTarget | null): boolean {
    const slot = node instanceof Element ? node.getAttribute('data-slot') : null;
    return slot === 'tooltip' || slot === 'tooltip-arrow' || slot === 'tooltip-text';
}

function bindEvents(el: HTMLElement, state: TooltipState): void {
    const listeners = state.listeners;
    if (state.modifiers.focus) {
        listeners.focus = () => show(el, state.showDelay);
        listeners.blur = () => hide(el, state.hideDelay);
    } else {
        listeners.mouseenter = () => show(el, state.showDelay);
        listeners.mouseleave = (event) => {
            const { target, relatedTarget } = event as MouseEvent;
            // With autoHide off, moving from the element onto its own tooltip keeps it open.
            if (!state.autoHide && (isTooltipPart(target) || isTooltipPart(relatedTarget))) return;
            hide(el, state.hideDelay);
        };
        listeners.click = () => hide(el, state.hideDelay);
    }
    listeners.keydown = (event) => {
        if ((event as KeyboardEvent).code === 'Escape') hide(el, state.hideDelay);
    };
    for (const [type, listener] of Object.entries(listeners)) el.addEventListener(type, listener);
}

function unbindEvents(el: HTMLElement, state: TooltipState): void {
    for (const [type, listener] of Object.entries(state.listeners)) el.removeEventListener(type, listener);
    state.listeners = {};
    window.removeEventListener('resize', state.onResize);
    if (state.tooltipId) remove(el);
}

function bindScroll(el: HTMLElement, state: TooltipState): void {
    if (state.scrollParents) return;
    state.scrollParents = scrollableParents(el);
    for (const parent of state.scrollParents) parent.addEventListener('scroll', state.onScrollHide);
}

function unbindScroll(state: TooltipState): void {
    for (const parent of state.scrollParents ?? []) parent.removeEventListener('scroll', state.onScrollHide);
    state.scrollParents = null;
}

function create(el: HTMLElement, state: TooltipState): HTMLElement {
    const arrow = document.createElement('div');
    arrow.setAttribute('data-slot', 'tooltip-arrow');
    arrow.className = cn(
        'absolute size-0 border-solid border-transparent',
        'group-data-[p-position=right]/tooltip:-mt-1 group-data-[p-position=right]/tooltip:border-y-4 group-data-[p-position=right]/tooltip:border-r-4 group-data-[p-position=right]/tooltip:border-r-foreground',
        'group-data-[p-position=left]/tooltip:-mt-1 group-data-[p-position=left]/tooltip:border-y-4 group-data-[p-position=left]/tooltip:border-l-4 group-data-[p-position=left]/tooltip:border-l-foreground',
        'group-data-[p-position=top]/tooltip:-ml-1 group-data-[p-position=top]/tooltip:border-x-4 group-data-[p-position=top]/tooltip:border-t-4 group-data-[p-position=top]/tooltip:border-t-foreground',
        'group-data-[p-position=bottom]/tooltip:-ml-1 group-data-[p-position=bottom]/tooltip:border-x-4 group-data-[p-position=bottom]/tooltip:border-b-4 group-data-[p-position=bottom]/tooltip:border-b-foreground'
    );
    const text = document.createElement('div');
    text.setAttribute('data-slot', 'tooltip-text');
    text.className = 'max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs whitespace-pre-line break-words text-background';
    // PrimeVue writes the value with innerHTML when escape is false; it is sanitised here, keeping the developer's classes and styles.
    if (state.escape) text.textContent = state.value;
    else text.innerHTML = sanitizeTooltipHtml(state.value);

    const container = document.createElement('div');
    container.id = state.idAttr;
    container.setAttribute('role', 'tooltip');
    container.setAttribute('data-slot', 'tooltip');
    // The gutter between element and text is the container's padding on the side it opens, as in PrimeVue's theme.
    container.className = cn('group/tooltip absolute data-[p-position=left]:px-1 data-[p-position=right]:px-1 data-[p-position=top]:py-1 data-[p-position=bottom]:py-1', state.class);
    container.style.display = 'inline-block';
    if (state.fitContent) container.style.width = 'fit-content';
    if (state.autoHide) container.style.pointerEvents = 'none';
    container.append(arrow, text);
    document.body.appendChild(container);
    state.tooltipId = container.id;
    if (!el.hasAttribute('aria-describedby')) {
        el.setAttribute('aria-describedby', container.id);
        state.describedBy = true;
    }
    return container;
}

function remove(el: HTMLElement): void {
    const state = states.get(el);
    if (!state) return;
    const tip = tooltipElement(state);
    if (tip?.parentElement) {
        ZIndex.clear(tip);
        tip.remove();
    }
    if (state.describedBy) el.removeAttribute('aria-describedby');
    state.describedBy = false;
    state.tooltipId = null;
}

function hostOffset(element: HTMLElement): { left: number; top: number } {
    const rect = element.getBoundingClientRect();
    return { left: rect.left + window.scrollX, top: rect.top + window.scrollY };
}

function preAlign(tip: HTMLElement, state: TooltipState, side: Side): void {
    tip.style.left = '-999px';
    tip.style.top = '-999px';
    state.position = side;
    tip.setAttribute('data-p-position', side);
}

function align(el: HTMLElement, tip: HTMLElement, state: TooltipState, side: Side): void {
    preAlign(tip, state, side);
    const arrow = tip.querySelector<HTMLElement>('[data-slot=tooltip-arrow]')!;
    const host = hostOffset(el);
    const tipWidth = getOuterWidth(tip);
    const elementWidth = getOuterWidth(el);
    if (side === 'right' || side === 'left') {
        tip.style.left = `${side === 'right' ? host.left + elementWidth : host.left - tipWidth}px`;
        tip.style.top = `${host.top + (outerHeight(el) - outerHeight(tip)) / 2}px`;
        arrow.style.top = '50%';
        arrow.style.bottom = '';
        arrow.style.left = side === 'right' ? '0' : '';
        arrow.style.right = side === 'left' ? '0' : '';
        return;
    }
    let left = host.left + (elementWidth - tipWidth) / 2;
    if (left < 0) left = 0;
    else if (left + tipWidth > viewport().width) left = Math.floor(host.left + elementWidth - tipWidth);
    tip.style.left = `${left}px`;
    tip.style.top = `${side === 'top' ? host.top - outerHeight(tip) : host.top + outerHeight(el)}px`;
    // The arrow points at the centre of the element, measured from the tooltip's own left edge.
    arrow.style.left = `${host.left - hostOffset(tip).left + elementWidth / 2}px`;
    arrow.style.right = '';
    arrow.style.top = side === 'bottom' ? '0' : '';
    arrow.style.bottom = side === 'top' ? '0' : '';
}

function isOutOfBounds(tip: HTMLElement): boolean {
    const rect = tip.getBoundingClientRect();
    const view = viewport();
    return rect.left + getOuterWidth(tip) > view.width || rect.left < 0 || rect.top < 0 || rect.top + outerHeight(tip) > view.height;
}

// PrimeVue's fallback order for each requested side; the last entry is used even if it does not fit.
const fallbacks: Record<Side, Side[]> = {
    top: ['top', 'bottom', 'top'],
    bottom: ['bottom', 'top', 'bottom'],
    left: ['left', 'right', 'top', 'bottom', 'left'],
    right: ['right', 'left', 'top', 'bottom', 'right']
};

function position(el: HTMLElement, tip: HTMLElement, state: TooltipState): void {
    const requested: Side = state.modifiers.top ? 'top' : state.modifiers.left ? 'left' : state.modifiers.bottom ? 'bottom' : 'right';
    const order = fallbacks[requested];
    for (const [index, side] of order.entries()) {
        align(el, tip, state, side);
        if (index === order.length - 1 || !isOutOfBounds(tip)) return;
    }
}

function tooltipActions(el: HTMLElement): void {
    const state = states.get(el);
    if (!state || state.disabled || !el.isConnected || !state.pendingShow) return;
    state.pendingShow = false;
    remove(el);
    const tip = create(el, state);
    position(el, tip, state);
    window.addEventListener('resize', state.onResize);
    const onTooltipLeave = () => {
        hide(el);
        tip.removeEventListener('mouseleave', onTooltipLeave);
        // PrimeVue drops the element's mouseenter for 50ms so the pointer coming back from the tooltip does not reopen it at once.
        const enter = state.listeners.mouseenter;
        if (!enter) return;
        el.removeEventListener('mouseenter', enter);
        setTimeout(() => {
            if (state.listeners.mouseenter === enter) el.addEventListener('mouseenter', enter);
        }, 50);
    };
    tip.addEventListener('mouseleave', onTooltipLeave);
    bindScroll(el, state);
    ZIndex.set('tooltip', tip, TOOLTIP_Z_INDEX);
}

function show(el: HTMLElement, showDelay: number): void {
    const state = states.get(el);
    if (!state) return;
    clearTimeout(state.showTimer);
    clearTimeout(state.hideTimer);
    state.showTimer = setTimeout(() => tooltipActions(el), showDelay);
    state.pendingShow = true;
}

function tooltipRemoval(el: HTMLElement): void {
    const state = states.get(el);
    remove(el);
    if (!state) return;
    unbindScroll(state);
    window.removeEventListener('resize', state.onResize);
}

// Without a delay (scroll, resize) the tooltip goes at once; with one, even 0, on the next task.
function hide(el: HTMLElement, hideDelay?: number): void {
    const state = states.get(el);
    if (!state) return;
    clearTimeout(state.showTimer);
    clearTimeout(state.hideTimer);
    state.pendingShow = false;
    if (hideDelay === undefined) tooltipRemoval(el);
    else state.hideTimer = setTimeout(() => tooltipRemoval(el), hideDelay);
}

function createState(el: HTMLElement, binding: DirectiveBinding<TooltipValue>): TooltipState {
    const state = {
        modifiers: getModifiers(binding),
        value: '',
        disabled: false,
        escape: true,
        class: null,
        fitContent: true,
        idAttr: '',
        showDelay: 0,
        hideDelay: 0,
        autoHide: true,
        tooltipId: null,
        position: null,
        pendingShow: false,
        listeners: {},
        scrollParents: null,
        describedBy: false,
        // PrimeVue's resize listener hides unless the device has touch, then drops itself.
        onResize: () => {
            if (!isTouchDevice()) hide(el);
            window.removeEventListener('resize', state.onResize);
        },
        onScrollHide: () => hide(el)
    } as TooltipState;
    return state;
}

export const vTooltip: ObjectDirective<HTMLElement, TooltipValue> = {
    beforeMount(el, binding) {
        const state = createState(el, binding);
        states.set(el, state);
        if (!readValue(state, binding.value)) return;
        bindEvents(el, state);
        el.setAttribute('data-pd-tooltip', 'true');
    },
    updated(el, binding) {
        const state = states.get(el);
        if (!state) return;
        state.modifiers = getModifiers(binding);
        unbindEvents(el, state);
        if (!readValue(state, binding.value)) return;
        bindEvents(el, state);
    },
    unmounted(el) {
        const state = states.get(el);
        if (!state) return;
        hide(el, 0);
        remove(el);
        unbindEvents(el, state);
        unbindScroll(state);
        states.delete(el);
    }
};
