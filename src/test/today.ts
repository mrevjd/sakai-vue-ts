import { vi } from 'vitest';

/**
 * Fakes today's date without stopping the clock. A frozen Date.now() breaks Vue's event handling: each listener
 * records Date.now() when attached and skips any event stamped no later than that (runtime-dom createInvoker), so
 * with the clock stopped only the first Vue listener an event reaches runs, and capture or bubbling handlers above
 * it are silently skipped. Date.now() here moves on a millisecond per call; `new Date()` stays at `date`.
 * Undo with vi.useRealTimers() and vi.restoreAllMocks().
 */
export function fakeToday(date: Date): void {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(date);
    let tick = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => date.getTime() + ++tick);
}
