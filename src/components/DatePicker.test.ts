import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { click, day, lastEmitted, mountDatePicker, openOverlay, overlay, press, slot, wait } from '@/test/datePicker';
import { fakeToday } from '@/test/today';
import { unmountTracked } from '@/test/tracked';

// West of UTC, so a typed date that went through UTC would come back a day early.
vi.stubEnv('TZ', 'America/Los_Angeles');
// Restored after this file, so the zone cannot leak into another file the same worker runs.
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
    fakeToday(new Date(2026, 10, 14, 12));
});

afterEach(() => {
    unmountTracked();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

function input(): HTMLInputElement {
    return slot('date-picker-input') as HTMLInputElement;
}

// What a browser sends for each typed character: the new value, then an input event.
async function type(value: string): Promise<void> {
    const field = input();
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
}

function ymd(value: unknown): [number, number, number] | null {
    return value instanceof Date ? [value.getFullYear(), value.getMonth() + 1, value.getDate()] : null;
}

describe('DatePicker field (B69)', () => {
    it('runs in the stubbed zone, west of UTC', () => {
        expect(new Date(2026, 10, 14).getTimezoneOffset()).toBe(480);
    });

    it('is a text field showing the placeholder, then the formatted model', async () => {
        const wrapper = mountDatePicker({ placeholder: 'mm/dd/yyyy' });
        expect(input().tagName).toBe('INPUT');
        expect(input().value).toBe('');
        expect(input().placeholder).toBe('mm/dd/yyyy');
        await wrapper.setProps({ modelValue: new Date(2020, 4, 6) });
        expect(input().value).toBe('05/06/2020');
        await wrapper.setProps({ dateFormat: 'dd M yy', modelValue: new Date(2020, 4, 7) });
        expect(input().value).toBe('07 May 2020');
    });

    it('carries PrimeVue combobox semantics and no browser autocomplete or virtual keyboard', async () => {
        mountDatePicker();
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-haspopup')).toBe('dialog');
        expect(input().getAttribute('aria-autocomplete')).toBe('none');
        expect(input().getAttribute('autocomplete')).toBe('off');
        expect(input().getAttribute('inputmode')).toBe('none');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        input().focus();
        await nextTick();
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(input().getAttribute('aria-controls')).toBe(overlay()!.id);
        expect(overlay()!.getAttribute('role')).toBe('dialog');
        expect(overlay()!.getAttribute('aria-modal')).toBe('true');
        expect(overlay()!.getAttribute('aria-label')).toBe('Choose Date');
    });

    it('opens the calendar on focus and keeps focus in the field (showOnFocus)', async () => {
        mountDatePicker();
        input().focus();
        await nextTick();
        await nextTick();
        expect(overlay()).not.toBeNull();
        expect(document.activeElement).toBe(input());
    });

    it('opens on a click in the field when it is focused but closed', async () => {
        mountDatePicker();
        input().focus();
        await nextTick();
        press(input(), 'Escape');
        await wait(20);
        expect(overlay()).toBeNull();
        await click(input());
        expect(overlay()).not.toBeNull();
    });

    it('takes a typed date as the model, that local day at midnight, leaving a partial date as typed', async () => {
        const wrapper = mountDatePicker();
        input().focus();
        await nextTick();
        await type('11/1');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(input().value).toBe('11/1');
        await type('1/5/2027');
        const typed = lastEmitted(wrapper) as Date;
        expect(ymd(typed)).toEqual([2027, 1, 5]);
        expect(typed.getHours()).toBe(0);
        // The calendar follows the typed date (updateCurrentMetaData).
        expect(slot('date-picker-select-month').textContent?.trim()).toBe('January');
        expect(slot('date-picker-select-year').textContent?.trim()).toBe('2027');
    });

    // PrimeVue 4.5.5, run in jsdom: once the text parses, its InputText shows the formatted model ("1/5/2027"
    // becomes "01/05/2027", and so does the same date typed again as "1/05/2027"), and DatePicker's updated hook
    // puts the caret back where the keystroke left it. Text that does not parse stays as typed.
    it('rewrites a whole typed date in the format at once, keeping the caret where it was', async () => {
        mountDatePicker();
        input().focus();
        await type('1/5/2027');
        expect(input().value).toBe('01/05/2027');
        expect(input().selectionStart).toBe(8);
        expect(input().selectionEnd).toBe(8);
        await type('1/05/2027');
        expect(input().value).toBe('01/05/2027');
        await type('1/05/2027x');
        expect(input().value).toBe('1/05/2027x');
    });

    it('reads typed text with the dateFormat in use', async () => {
        const wrapper = mountDatePicker({ dateFormat: 'dd M yy' });
        input().focus();
        await type('14 Nov 2026');
        expect(ymd(lastEmitted(wrapper))).toEqual([2026, 11, 14]);
    });

    it('formats the field on blur, and puts back the model when the text was not a date', async () => {
        const wrapper = mountDatePicker({ modelValue: new Date(2026, 10, 14) });
        input().focus();
        await type('1/5/2027');
        await wrapper.setProps({ modelValue: lastEmitted(wrapper) });
        input().blur();
        await nextTick();
        expect(input().value).toBe('01/05/2027');
        input().focus();
        await type('01/05/20');
        input().blur();
        await nextTick();
        expect(input().value).toBe('01/05/2027');
        expect(ymd(lastEmitted(wrapper))).toEqual([2027, 1, 5]);
    });

    it('clears the model when the text is emptied', async () => {
        const wrapper = mountDatePicker({ modelValue: new Date(2026, 10, 14) });
        input().focus();
        await type('');
        expect(lastEmitted(wrapper)).toBeNull();
    });

    it('closes on Enter after a whole typed date, but not on Enter over a partial one', async () => {
        mountDatePicker();
        input().focus();
        await nextTick();
        await type('11/2');
        press(input(), 'Enter');
        await wait(20);
        expect(overlay()).not.toBeNull();
        await type('11/20/2026');
        press(input(), 'Enter');
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('closes on Escape without letting the key reach an enclosing overlay, and on Tab', async () => {
        mountDatePicker();
        input().focus();
        await nextTick();
        const escape = press(input(), 'Escape');
        await wait(20);
        expect(overlay()).toBeNull();
        expect(escape.defaultPrevented).toBe(true);
        const outer = vi.fn();
        window.addEventListener('keydown', outer);
        await click(input());
        press(input(), 'Escape');
        window.removeEventListener('keydown', outer);
        expect(outer).not.toHaveBeenCalled();
        await wait(20);
        await click(input());
        expect(overlay()).not.toBeNull();
        press(input(), 'Tab');
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('opens with ArrowDown when closed, and moves focus to the tabbable day when open', async () => {
        mountDatePicker({ modelValue: new Date(2026, 10, 20) });
        input().focus();
        await nextTick();
        press(input(), 'Escape');
        await wait(20);
        press(input(), 'ArrowDown');
        await nextTick();
        await nextTick();
        expect(overlay()).not.toBeNull();
        expect(document.activeElement).toBe(input());
        const arrow = press(input(), 'ArrowDown');
        await nextTick();
        expect(arrow.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(day('2026-11-20'));
    });

    it('stays open when the field itself is pressed (the field is not outside the picker)', async () => {
        mountDatePicker();
        input().focus();
        // Reka attaches its document pointerdown listener on a zero timeout after opening.
        await wait(30);
        input().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        expect(overlay()).not.toBeNull();
        // The control: the same press outside the picker does close it, so the listener was live.
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('returns focus to the field after a pick and after Escape in the calendar', async () => {
        mountDatePicker();
        input().focus();
        await nextTick();
        await nextTick();
        const cell = day('2026-11-20');
        cell.focus();
        cell.click();
        await nextTick();
        expect(document.activeElement).toBe(input());
        await wait(200);
        await click(input());
        day('2026-11-20').focus();
        day('2026-11-20').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        await wait(20);
        expect(overlay()).toBeNull();
        expect(document.activeElement).toBe(input());
    });

    it('shows an icon button that focuses the field and opens, or closes when open (showIcon)', async () => {
        mountDatePicker({ showIcon: true });
        const button = slot('date-picker-dropdown');
        expect(button.getAttribute('aria-label')).toBe('Choose Date');
        expect(button.getAttribute('aria-haspopup')).toBe('dialog');
        await click(button);
        expect(overlay()).not.toBeNull();
        expect(document.activeElement).toBe(input());
        expect(button.getAttribute('aria-expanded')).toBe('true');
        // Reka attaches its document pointerdown listener on a zero timeout after opening; a browser then sends
        // the press and, a moment later, the click. Were the press dismissing, the click would reopen.
        await wait(30);
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        await wait(20);
        expect(overlay()).not.toBeNull();
        await click(button);
        await wait(20);
        expect(overlay()).toBeNull();
    });

    // PrimeVue's DatePicker overlay neither blocks the page's scroll nor its pointer, nor hides it from assistive
    // technology; a modal Reka popover would do all three.
    it('leaves the page scrollable, clickable and exposed while open', async () => {
        const sibling = document.createElement('button');
        document.body.appendChild(sibling);
        mountDatePicker();
        input().focus();
        await wait(30);
        expect(overlay()).not.toBeNull();
        expect(document.body.style.pointerEvents).not.toBe('none');
        expect(document.body.style.overflow).not.toBe('hidden');
        expect(document.documentElement.style.overflow).not.toBe('hidden');
        expect(document.querySelectorAll('[data-aria-hidden]')).toHaveLength(0);
        expect(sibling.getAttribute('aria-hidden')).toBeNull();
    });

    it('has no icon button without showIcon', () => {
        mountDatePicker();
        expect(document.querySelector('[data-slot=date-picker-dropdown]')).toBeNull();
    });

    it('neither opens nor takes text when disabled', async () => {
        mountDatePicker({ disabled: true, showIcon: true });
        expect(input().disabled).toBe(true);
        expect((slot('date-picker-dropdown') as HTMLButtonElement).disabled).toBe(true);
        input().dispatchEvent(new FocusEvent('focus'));
        await nextTick();
        expect(overlay()).toBeNull();
    });

    it('emits today from the button bar and null from clear, closing each time', async () => {
        const wrapper = mountDatePicker({ modelValue: new Date(2020, 4, 6), showButtonBar: true });
        await openOverlay();
        slot('date-picker-today').click();
        await nextTick();
        expect(ymd(lastEmitted(wrapper))).toEqual([2026, 11, 14]);
        // Today is a pick, so the overlay hides 150 ms later (PrimeVue onDateSelect).
        await wait(200);
        expect(overlay()).toBeNull();
        await openOverlay();
        slot('date-picker-clear').click();
        await nextTick();
        expect(lastEmitted(wrapper)).toBeNull();
        await wait(20);
        expect(overlay()).toBeNull();
    });

    it('renders the calendar inline without a field', () => {
        mountDatePicker({ inline: true });
        expect(document.querySelector('[data-slot=date-picker-input]')).toBeNull();
        expect(document.querySelector('[data-slot=calendar]')).not.toBeNull();
    });
});
