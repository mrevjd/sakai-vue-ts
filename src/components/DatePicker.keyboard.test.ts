import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { all, click, day, mountDatePicker, openOverlay, overlay, press, slot, text, wait } from '@/test/datePicker';
import { fakeToday } from '@/test/today';
import { unmountTracked } from '@/test/tracked';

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

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    await nextTick();
}

// Focuses a day cell, presses a key on it, and reports where focus went and which month is shown.
async function keyOn(value: string, key: string, init: KeyboardEventInit = {}): Promise<{ focused: string | null; month: string; event: KeyboardEvent }> {
    const cell = day(value);
    cell.focus();
    const event = press(cell, key, init);
    await settle();
    return { focused: document.activeElement?.getAttribute('data-value') ?? null, month: `${text(slot('date-picker-select-month'))} ${text(slot('date-picker-select-year'))}`, event };
}

async function openOn(modelValue: Date, props: Record<string, unknown> = {}): Promise<void> {
    mountDatePicker({ modelValue, ...props });
    await openOverlay();
}

describe('DatePicker day grid keyboard (PrimeVue onDateCellKeydown)', () => {
    it('runs in the stubbed zone, west of UTC', () => {
        expect(new Date(2026, 10, 14).getTimezoneOffset()).toBe(480);
    });

    it('moves a day left and right within a week row', async () => {
        await openOn(new Date(2026, 10, 18));
        expect((await keyOn('2026-11-18', 'ArrowRight')).focused).toBe('2026-11-19');
        expect((await keyOn('2026-11-19', 'ArrowLeft')).focused).toBe('2026-11-18');
    });

    it('leaves the row at its ends for the next or previous month: its first or last selectable day', async () => {
        await openOn(new Date(2026, 10, 14));
        // Saturday has no cell to its right, so PrimeVue pages to December rather than wrapping to the next row.
        expect(await keyOn('2026-11-07', 'ArrowRight')).toMatchObject({ focused: '2026-12-01', month: 'December 2026' });
        await click(slot('date-picker-prev'));
        expect(await keyOn('2026-11-08', 'ArrowLeft')).toMatchObject({ focused: '2026-10-31', month: 'October 2026' });
    });

    it('moves a week up and down, skipping other-month days, and pages when no selectable day is left in the column', async () => {
        await openOn(new Date(2026, 10, 14));
        expect((await keyOn('2026-11-23', 'ArrowDown')).focused).toBe('2026-11-30');
        expect((await keyOn('2026-11-30', 'ArrowUp')).focused).toBe('2026-11-23');
        // Below Thursday the 26th is December 3rd, an other-month day, so focus pages to December's first day.
        expect(await keyOn('2026-11-26', 'ArrowDown')).toMatchObject({ focused: '2026-12-01', month: 'December 2026' });
        // Above Sunday the 6th of December is November 29th, also outside, so focus pages back to November 30th.
        expect(await keyOn('2026-12-06', 'ArrowUp')).toMatchObject({ focused: '2026-11-30', month: 'November 2026' });
        expect(await keyOn('2026-11-03', 'ArrowUp')).toMatchObject({ focused: '2026-10-31', month: 'October 2026' });
    });

    it('goes to the first and last day of the week row with Home and End, paging when that day is outside the month', async () => {
        await openOn(new Date(2026, 10, 18));
        expect((await keyOn('2026-11-18', 'Home')).focused).toBe('2026-11-15');
        expect((await keyOn('2026-11-15', 'End')).focused).toBe('2026-11-21');
        // The last row ends on December 5th, outside November.
        expect(await keyOn('2026-11-30', 'End')).toMatchObject({ focused: '2026-12-01', month: 'December 2026' });
        // December's first row starts on November 29th.
        expect(await keyOn('2026-12-03', 'Home')).toMatchObject({ focused: '2026-11-30', month: 'November 2026' });
    });

    it('pages a month with PageUp and PageDown, a year with Shift, landing on the last day going back and the first going on', async () => {
        await openOn(new Date(2026, 10, 18));
        expect(await keyOn('2026-11-18', 'PageUp')).toMatchObject({ focused: '2026-10-31', month: 'October 2026' });
        expect(await keyOn('2026-10-31', 'PageDown')).toMatchObject({ focused: '2026-11-01', month: 'November 2026' });
        expect(await keyOn('2026-11-01', 'PageUp', { shiftKey: true })).toMatchObject({ focused: '2025-11-30', month: 'November 2025' });
        expect(await keyOn('2025-11-30', 'PageDown', { shiftKey: true })).toMatchObject({ focused: '2026-11-01', month: 'November 2026' });
    });

    it('pages a year when Shift is held as an arrow leaves the row (navForward reads the Shift key)', async () => {
        await openOn(new Date(2026, 10, 14));
        expect(await keyOn('2026-11-07', 'ArrowRight', { shiftKey: true })).toMatchObject({ focused: '2027-11-01', month: 'November 2027' });
    });

    it('moves the one tabbable day with focus and keeps the keys from scrolling the page', async () => {
        await openOn(new Date(2026, 10, 14));
        // The 14th is a Saturday, so ArrowLeft stays in the row.
        const { event } = await keyOn('2026-11-14', 'ArrowLeft');
        expect(event.defaultPrevented).toBe(true);
        expect(day('2026-11-13').tabIndex).toBe(0);
        expect(day('2026-11-14').tabIndex).toBe(-1);
    });

    // PrimeVue 4.5.5, run in jsdom, hides the overlay here and sets its focused flag but focuses nothing, so focus
    // falls to the page body; the field gets it back instead, as after Escape.
    it('closes with Alt+ArrowUp and hands focus back to the field', async () => {
        await openOn(new Date(2026, 10, 14));
        const cell = day('2026-11-14');
        cell.focus();
        press(cell, 'ArrowUp', { altKey: true });
        await wait(20);
        expect(overlay()).toBeNull();
        expect(document.activeElement).toBe(slot('date-picker-input'));
    });

    it('selects the focused day with Enter, as before', async () => {
        const wrapper = mountDatePicker({ modelValue: new Date(2026, 10, 14) });
        await openOverlay();
        const { focused } = await keyOn('2026-11-14', 'ArrowLeft');
        expect(focused).toBe('2026-11-13');
        press(day('2026-11-13'), 'Enter');
        await nextTick();
        const picked = wrapper.emitted('update:modelValue')!.at(-1)![0] as Date;
        expect(picked.getDate()).toBe(13);
    });
});

