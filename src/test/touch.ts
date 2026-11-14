// jsdom defines window.ontouchstart, so PrimeVue's isTouchDevice ('ontouchstart' in window) holds in every test.
// This runs a test body as a mouse-only device, restoring the property afterwards.
export async function withoutTouch<T>(run: () => Promise<T> | T): Promise<T> {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'ontouchstart');
    if (descriptor) delete (window as { ontouchstart?: unknown }).ontouchstart;
    try {
        return await run();
    } finally {
        if (descriptor) Object.defineProperty(window, 'ontouchstart', descriptor);
    }
}
