import { vi } from 'vitest';

// Records every addEventListener and removeEventListener call, with its target and capture flag, so a teardown
// test can prove each listener a component bound is removed with the same flag. A removal that passes a different
// capture flag leaves the listener bound, which a check on type and function alone would not notice.
interface ListenerCall {
    target: unknown;
    type: string;
    listener: unknown;
    capture: boolean;
}

const captureOf = (options: unknown): boolean => (typeof options === 'boolean' ? options : !!(options as AddEventListenerOptions | undefined)?.capture);

// Only the recorded calls and contexts are read, so the four spies share one loose shape.
interface Spy {
    mock: { calls: unknown[][]; contexts: unknown[] };
    mockRestore(): void;
}

// jsdom's window carries its own addEventListener rather than inheriting EventTarget.prototype's, so it is spied on
// separately from every other target.
export function spyListeners() {
    const adds: Spy[] = [vi.spyOn(EventTarget.prototype, 'addEventListener') as Spy, vi.spyOn(window, 'addEventListener') as Spy];
    const removes: Spy[] = [vi.spyOn(EventTarget.prototype, 'removeEventListener') as Spy, vi.spyOn(window, 'removeEventListener') as Spy];
    const calls = (spies: Spy[]): ListenerCall[] => spies.flatMap((spy) => spy.mock.calls.map(([type, listener, options], index) => ({ target: spy.mock.contexts[index], type: String(type), listener, capture: captureOf(options) })));

    return {
        // The listeners of these types bound on these targets.
        added(types: string[], targets: EventTarget[]): ListenerCall[] {
            return calls(adds).filter((call) => types.includes(call.type) && targets.includes(call.target as EventTarget));
        },
        // Those of them with no removal of the same target, type, function and capture flag.
        leaked(types: string[], targets: EventTarget[]): ListenerCall[] {
            const removed = calls(removes);
            return this.added(types, targets).filter((call) => !removed.some((r) => r.target === call.target && r.type === call.type && r.listener === call.listener && r.capture === call.capture));
        },
        restore(): void {
            for (const spy of [...adds, ...removes]) spy.mockRestore();
        }
    };
}
