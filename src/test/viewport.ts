// window.innerWidth is what PrimeVue's responsiveOptions read on mount and on every window resize; jsdom fixes it at
// 1024. `setViewportWidth` changes it and fires the resize, `restoreViewportWidth` puts the jsdom default back.
const JSDOM_WIDTH = 1024;

export function setViewportWidth(width: number): void {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true });
    window.dispatchEvent(new Event('resize'));
}

export function restoreViewportWidth(): void {
    setViewportWidth(JSDOM_WIDTH);
}

// jsdom has no Touch constructor, so a swipe is a plain event carrying the one changedTouches entry PrimeVue reads.
export function touch(target: Element, type: 'touchstart' | 'touchmove' | 'touchend', pageX: number, pageY = 0): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'changedTouches', { value: [{ pageX, pageY }] });
    target.dispatchEvent(event);
    return event;
}
