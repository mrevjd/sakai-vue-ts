import { nextTick } from 'vue';

// Space on a focused native button, as a browser delivers it: keydown, then keyup, then (jsdom does not do this
// part) the click a browser synthesises on keyup unless that keyup's default was prevented. A browser may still
// click when only the keydown was prevented, so a handler that acts on keydown must also cancel the keyup.
export async function pressSpaceOnFocusedButton(button: HTMLElement): Promise<void> {
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    await nextTick();
    const keyup = new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    button.dispatchEvent(keyup);
    if (!keyup.defaultPrevented && button instanceof HTMLButtonElement && document.activeElement === button) button.click();
    await nextTick();
}
