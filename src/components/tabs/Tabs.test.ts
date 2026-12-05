import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from '.';

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

interface HarnessOptions {
    tabs?: Record<string, unknown>;
    disabled?: string[];
    panels?: boolean;
}

function mountTabs(options: HarnessOptions = {}) {
    const value = ref<string | number | undefined>('0');
    const Harness = defineComponent({
        components: { Tabs, TabList, Tab, TabPanels, TabPanel },
        setup: () => ({ value, tabsProps: options.tabs ?? {}, disabled: options.disabled ?? [], panels: options.panels ?? true }),
        template: `
            <Tabs v-model:value="value" v-bind="tabsProps">
                <TabList>
                    <Tab v-for="v in ['0', '1', '2', '3']" :key="v" :value="v" :disabled="disabled.includes(v)">Header {{ v }}</Tab>
                </TabList>
                <TabPanels v-if="panels">
                    <TabPanel v-for="v in ['0', '1', '2', '3']" :key="v" :value="v"><p>Content {{ v }}</p></TabPanel>
                </TabPanels>
            </Tabs>`
    });
    const wrapper = tracked(mount(Harness, { attachTo: document.body }));
    const tabs = () => wrapper.findAll<HTMLButtonElement>('[role=tab]').map((t) => t.element);
    const panels = () => wrapper.findAll<HTMLElement>('[role=tabpanel]').map((p) => p.element);
    return { wrapper, value, tabs, panels };
}

// Keys reach the tab as the browser delivers them: on the focused element, bubbling, with PrimeVue's event.code.
async function press(code: string, key = code): Promise<KeyboardEvent> {
    const target = document.activeElement as HTMLElement;
    const event = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await nextTick();
    return event;
}

const selected = (tabs: HTMLElement[]) => tabs.map((t) => t.getAttribute('aria-selected'));
const focusedText = () => document.activeElement?.textContent?.trim();

describe('Tabs', () => {
    it('links each tab and panel by id and shows only the active panel, keeping the others in the DOM', () => {
        const { tabs, panels } = mountTabs();
        expect(selected(tabs())).toEqual(['true', 'false', 'false', 'false']);
        tabs().forEach((tab, i) => {
            expect(tab.getAttribute('aria-controls')).toBe(panels()[i]!.id);
            expect(panels()[i]!.getAttribute('aria-labelledby')).toBe(tab.id);
        });
        expect(panels()).toHaveLength(4);
        expect(panels().map((p) => p.style.display)).toEqual(['', 'none', 'none', 'none']);
        expect(panels().map((p) => p.getAttribute('tabindex'))).toEqual(['0', '0', '0', '0']);
    });

    it('activates a tab on click and emits update:value', async () => {
        const { tabs, panels, value } = mountTabs();
        tabs()[2]!.click();
        await nextTick();
        expect(value.value).toBe('2');
        expect(selected(tabs())).toEqual(['false', 'false', 'true', 'false']);
        expect(panels().map((p) => p.style.display)).toEqual(['none', 'none', '', 'none']);
    });

    it('does not activate on mousedown alone, only on the click', async () => {
        const { tabs, value } = mountTabs();
        tabs()[1]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
        await nextTick();
        expect(value.value).toBe('0');
    });

    // B130: PrimeVue's selectOnFocus defaults to false, so the arrow keys only move focus.
    it('moves focus with ArrowRight and ArrowLeft without activating, wrapping at the ends', async () => {
        const { tabs, value } = mountTabs();
        tabs()[0]!.focus();
        await press('ArrowRight');
        expect(focusedText()).toBe('Header 1');
        expect(value.value).toBe('0');
        await press('ArrowLeft');
        await press('ArrowLeft');
        expect(focusedText()).toBe('Header 3');
        await press('ArrowRight');
        expect(focusedText()).toBe('Header 0');
        expect(value.value).toBe('0');
    });

    it('moves focus to the first and last tab with Home and End, skipping disabled tabs', async () => {
        const { tabs } = mountTabs({ disabled: ['1', '3'] });
        tabs()[0]!.focus();
        await press('End');
        expect(focusedText()).toBe('Header 2');
        await press('Home');
        expect(focusedText()).toBe('Header 0');
        await press('ArrowRight');
        expect(focusedText()).toBe('Header 2');
        await press('ArrowRight');
        expect(focusedText()).toBe('Header 0');
    });

    it('prevents the default of the navigation keys and ignores ArrowUp and ArrowDown', async () => {
        const { tabs } = mountTabs();
        tabs()[0]!.focus();
        expect((await press('ArrowRight')).defaultPrevented).toBe(true);
        expect((await press('Home')).defaultPrevented).toBe(true);
        expect((await press('ArrowDown')).defaultPrevented).toBe(false);
        expect(focusedText()).toBe('Header 0');
    });

    it.each([
        ['Enter', 'Enter'],
        ['NumpadEnter', 'Enter'],
        ['Space', ' ']
    ])('activates the focused tab with %s', async (code, key) => {
        const { tabs, value } = mountTabs();
        tabs()[0]!.focus();
        await press('ArrowRight');
        await press(code, key);
        expect(value.value).toBe('1');
        expect(selected(tabs())).toEqual(['false', 'true', 'false', 'false']);
    });

    it('activates a tab as it takes focus when selectOnFocus is set', async () => {
        const { tabs, value } = mountTabs({ tabs: { selectOnFocus: true } });
        tabs()[0]!.focus();
        await press('ArrowRight');
        expect(value.value).toBe('1');
    });

    // PrimeVue keeps the tab stop on the active tab: focus moved by the arrows does not take it along.
    it('keeps tabindex 0 on the active tab only, wherever focus has moved', async () => {
        const { tabs } = mountTabs({ tabs: { tabindex: 0 } });
        tabs()[0]!.focus();
        await press('ArrowRight');
        await press('ArrowRight');
        expect(tabs().map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);
    });

    it('scrolls the last or first tab into view with PageDown and PageUp without moving focus', async () => {
        const { tabs } = mountTabs();
        const scrolled: string[] = [];
        const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
            scrolled.push(this.textContent!.trim());
        });
        tabs()[1]!.focus();
        expect((await press('PageDown')).defaultPrevented).toBe(true);
        expect(focusedText()).toBe('Header 1');
        await press('PageUp');
        expect(focusedText()).toBe('Header 1');
        expect(scrolled).toEqual(['Header 3', 'Header 0']);
        spy.mockRestore();
    });

    it('renders only the active panel when lazy', async () => {
        const { tabs, panels } = mountTabs({ tabs: { lazy: true } });
        expect(panels().map((p) => p.textContent?.trim())).toEqual(['Content 0']);
        tabs()[3]!.click();
        await nextTick();
        expect(panels().map((p) => p.textContent?.trim())).toEqual(['Content 3']);
    });

    it('follows a value changed by the parent', async () => {
        const { tabs, value } = mountTabs();
        value.value = '3';
        await nextTick();
        expect(selected(tabs())).toEqual(['false', 'false', 'false', 'true']);
    });

    it('renders a disabled tab as a disabled button that ignores clicks', async () => {
        const { tabs, value } = mountTabs({ disabled: ['2'] });
        expect(tabs()[2]!.disabled).toBe(true);
        tabs()[2]!.click();
        await nextTick();
        expect(value.value).toBe('0');
    });
});

