import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { lastModel, quillOf } from '@/test/quill';
import { tracked, unmountTracked } from '@/test/tracked';
import QuillEditor from './QuillEditor.vue';

// Quill builds its pickers and buttons itself and names each by its ql-* format class, which is the
// only handle its markup offers; every query is scoped to the editor's own data-slot.
function mountEditor(options: Parameters<typeof mount>[1] = {}) {
    return tracked(mount(QuillEditor, { attachTo: document.body, ...options }));
}

function root(wrapper: ReturnType<typeof mountEditor>): Element {
    return wrapper.find('[data-slot="quill-editor"]').element;
}

// Each ql-formats group as its controls' format names, with a button's value where it carries one.
function groups(wrapper: ReturnType<typeof mountEditor>): string[][] {
    return [...root(wrapper).querySelectorAll('.ql-formats')].map((group) =>
        [...group.querySelectorAll(':scope > button, :scope > select')].map((control) => {
            const format = [...control.classList].find((name) => name.startsWith('ql-') && name !== 'ql-active')!;
            const value = control.tagName === 'BUTTON' ? control.getAttribute('value') : null;
            return value ? `${format}:${value}` : format;
        })
    );
}

function pickerItems(wrapper: ReturnType<typeof mountEditor>, format: string): { value: string | null; label: string | null }[] {
    return [...root(wrapper).querySelectorAll(`.ql-picker.ql-${format} .ql-picker-item`)].map((item) => ({ value: item.getAttribute('data-value'), label: item.getAttribute('data-label') }));
}

function pickHeader(wrapper: ReturnType<typeof mountEditor>, value: string): void {
    (root(wrapper).querySelector(`.ql-picker.ql-header .ql-picker-item[data-value="${value}"]`) as HTMLElement).click();
}

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

describe('QuillEditor toolbar', () => {
    // B85: PrimeVue Editor's default toolbar, group by group (editor/index.mjs render).
    it("renders PrimeVue Editor's default toolbar: font select, no strike", () => {
        const wrapper = mountEditor();
        expect(groups(wrapper)).toEqual([['ql-header', 'ql-font'], ['ql-bold', 'ql-italic', 'ql-underline'], ['ql-color', 'ql-background'], ['ql-list:ordered', 'ql-list:bullet', 'ql-align'], ['ql-link', 'ql-image', 'ql-code-block'], ['ql-clean']]);
        expect(root(wrapper).querySelector('.ql-strike')).toBeNull();
    });

    it('offers Heading, Subheading and Normal in the header picker', () => {
        const wrapper = mountEditor();
        expect(pickerItems(wrapper, 'header')).toEqual([
            { value: '1', label: 'Heading' },
            { value: '2', label: 'Subheading' },
            { value: '0', label: 'Normal' }
        ]);
    });

    it('offers Sans Serif, Serif and Monospace in the font picker, and the default and three alignments in the align picker', () => {
        const wrapper = mountEditor();
        expect(pickerItems(wrapper, 'font').map((item) => item.value)).toEqual([null, 'serif', 'monospace']);
        expect(pickerItems(wrapper, 'align').map((item) => item.value)).toEqual([null, 'center', 'right', 'justify']);
    });

    it('applies the font picker to the selection', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Title', 'user');
        quill.setSelection(0, 5, 'user');
        (root(wrapper).querySelector('.ql-picker.ql-font .ql-picker-item[data-value="serif"]') as HTMLElement).click();
        expect(lastModel(wrapper)).toBe('<p><span class="ql-font-serif">Title</span></p>');
    });

    // PrimeVue's Normal option carries value "0", which Quill applies as header "0" and renders as an
    // <undefined> element (seen on main in Chromium). The port takes the defect out: Normal clears the heading.
    it('turns a heading back into a paragraph when Normal is picked', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Title', 'user');
        quill.setSelection(2, 0, 'user');
        pickHeader(wrapper, '1');
        expect(lastModel(wrapper)).toBe('<h1>Title</h1>');
        pickHeader(wrapper, '2');
        expect(lastModel(wrapper)).toBe('<h2>Title</h2>');
        pickHeader(wrapper, '0');
        expect(lastModel(wrapper)).toBe('<p>Title</p>');
        expect(quill.root.innerHTML).toBe('<p>Title</p>');
    });

    // PrimeVue's header picker shows "Heading" until the editor first reports a selection, though the text is
    // plain; the port's label says what the text is from the start.
    it('labels the header picker Normal before the editor is touched', () => {
        const wrapper = mountEditor();
        const label = root(wrapper).querySelector('.ql-picker.ql-header .ql-picker-label')!;
        expect(['1', '2']).not.toContain(label.getAttribute('data-value'));
        expect(label.getAttribute('data-label') ?? 'Normal').toBe('Normal');
    });

    it('wires the toolbar buttons to the editor', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Hello', 'user');
        quill.setSelection(0, 5, 'user');
        (root(wrapper).querySelector('button.ql-bold') as HTMLButtonElement).click();
        expect(lastModel(wrapper)).toBe('<p><strong>Hello</strong></p>');
    });

    it('replaces the default toolbar with the toolbar slot, as PrimeVue does', () => {
        const wrapper = mountEditor({ slots: { toolbar: '<span class="ql-formats"><button class="ql-italic" type="button"></button></span>' } });
        expect(wrapper.find('[data-slot="quill-editor-toolbar"]').exists()).toBe(true);
        expect(groups(wrapper)).toEqual([['ql-italic']]);
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Hello', 'user');
        quill.setSelection(0, 5, 'user');
        (root(wrapper).querySelector('button.ql-italic') as HTMLButtonElement).click();
        expect(lastModel(wrapper)).toBe('<p><em>Hello</em></p>');
    });

    it('still takes a Quill toolbar config through the toolbar prop, in place of the default toolbar', () => {
        const wrapper = mountEditor({ props: { toolbar: [['underline']] } });
        expect(wrapper.find('[data-slot="quill-editor-toolbar"]').exists()).toBe(false);
        expect(groups(wrapper)).toEqual([['ql-underline']]);
    });
});
