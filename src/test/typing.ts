// Keys as a browser delivers them to a focused text field: keydown, then (for a printable key) keypress. A field
// that cancels keypress and edits its own text, as PrimeVue's InputNumber does, sees no input event for them.
function keyCode(key: string): string {
    if (/^[0-9]$/.test(key)) return `Digit${key}`;
    if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
    return { '-': 'Minus', '.': 'Period', ',': 'Comma', '+': 'Equal', ' ': 'Space' }[key] ?? key;
}

export function press(target: HTMLElement, key: string, init: KeyboardEventInit = {}): { keydown: KeyboardEvent; keypress?: KeyboardEvent } {
    const code = init.code ?? keyCode(key);
    const keydown = new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(keydown);
    if (key.length !== 1 && key !== 'Enter') return { keydown };
    if (keydown.defaultPrevented) return { keydown };
    const keypress = new KeyboardEvent('keypress', { key, code, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(keypress);
    return { keydown, keypress };
}

export function typeText(target: HTMLElement, text: string): void {
    for (const char of text) press(target, char);
}

export function caret(input: HTMLInputElement, start: number, end = start): void {
    input.setSelectionRange(start, end);
}