describe('DatePicker overlay focus trap (PrimeVue trapFocus)', () => {
    function focusedLabel(): string | undefined {
        const active = document.activeElement as HTMLElement | null;
        return active?.getAttribute('data-value') ?? active?.getAttribute('aria-label') ?? text(active);
    }

    async function tab(element: HTMLElement, shiftKey = false): Promise<KeyboardEvent> {
        element.focus();
        const event = press(element, 'Tab', { shiftKey });
        await settle();
        return event;
    }

    it('cycles Tab through the header, the tabbable day and the button bar, wrapping at both ends', async () => {
        await openOn(new Date(2026, 10, 14), { showButtonBar: true });
        const event = await tab(slot('date-picker-next'));
        expect(event.defaultPrevented).toBe(true);
        expect(focusedLabel()).toBe('2026-11-14');
        await tab(day('2026-11-14'));
        expect(focusedLabel()).toBe('Today');
        await tab(slot('date-picker-clear'));
        expect(focusedLabel()).toBe('Previous Month');
        await tab(slot('date-picker-prev'), true);
        expect(focusedLabel()).toBe('Clear');
        await tab(day('2026-11-14'), true);
        expect(focusedLabel()).toBe('Next Month');
        await tab(slot('date-picker-select-month'));
        expect(focusedLabel()).toBe('Choose Year');
    });

    it('traps Tab in the month view too', async () => {
        await openOn(new Date(2026, 10, 14), { showButtonBar: true });
        await click(slot('date-picker-select-month'));
        await settle();
        const november = all('date-picker-month')[10]!;
        await tab(november);
        expect(focusedLabel()).toBe('Today');
        await tab(november, true);
        expect(focusedLabel()).toBe('Next Year');
    });

    // PrimeVue 4.5.5, run in jsdom, traps Tab in an inline calendar too: Tab on a day is swallowed (every key's
    // default is prevented there) and Tab elsewhere cycles inside, so once focus is in, Tab never leaves. That
    // keyboard trap is not copied.
    it('does not trap Tab in an inline calendar', async () => {
        mountDatePicker({ inline: true, modelValue: new Date(2026, 10, 14) });
        const next = slot('date-picker-next');
        next.focus();
        expect(press(next, 'Tab').defaultPrevented).toBe(false);
        const cell = day('2026-11-14');
        cell.focus();
        expect(press(cell, 'Tab').defaultPrevented).toBe(false);
    });

    it('moves from the open field to the tabbable day with ArrowDown (trapFocus from outside the panel)', async () => {
        await openOn(new Date(2026, 10, 20));
        press(slot('date-picker-input'), 'ArrowDown');
        await settle();
        expect(focusedLabel()).toBe('2026-11-20');
    });
});

// Every stop, pressing Tab (or Shift+Tab) on wherever focus is now, never refocusing between presses, so a second
// handler moving focus again after the trap shows up as a skipped or repeated stop.
describe('DatePicker overlay Tab order, every stop (PrimeVue trapFocus)', () => {
    function stop(): string | undefined {
        const active = document.activeElement as HTMLElement | null;
        return active?.getAttribute('data-value') ?? active?.getAttribute('aria-label') ?? text(active);
    }

    async function walk(start: HTMLElement, steps: number, shiftKey = false): Promise<string[]> {
        start.focus();
        const seen = [stop()!];
        for (let i = 0; i < steps; i++) {
            press(document.activeElement!, 'Tab', { shiftKey });
            await settle();
            seen.push(stop()!);
        }
        return seen;
    }

    const dateStops = ['Previous Month', 'Choose Month', 'Choose Year', 'Next Month', '2026-11-14'];
    const monthStops = ['Previous Year', 'Choose Year', 'Next Year', 'Nov'];
    const bar = ['Today', 'Clear'];

    for (const showButtonBar of [false, true]) {
        const label = showButtonBar ? 'with the button bar' : 'without the button bar';

        it(`cycles the day grid's stops forward and back, ${label}`, async () => {
            await openOn(new Date(2026, 10, 14), { showButtonBar });
            const stops = showButtonBar ? [...dateStops, ...bar] : dateStops;
            expect(await walk(slot('date-picker-prev'), stops.length)).toEqual([...stops, stops[0]]);
            expect(await walk(slot('date-picker-prev'), stops.length, true)).toEqual([stops[0], ...[...stops].reverse()]);
        });

        it(`cycles the month view's stops forward and back, ${label}`, async () => {
            await openOn(new Date(2026, 10, 14), { showButtonBar });
            await click(slot('date-picker-select-month'));
            await settle();
            const stops = showButtonBar ? [...monthStops, ...bar] : monthStops;
            expect(await walk(slot('date-picker-prev'), stops.length)).toEqual([...stops, stops[0]]);
            expect(await walk(slot('date-picker-prev'), stops.length, true)).toEqual([stops[0], ...[...stops].reverse()]);
        });
    }
});
