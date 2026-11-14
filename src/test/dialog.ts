import { mount } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import Dialog from '@/components/Dialog.vue';
import { tracked, unmountTracked } from './tracked';

// The Dialog test files share this harness; each calls resetDialogDom in its afterEach.
export function resetDialogDom(): void {
    unmountTracked();
    document.body.innerHTML = '';
    document.head.querySelectorAll('style[data-dialog-breakpoints]').forEach((style) => style.remove());
    document.body.removeAttribute('style');
}

// Reka's FocusScope focuses on the tick after mount and gives focus back on a timeout after unmount.
export const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
export const flush = async () => {
    await settle();
    await settle();
};

type Slots = Record<string, (props: Record<string, unknown>) => unknown>;

export function setupDialog(props: Record<string, unknown> = {}, slots: Slots = {}) {
    const visible = ref(false);
    const opener = document.createElement('button');
    opener.textContent = 'Show';
    document.body.appendChild(opener);
    const Host = defineComponent({
        setup: () => () => h(Dialog, { header: 'Dialog', modal: true, ...props, visible: visible.value, 'onUpdate:visible': (value: boolean) => (visible.value = value) }, slots)
    });
    const wrapper = tracked(mount(Host, { attachTo: document.body }));
    async function open(): Promise<void> {
        opener.focus();
        visible.value = true;
        await flush();
    }
    const content = () => document.querySelector<HTMLElement>('[data-slot=dialog-content]');
    const overlay = () => document.querySelector<HTMLElement>('[data-slot=dialog-overlay]');
    const header = () => document.querySelector<HTMLElement>('[data-slot=dialog-header]');
    const closeButton = () => document.querySelector<HTMLElement>('[data-slot=dialog-header-actions] [aria-label=Close]');
    const maximizeButton = () => document.querySelector<HTMLElement>('[data-slot=dialog-header-actions] [data-slot=dialog-maximize]');
    const dialog = () => wrapper.findComponent(Dialog);
    return { wrapper, visible, open, opener, content, overlay, header, closeButton, maximizeButton, dialog };
}

// The page is locked by Reka's inline overflow under a modal dialog, or by the class a non-modal blocking one adds.
export const pageLocked = () => document.body.classList.contains('p-overflow-hidden') || document.body.style.overflow === 'hidden';

export const pointer = (type: string, init: PointerEventInit = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse', ...init });
export const mouse = (type: string, init: MouseEventInit = {}) => new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
export const footerSave = { footer: () => h('button', { type: 'button' }, 'Save') };
