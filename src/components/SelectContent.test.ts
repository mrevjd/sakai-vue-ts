import { mount } from '@vue/test-utils';
import type { SelectContentProps } from 'reka-ui';
import { afterAll, afterEach, beforeAll, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import SelectContent from './SelectContent.vue';
import { Select, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { tracked, unmountTracked } from '@/test/tracked';
import { withoutTouch } from '@/test/touch';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// A Select as the pages build one, inside a scrolling box, with a button outside it to press.
const Harness = defineComponent({
    // Registered as UiSelect: "select" is a reserved HTML element name.
    components: { UiSelect: Select, SelectContent, SelectItem, SelectTrigger, SelectValue },
    setup() {
        const value = ref('a');
        const outsideClicks = ref(0);
        return { value, outsideClicks };
    },
    template: `
        <div>
            <div data-testid="scroller" style="overflow: auto; height: 50px">
                <UiSelect v-model="value">
                    <SelectTrigger aria-label="Pick"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="a">A</SelectItem>
                        <SelectItem value="b">B</SelectItem>
                    </SelectContent>
                </UiSelect>
            </div>
            <button type="button" data-testid="outside" @click="outsideClicks++">Outside</button>
        </div>`
});

// A call site that overrides the defaults and adds a class, to show the wrapper forwards what it is given.
const Overriding = defineComponent({
    components: { UiSelect: Select, SelectContent, SelectItem, SelectTrigger, SelectValue },
    setup() {
        return { value: ref('a') };
    },
    template: `
        <UiSelect v-model="value">
            <SelectTrigger aria-label="Pick"><SelectValue /></SelectTrigger>
            <SelectContent position="item-aligned" class="w-40">
                <SelectItem value="a">A</SelectItem>
            </SelectContent>
        </UiSelect>`
});

function content(): Element | null {
    return document.body.querySelector('[data-slot=select-content]');
}

// jsdom has no PointerEvent constructor; a MouseEvent of the pointer type carries the button Reka reads.
function pointer(target: Element, type: 'pointerdown' | 'pointerup'): void {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
}

async function press(target: Element): Promise<void> {
    pointer(target, 'pointerdown');
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    pointer(target, 'pointerup');
    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
    (target as HTMLElement).click();
    await settle();
    await nextTick();
}

async function openSelect(wrapper: ReturnType<typeof mount>): Promise<HTMLElement> {
    const trigger = wrapper.get('[aria-label=Pick]').element as HTMLElement;
    await press(trigger);
    expect(content()).not.toBeNull();
    // Reka binds its outside-press listener a tick after opening.
    await settle();
    return trigger;
}

describe('SelectContent (PrimeVue Select overlay)', () => {
    // jsdom lacks pointer capture, which Reka's Select trigger calls.
    const proto = Element.prototype as Partial<Pick<Element, 'hasPointerCapture' | 'releasePointerCapture'>>;
    const stubbed = !proto.hasPointerCapture;
    beforeAll(() => {
        if (!stubbed) return;
        proto.hasPointerCapture = () => false;
        proto.releasePointerCapture = () => undefined;
    });
    afterAll(() => {
        if (!stubbed) return;
        delete proto.hasPointerCapture;
        delete proto.releasePointerCapture;
    });
    afterEach(() => {
        unmountTracked();
        document.body.innerHTML = '';
        document.body.removeAttribute('style');
        vi.restoreAllMocks();
    });

    it("types its props as Reka's SelectContentProps, so call sites are checked", () => {
        type Props = InstanceType<typeof SelectContent>['$props'];
        expectTypeOf<Props['position']>().toEqualTypeOf<SelectContentProps['position']>();
        expectTypeOf<Props['sideOffset']>().toEqualTypeOf<SelectContentProps['sideOffset']>();
    });

    it('forwards what a call site passes over its own defaults', async () => {
        const wrapper = tracked(mount(Overriding, { attachTo: document.body }));
        await openSelect(wrapper);
        // item-aligned placement reports no side, popper placement does.
        expect(content()!.hasAttribute('data-side')).toBe(false);
        expect(content()!.className).toContain('w-40');
    });

    it('leaves the page scrollable and clickable while open', async () => {
        const wrapper = tracked(mount(Harness, { attachTo: document.body }));
        await openSelect(wrapper);
        expect(document.body.style.overflow).not.toBe('hidden');
        expect(document.body.style.pointerEvents).not.toBe('none');
    });

    it('closes on a press outside, and the press reaches what it landed on', async () => {
        const wrapper = tracked(mount(Harness, { attachTo: document.body }));
        await openSelect(wrapper);
        await press(wrapper.get('[data-testid=outside]').element);
        expect(content()).toBeNull();
        expect((wrapper.vm as unknown as { outsideClicks: number }).outsideClicks).toBe(1);
    });

    it('closes, without reopening, when the trigger is pressed while open', async () => {
        const wrapper = tracked(mount(Harness, { attachTo: document.body }));
        const trigger = await openSelect(wrapper);
        await press(trigger);
        await settle();
        expect(content()).toBeNull();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes when a scrolling ancestor scrolls', async () => {
        const wrapper = tracked(mount(Harness, { attachTo: document.body }));
        await openSelect(wrapper);
        wrapper.get('[data-testid=scroller]').element.dispatchEvent(new Event('scroll'));
        await settle();
        expect(content()).toBeNull();
    });

    it('closes on a window resize on a mouse device, and stays open on a touch device', async () => {
        await withoutTouch(async () => {
            const wrapper = tracked(mount(Harness, { attachTo: document.body }));
            await openSelect(wrapper);
            window.dispatchEvent(new Event('resize'));
            await settle();
            expect(content()).toBeNull();
            wrapper.unmount();
        });
        const touch = tracked(mount(Harness, { attachTo: document.body }));
        await openSelect(touch);
        window.dispatchEvent(new Event('resize'));
        await settle();
        expect(content()).not.toBeNull();
    });
});
