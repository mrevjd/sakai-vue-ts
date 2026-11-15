import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { lastModel, quillOf } from '@/test/quill';
import { tracked, unmountTracked } from '@/test/tracked';
import { sanitizeHtml } from '@/utils/sanitize';
import QuillEditor from './QuillEditor.vue';

// A real Quill runs under jsdom here, so the emitted HTML is what Quill itself serialises.
function mountEditor(props: Record<string, unknown> = {}) {
    return tracked(mount(QuillEditor, { props, attachTo: document.body }));
}

afterEach(() => {
    unmountTracked();
    document.body.innerHTML = '';
});

describe('QuillEditor', () => {
    it('creates a snow-themed Quill with the placeholder, readonly flag and editor style on its content element', () => {
        const wrapper = mountEditor({ placeholder: 'Write', editorStyle: 'height: 120px' });
        const quill = quillOf(wrapper);
        const content = wrapper.find('[data-slot="quill-editor-content"]').element as HTMLElement;
        expect(content.classList.contains('ql-snow')).toBe(true);
        expect(quill.root.getAttribute('data-placeholder')).toBe('Write');
        expect(quill.isEnabled()).toBe(true);
        expect(content.style.height).toBe('120px');
    });

    it('renders the initial value without emitting it back', () => {
        const wrapper = mountEditor({ modelValue: '<p>Hi <strong>there</strong></p>' });
        expect(quillOf(wrapper).root.innerHTML).toBe('<p>Hi <strong>there</strong></p>');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.emitted('text-change')).toBeUndefined();
    });

    it("emits Quill's semantic HTML for a user edit", () => {
        const wrapper = mountEditor();
        quillOf(wrapper).insertText(0, 'Hello', 'user');
        expect(lastModel(wrapper)).toBe('<p>Hello</p>');
    });

    // B86: PrimeVue coerces an empty editor to '' so a v-if on the model hides with it.
    it("emits '' once the user deletes every character", () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Hello', 'user');
        quill.deleteText(0, quill.getLength(), 'user');
        expect(lastModel(wrapper)).toBe('');
        expect(wrapper.emitted('text-change')!.at(-1)![0]).toMatchObject({ htmlValue: '', textValue: '' });
    });

    // B86: Quill 2 keeps every list as <ol><li data-list> in its DOM; only its semantic HTML says <ul>.
    it('emits a bullet list as <ul>, which survives sanitizing as a bullet list', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'item', 'user');
        quill.formatLine(0, 1, 'list', 'bullet', 'user');
        expect(lastModel(wrapper)).toBe('<ul><li>item</li></ul>');
        expect(sanitizeHtml(lastModel(wrapper) as string)).toBe('<ul><li>item</li></ul>');
        quill.formatLine(0, 1, 'list', 'ordered', 'user');
        expect(lastModel(wrapper)).toBe('<ol><li>item</li></ol>');
    });

    it('emits a code block as <pre> rather than Quill-internal containers', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'let a', 'user');
        quill.formatLine(0, 1, 'code-block', 'plain', 'user');
        expect(lastModel(wrapper)).toBe('<pre data-language="plain">\nlet a\n</pre>');
        expect(lastModel(wrapper)).not.toContain('ql-code-block-container');
    });

    it("emits PrimeVue's text-change payload: the same HTML, trimmed text, delta, source and instance", () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        quill.insertText(0, 'Hello', 'user');
        const payload = wrapper.emitted('text-change')!.at(-1)![0] as Record<string, unknown>;
        expect(payload).toMatchObject({ htmlValue: '<p>Hello</p>', textValue: 'Hello', source: 'user' });
        expect((payload.delta as { ops: unknown[] }).ops).toEqual([{ insert: 'Hello' }]);
        expect(payload.instance).toBe(quill);
    });

    it('trims leading and trailing whitespace from textValue but keeps it in the HTML', () => {
        const wrapper = mountEditor();
        quillOf(wrapper).insertText(0, '  Hello world  ', 'user');
        const payload = wrapper.emitted('text-change')!.at(-1)![0] as Record<string, unknown>;
        expect(payload.textValue).toBe('Hello world');
        expect(payload.htmlValue).toBe('<p>&nbsp;&nbsp;Hello&nbsp;world&nbsp;&nbsp;</p>');
    });

    it('emits nothing for a programmatic change, as PrimeVue only reports user edits', () => {
        const wrapper = mountEditor();
        quillOf(wrapper).insertText(0, 'Hello', 'api');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        expect(wrapper.emitted('text-change')).toBeUndefined();
    });

    it('renders an external model change while the editor is not focused, and clears on an empty one', async () => {
        const wrapper = mountEditor({ modelValue: '' });
        const quill = quillOf(wrapper);
        await wrapper.setProps({ modelValue: '<p>External</p>' });
        expect(quill.getSemanticHTML()).toBe('<p>External</p>');
        await wrapper.setProps({ modelValue: '' });
        expect(quill.getText()).toBe('\n');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    // PrimeVue's modelValue watcher skips a focused editor, so the v-model echo of what the user is typing
    // never resets the caret mid-edit.
    it('leaves a focused editor alone when the model changes under it', async () => {
        const wrapper = mountEditor({ modelValue: '<p>Mine</p>' });
        const quill = quillOf(wrapper);
        quill.focus();
        expect(quill.hasFocus()).toBe(true);
        await wrapper.setProps({ modelValue: '<p>External</p>' });
        expect(quill.getSemanticHTML()).toBe('<p>Mine</p>');
    });

    it('keeps the caret where the user is typing through a v-model round trip', async () => {
        const wrapper: ReturnType<typeof mountEditor> = mountEditor({ modelValue: '', 'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }) });
        const quill = quillOf(wrapper);
        quill.focus();
        quill.insertText(0, 'Hello', 'user');
        quill.setSelection(3, 0, 'user');
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.props('modelValue')).toBe('<p>Hello</p>');
        expect(quill.getSelection()).toEqual({ index: 3, length: 0 });
    });

    it('follows readonly toggles', async () => {
        const wrapper = mountEditor({ readonly: true });
        const quill = quillOf(wrapper);
        expect(quill.isEnabled()).toBe(false);
        await wrapper.setProps({ readonly: false });
        expect(quill.isEnabled()).toBe(true);
    });

    // Vue drops a component's emits after unmount on its own, so the emitter's listener list is what shows the
    // handler was taken off the Quill instance, which outlives the component.
    it('takes its text-change listener off Quill when unmounted', () => {
        const wrapper = mountEditor();
        const quill = quillOf(wrapper);
        const before = quill.emitter.listeners('text-change');
        wrapper.unmount();
        const after = quill.emitter.listeners('text-change');
        expect(after).toHaveLength(before.length - 1);
        expect(before.filter((listener) => !after.includes(listener))).toHaveLength(1);
        quill.insertText(0, 'late', 'user');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });
});
