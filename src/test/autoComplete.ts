import { mount } from '@vue/test-utils';
import { vi } from 'vitest';
import { nextTick } from 'vue';
import AutoComplete from '@/components/AutoComplete.vue';
import { tracked } from '@/test/tracked';

// Shared by AutoComplete.test.ts and AutoComplete.keyboard.test.ts.
export const countries = [
    { name: 'Australia', code: 'AU' },
    { name: 'Austria', code: 'AT' }
];

export type Wrapper = ReturnType<typeof mount<typeof AutoComplete>>;

export function mountAuto(props: Record<string, unknown>): Wrapper {
    return tracked(mount(AutoComplete, { props: { suggestions: [], optionLabel: 'name', ...props }, attachTo: document.body }));
}

// Suggestions in the open panel, not the chips (which carry role=option inside their own listbox in multiple mode).
export function suggestions(): HTMLElement[] {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[data-slot=combobox-content] [role=option]'));
}

export function panel(): Element | null {
    return document.body.querySelector('[data-slot=combobox-content]');
}

export async function type(wrapper: Wrapper, text: string): Promise<void> {
    await wrapper.get('input').setValue(text);
}

// PrimeVue hides its overlay on a zero-delay timer, so a hide shows only once that timer has run (fake clock).
export async function flush(): Promise<void> {
    vi.advanceTimersByTime(0);
    await nextTick();
    await nextTick();
}

// Types, lets the default 300ms delay pass on the fake clock, and answers the search.
export async function openWith(wrapper: Wrapper, text: string, list: unknown[]): Promise<void> {
    await type(wrapper, text);
    vi.advanceTimersByTime(300);
    await wrapper.setProps({ suggestions: list });
    await nextTick();
}
