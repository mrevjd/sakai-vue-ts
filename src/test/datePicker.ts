import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import DatePicker from '@/components/DatePicker.vue';
import { tracked } from './tracked';

// Shared by the DatePicker test files. Each mounts into document.body, because the overlay is teleported there.

export function mountDatePicker(props: Record<string, unknown> = {}, attachTo: Element = document.body): VueWrapper {
    return tracked(mount(DatePicker, { props: { modelValue: null, ...props }, attachTo }));
}

export function slot(name: string): HTMLElement {
    const element = document.querySelector<HTMLElement>(`[data-slot=${name}]`);
    if (!element) throw new Error(`no ${name}`);
    return element;
}

export function all(name: string): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(`[data-slot=${name}]`)];
}

export function day(value: string): HTMLElement {
    const cell = document.querySelector<HTMLElement>(`[data-slot=calendar-cell-trigger][data-value="${value}"]`);
    if (!cell) throw new Error(`no day cell ${value}`);
    return cell;
}

export function overlay(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[data-slot=date-picker-content]');
}

// Focus opens the overlay (showOnFocus); the click covers a field that kept focus after the overlay closed.
// Looked up in the document, not a wrapper, because the picker may itself sit in another teleported overlay.
export async function openOverlay(): Promise<void> {
    const field = slot('date-picker-input');
    field.focus();
    await nextTick();
    field.click();
    await nextTick();
    await nextTick();
}

export function lastEmitted(wrapper: VueWrapper): unknown {
    return wrapper.emitted('update:modelValue')?.at(-1)?.[0];
}

export function press(element: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...init });
    element.dispatchEvent(event);
    return event;
}

export async function click(element: Element, init: MouseEventInit = {}): Promise<void> {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
    await nextTick();
    await nextTick();
}

export const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// The visible text: a cell's hidden live region (PrimeVue's p-hidden-accessible copy of the day, month or year)
// is left out.
export function text(element: Element | null | undefined): string | undefined {
    if (!element) return undefined;
    const copy = element.cloneNode(true) as Element;
    for (const live of copy.querySelectorAll('[data-slot=date-picker-live]')) live.remove();
    return copy.textContent?.trim();
}