describe('TabList navigators', () => {
    // jsdom has no layout, so the viewport's scroll geometry is set by hand on the content element.
    function overflow(content: HTMLElement, { scrollWidth, width }: { scrollWidth: number; width: number }) {
        Object.defineProperty(content, 'scrollWidth', { configurable: true, value: scrollWidth });
        Object.defineProperty(content, 'offsetWidth', { configurable: true, value: width });
        Object.defineProperty(content.parentElement!, 'offsetWidth', { configurable: true, value: width });
        vi.spyOn(window, 'getComputedStyle').mockImplementation(
            () => ({ paddingLeft: '0', paddingRight: '0', borderLeftWidth: '0', borderRightWidth: '0', paddingTop: '0', paddingBottom: '0', borderTopWidth: '0', borderBottomWidth: '0', direction: 'ltr' }) as CSSStyleDeclaration
        );
    }

    afterEach(() => vi.restoreAllMocks());

    it('shows Next while the tabs overflow, Previous once scrolled, and scrolls by 80% of the visible width', async () => {
        const { wrapper } = mountTabs();
        const content = wrapper.get<HTMLElement>('[data-slot=tab-list-content]').element;
        overflow(content, { scrollWidth: 500, width: 200 });
        content.dispatchEvent(new Event('scroll'));
        await nextTick();
        expect(wrapper.find('[aria-label=Previous]').exists()).toBe(false);
        await wrapper.get('[aria-label=Next]').trigger('click');
        expect(content.scrollLeft).toBe(160);
        content.dispatchEvent(new Event('scroll'));
        await nextTick();
        expect(wrapper.find('[aria-label=Previous]').exists()).toBe(true);
    });

    it('hides Next once the tabs fit', async () => {
        const { wrapper } = mountTabs();
        const content = wrapper.get<HTMLElement>('[data-slot=tab-list-content]').element;
        overflow(content, { scrollWidth: 200, width: 200 });
        content.dispatchEvent(new Event('scroll'));
        await nextTick();
        expect(wrapper.find('[aria-label=Next]').exists()).toBe(false);
        expect(wrapper.find('[aria-label=Previous]').exists()).toBe(false);
    });

    it('renders no navigators when showNavigators is false', async () => {
        const { wrapper } = mountTabs({ tabs: { showNavigators: false } });
        await nextTick();
        expect(wrapper.find('[aria-label=Next]').exists()).toBe(false);
    });

    it('sizes and places the active bar under the active tab', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const { wrapper, tabs } = mountTabs();
        Object.defineProperty(tabs()[2]!, 'offsetWidth', { configurable: true, value: 120 });
        vi.spyOn(tabs()[2]!, 'getBoundingClientRect').mockReturnValue({ left: 250, top: 0 } as DOMRect);
        vi.spyOn(wrapper.get('[role=tablist]').element, 'getBoundingClientRect').mockReturnValue({ left: 50, top: 0 } as DOMRect);
        tabs()[2]!.click();
        await nextTick();
        await nextTick();
        const bar = wrapper.get<HTMLElement>('[data-slot=tab-list-active-bar]').element;
        expect(bar.getAttribute('aria-hidden')).toBe('true');
        expect(bar.style.width).toBe('120px');
        expect(bar.style.left).toBe('200px');
        vi.useRealTimers();
    });
});
