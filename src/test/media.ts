// A controllable window.matchMedia for components that, like PrimeVue's menus, read `(max-width: breakpoint)` on
// mount and listen for its change event. `set(matches)` flips the result and fires the listeners.
export function mockMatchMedia(initial: boolean) {
    const original = window.matchMedia;
    const listeners = new Set<() => void>();
    let matches = initial;
    const queries: string[] = [];
    window.matchMedia = ((media: string) => {
        queries.push(media);
        return {
            get matches() {
                return matches;
            },
            media,
            onchange: null,
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
            addListener: () => undefined,
            removeListener: () => undefined,
            dispatchEvent: () => false
        };
    }) as unknown as typeof window.matchMedia;
    return {
        queries,
        listenerCount: () => listeners.size,
        set(next: boolean): void {
            matches = next;
            for (const listener of [...listeners]) listener();
        },
        restore(): void {
            window.matchMedia = original;
        }
    };
}
