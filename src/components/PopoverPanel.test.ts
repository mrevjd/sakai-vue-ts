import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { Popover, PopoverTrigger } from '@/components/ui/popover';
import { tracked, unmountTracked } from '@/test/tracked';
import PopoverPanel from './PopoverPanel.vue';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

// Reka's FocusScope focuses on the tick after mount.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const flush = async () => {
    await settle();
    await settle();
};

const panel = () => document.querySelector<HTMLElement>('[data-slot=popover-content]');
const button = (name: string) => document.querySelector<HTMLElement>(`[aria-label="${name}"]`);

function tab(element: Element, shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', shiftKey, bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event;
}

async function openPanel(autofocusSecond = false) {
    const open = ref(false);
    const Harness = defineComponent({
        setup: () => () =>
            h('div', [
                h(Popover, { open: open.value, 'onUpdate:open': (value: boolean) => (open.value = value) }, () => [
                    h(PopoverTrigger, { asChild: true }, () => h('button', { 'aria-label': 'Show' }, 'Show')),
                    h(PopoverPanel, null, () => [h('button', { 'aria-label': 'First' }, 'First'), h('button', { 'aria-label': 'Last', autofocus: autofocusSecond || undefined }, 'Last')])
                ]),
                h('input', { 'aria-label': 'Elsewhere' })
            ])
    });
    tracked(mount(Harness, { attachTo: document.body }));
    button('Show')!.focus();
    open.value = true;
    await flush();
    return { open };
}

// PrimeVue 4.5.5's Popover (popover/Popover.vue): opening focuses only an [autofocus] element, focus leaving the panel
// does not hide it, and its FocusTrap directive wraps Tab at the edges once focus is inside.
describe('PopoverPanel focus (browser check item 18)', () => {
    it('leaves focus on the trigger when nothing inside is marked autofocus', async () => {
        await openPanel();
        expect(panel()).not.toBeNull();
        expect(document.activeElement).toBe(button('Show'));
    });

    it('focuses an [autofocus] element inside on open', async () => {
        await openPanel(true);
        expect(document.activeElement).toBe(button('Last'));
    });

    it('stays open when focus moves to an element outside it', async () => {
        const { open } = await openPanel();
        button('Elsewhere')!.focus();
        await flush();
        expect(open.value).toBe(true);
        expect(panel()).not.toBeNull();
    });

    it('wraps Tab from the last control to the first once focus is inside, as its focus trap does', async () => {
        await openPanel();
        button('Last')!.focus();
        const event = tab(button('Last')!);
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(button('First'));
    });

    it('wraps Shift+Tab from the first control to the last', async () => {
        await openPanel();
        button('First')!.focus();
        const event = tab(button('First')!, true);
        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(button('Last'));
    });
});
