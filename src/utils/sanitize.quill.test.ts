import Quill from 'quill';
import { afterEach, describe, expect, it } from 'vitest';
import { sanitizeHtml } from './sanitize';
// Installs jsdom stubs Quill needs, innerText among them: its code-block html() reads each line's innerText.
import '@/test/quill';

// What the allowlist has to keep is what Quill itself serialises, so these build each format in a real Quill and
// sanitise its semantic HTML, the value QuillEditor emits.
function editor(): Quill {
    const host = document.createElement('div');
    document.body.appendChild(host);
    return new Quill(host, { theme: 'snow' });
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('sanitizeHtml over Quill output', () => {
    it.each([
        ['a heading', (q: Quill) => q.formatLine(0, 1, 'header', 1, 'user'), '<h1>Text</h1>'],
        ['a subheading', (q: Quill) => q.formatLine(0, 1, 'header', 2, 'user'), '<h2>Text</h2>'],
        ['an alignment class', (q: Quill) => q.formatLine(0, 1, 'align', 'center', 'user'), '<p class="ql-align-center">Text</p>'],
        ['a font class', (q: Quill) => q.formatText(0, 4, 'font', 'serif', 'user'), '<p><span class="ql-font-serif">Text</span></p>'],
        ['a colour', (q: Quill) => q.formatText(0, 4, 'color', '#e60000', 'user'), '<p><span style="color: rgb(230, 0, 0);">Text</span></p>'],
        ['a background colour', (q: Quill) => q.formatText(0, 4, 'background', '#ffff00', 'user'), '<p><span style="background-color: rgb(255, 255, 0);">Text</span></p>'],
        ['a link', (q: Quill) => q.formatText(0, 4, 'link', 'https://example.com', 'user'), '<p><a href="https://example.com" rel="noopener noreferrer" target="_blank">Text</a></p>'],
        ['bold, italic and underline', (q: Quill) => q.formatText(0, 4, { bold: true, italic: true, underline: true }, 'user'), '<p><strong><em><u>Text</u></em></strong></p>'],
        ['an ordered list', (q: Quill) => q.formatLine(0, 1, 'list', 'ordered', 'user'), '<ol><li>Text</li></ol>'],
        ['a bullet list', (q: Quill) => q.formatLine(0, 1, 'list', 'bullet', 'user'), '<ul><li>Text</li></ul>'],
        ['a blockquote', (q: Quill) => q.formatLine(0, 1, 'blockquote', true, 'user'), '<blockquote>Text</blockquote>'],
        ['an indent class', (q: Quill) => q.formatLine(0, 1, 'indent', 1, 'user'), '<p class="ql-indent-1">Text</p>'],
        ['a size class', (q: Quill) => q.formatText(0, 4, 'size', 'large', 'user'), '<p><span class="ql-size-large">Text</span></p>'],
        ['a direction class', (q: Quill) => q.formatLine(0, 1, 'direction', 'rtl', 'user'), '<p class="ql-direction-rtl">Text</p>'],
        ['a strike', (q: Quill) => q.formatText(0, 4, 'strike', true, 'user'), '<p><s>Text</s></p>']
    ])('keeps %s', (_name, apply, expected) => {
        const quill = editor();
        quill.insertText(0, 'Text', 'user');
        apply(quill);
        const html = quill.getSemanticHTML();
        expect(html).toBe(expected);
        expect(sanitizeHtml(html)).toBe(expected);
    });

    // Quill writes a newline straight after <pre> so a leading empty line survives, and the HTML parser drops that
    // first newline by rule. Any parse, DOMPurify's included, returns the block without it, so the sanitised value is
    // compared with the DOM's own reading of Quill's HTML: everything else, data-language included, must survive.
    it('keeps a code block and its data-language', () => {
        const quill = editor();
        quill.insertText(0, 'Text', 'user');
        quill.formatLine(0, 1, 'code-block', 'plain', 'user');
        const html = quill.getSemanticHTML();
        expect(html).toBe('<pre data-language="plain">\nText\n</pre>');
        const parsed = document.createElement('template');
        parsed.innerHTML = html;
        expect(parsed.innerHTML).toBe('<pre data-language="plain">Text\n</pre>');
        expect(sanitizeHtml(html)).toBe(parsed.innerHTML);
    });

    it('keeps an image', () => {
        const quill = editor();
        quill.insertEmbed(0, 'image', 'https://example.com/a.png', 'user');
        const html = quill.getSemanticHTML();
        expect(html).toBe('<p><img src="https://example.com/a.png"></p>');
        expect(sanitizeHtml(html)).toBe(html);
    });

    it('keeps colour and background colour together with alignment and font', () => {
        const quill = editor();
        quill.insertText(0, 'Text', 'user');
        quill.formatLine(0, 1, 'align', 'right', 'user');
        quill.formatText(0, 4, { color: '#0066cc', background: '#facccc', font: 'monospace' }, 'user');
        const html = quill.getSemanticHTML();
        expect(sanitizeHtml(html)).toBe(html);
        expect(html).toContain('ql-align-right');
        expect(html).toContain('ql-font-monospace');
        expect(html).toContain('color: rgb(0, 102, 204)');
        expect(html).toContain('background-color: rgb(250, 204, 204)');
    });
});
