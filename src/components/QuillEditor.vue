<script setup lang="ts">
    import Quill, { type Delta, type EmitterSource } from 'quill';
    import 'quill/dist/quill.snow.css';
    import { onBeforeUnmount, onMounted, ref, watch, type HTMLAttributes } from 'vue';

    const props = withDefaults(
        defineProps<{
            modelValue?: string;
            readonly?: boolean;
            placeholder?: string;
            /** A Quill toolbar config array. When set, Quill builds that toolbar in place of the default one and the toolbar slot. */
            toolbar?: unknown[];
            editorStyle?: string;
            class?: HTMLAttributes['class'];
        }>(),
        { modelValue: '', readonly: false, placeholder: '', toolbar: undefined, editorStyle: 'height: 320px', class: undefined }
    );

    export interface QuillTextChangeEvent {
        htmlValue: string;
        textValue: string;
        delta: Delta;
        source: EmitterSource;
        instance: Quill;
    }

    const emit = defineEmits<{
        /** Raw editor HTML. Consumers must pass it through `sanitizeHtml()` from `@/utils/sanitize` before any `v-html`. */
        'update:modelValue': [html: string];
        'text-change': [event: QuillTextChangeEvent];
    }>();

    defineSlots<{
        /** Quill toolbar markup (ql-formats groups of ql-* controls), replacing PrimeVue Editor's default toolbar. */
        toolbar?: () => unknown;
    }>();

    const toolbarElement = ref<HTMLDivElement | null>(null);
    const host = ref<HTMLDivElement | null>(null);
    let quill: Quill | null = null;

    // Quill's semantic HTML, not root.innerHTML: Quill 2 keeps bullet lists as <ol><li data-list="bullet"> and
    // code blocks as divs in its own DOM, and only the semantic form says <ul> and <pre>. PrimeVue coerces an
    // empty editor to '' so a v-if on the model hides with it; it matches only '<p><br></p>', which Quill 2.0.3
    // never returns for an empty editor (it returns '<p></p>'), so both forms are matched here.
    function semanticValue(editor: Quill): string {
        const html = editor.getSemanticHTML();
        return html === '<p><br></p>' || html === '<p></p>' ? '' : html;
    }

    // PrimeVue renders through the 'api' source: the toolbar state follows it, and the text-change handler
    // below ignores it, so loading a value never echoes it back.
    function renderValue(value: string): void {
        if (!quill) return;
        if (value) quill.setContents(quill.clipboard.convert({ html: value }));
        else quill.setText('');
    }

    function onTextChange(delta: Delta, _oldContents: Delta, source: EmitterSource): void {
        if (!quill || source !== 'user') return;
        const htmlValue = semanticValue(quill);
        emit('update:modelValue', htmlValue);
        emit('text-change', { htmlValue, textValue: quill.getText().trim(), delta, source, instance: quill });
    }

    onMounted(() => {
        if (!host.value) return;
        quill = new Quill(host.value, {
            theme: 'snow',
            readOnly: props.readonly,
            placeholder: props.placeholder,
            modules: { toolbar: props.toolbar ?? toolbarElement.value }
        });
        renderValue(props.modelValue);
        quill.on('text-change', onTextChange);
    });

    // As PrimeVue's modelValue watcher: a focused editor is the source of the change, so the v-model echo of
    // what the user typed is not rendered back over the caret.
    watch(
        () => props.modelValue,
        (value, oldValue) => {
            if (value !== oldValue && quill && !quill.hasFocus()) renderValue(value);
        }
    );

    watch(
        () => props.readonly,
        (readonly) => quill?.enable(!readonly)
    );

    onBeforeUnmount(() => {
        quill?.off('text-change', onTextChange);
        quill = null;
    });
</script>

<template>
    <div :class="props.class" data-slot="quill-editor">
        <!-- PrimeVue Editor's default toolbar. Its Normal option has value "0", which Quill applies as header "0"
             and renders as an <undefined> element; the selected attribute makes Quill clear the heading instead, and
             makes the picker label read Normal before the editor first reports a selection. -->
        <div v-if="!props.toolbar" ref="toolbarElement" role="toolbar" data-slot="quill-editor-toolbar">
            <slot name="toolbar">
                <span class="ql-formats">
                    <select class="ql-header">
                        <option value="1">Heading</option>
                        <option value="2">Subheading</option>
                        <option value="0" selected>Normal</option>
                    </select>
                    <select class="ql-font">
                        <option />
                        <option value="serif" />
                        <option value="monospace" />
                    </select>
                </span>
                <span class="ql-formats">
                    <button class="ql-bold" type="button" />
                    <button class="ql-italic" type="button" />
                    <button class="ql-underline" type="button" />
                </span>
                <span class="ql-formats">
                    <select class="ql-color" />
                    <select class="ql-background" />
                </span>
                <span class="ql-formats">
                    <button class="ql-list" value="ordered" type="button" />
                    <button class="ql-list" value="bullet" type="button" />
                    <select class="ql-align">
                        <option />
                        <option value="center" />
                        <option value="right" />
                        <option value="justify" />
                    </select>
                </span>
                <span class="ql-formats">
                    <button class="ql-link" type="button" />
                    <button class="ql-image" type="button" />
                    <button class="ql-code-block" type="button" />
                </span>
                <span class="ql-formats">
                    <button class="ql-clean" type="button" />
                </span>
            </slot>
        </div>
        <div ref="host" :style="props.editorStyle" data-slot="quill-editor-content" />
    </div>
</template>
