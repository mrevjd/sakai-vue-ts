import type { VueWrapper } from '@vue/test-utils';
import Quill from 'quill';

// jsdom has no layout, so its Range lacks the measuring methods Quill calls to scroll the selection into
// view after focus() and setSelection().
const emptyRect = { x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON: () => ({}) } as DOMRect;
if (typeof Range.prototype.getBoundingClientRect !== 'function') Range.prototype.getBoundingClientRect = () => emptyRect;
if (typeof Range.prototype.getClientRects !== 'function') Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

// jsdom has no innerText either, and Quill's code-block html() reads each line's innerText, so without this a
// <pre> would be emitted empty and a test could not see code text being lost. textContent equals innerText for
// a code line, which holds plain text only.
if (!('innerText' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
        configurable: true,
        get(this: HTMLElement) {
            return this.textContent ?? '';
        },
        set(this: HTMLElement, value: string) {
            this.textContent = value;
        }
    });
}

// The real Quill instance behind a mounted QuillEditor. Tests drive it through Quill's own API with the
// 'user' source, because jsdom cannot type into a contenteditable and Quill tells user edits from
// programmatic ones by that source alone.
export function quillOf(wrapper: VueWrapper): Quill {
    const content = wrapper.find('[data-slot="quill-editor-content"]').element;
    const quill = Quill.find(content);
    if (!(quill instanceof Quill)) throw new Error('no Quill instance on the editor content element');
    return quill;
}

// The last value the editor emitted through v-model.
export function lastModel(wrapper: VueWrapper): unknown {
    return wrapper.emitted('update:modelValue')?.at(-1)?.[0];
}
