import { describe, expect, it } from 'vitest';
import { sanitizeHtml, sanitizeTooltipHtml } from './sanitize';

describe('sanitizeTooltipHtml', () => {
    it('keeps classes and ordinary styles', () => {
        expect(sanitizeTooltipHtml('<span class="text-red-500" style="font-weight:600">x</span>')).toBe('<span class="text-red-500" style="font-weight:600">x</span>');
    });

    it('strips scripts, event handlers, iframes and javascript: URLs', () => {
        const out = sanitizeTooltipHtml('<img src="x" onerror="alert(1)"><script>alert(2)</script><iframe src="https://evil.example"></iframe><a href="javascript:alert(3)">x</a>');
        expect(out).not.toContain('<script');
        expect(out).not.toContain('<iframe');
        expect(out).not.toContain('onerror');
        expect(out).not.toContain('javascript:');
        expect(out).not.toContain('alert(');
        expect(out).toContain('<img src="x">');
        expect(out).toContain('<a>x</a>');
    });

    // DOMPurify's defaults allow these, but a <style> restyles the whole page and a form control can collect or
    // submit data, neither of which tooltip text needs.
    it.each([
        ['a style element', '<style>body{display:none}</style>', 'style'],
        ['a form', '<form action="https://evil.example/collect"><b>f</b></form>', 'form'],
        ['an input', '<input name="pw" type="password">', 'input'],
        ['a button', '<button type="submit">Go</button>', 'button'],
        ['a textarea', '<textarea name="t">x</textarea>', 'textarea'],
        ['a select with options', '<select name="s"><optgroup label="g"><option>o</option></optgroup></select>', 'select, option, optgroup'],
        ['a fieldset with a legend and label', '<fieldset><legend>l</legend><label>n</label></fieldset>', 'fieldset, legend, label'],
        ['a datalist and an output', '<datalist id="d"><option value="v"></option></datalist><output>o</output>', 'datalist, output, option'],
        ['an SVG style element', '<svg><style>body{display:none}</style></svg>', 'style']
    ])('strips %s', (_name, markup, selector) => {
        const host = document.createElement('div');
        host.innerHTML = sanitizeTooltipHtml(`<span class="text-red-500" style="font-weight:600">x</span>${markup}`);
        expect(host.querySelector(selector)).toBeNull();
        expect(host.innerHTML).not.toContain('display:none');
        expect(host.innerHTML).toContain('<span class="text-red-500" style="font-weight:600">x</span>');
    });

    it('does not share the editor profile hook', () => {
        expect(sanitizeHtml('<span class="text-red-500">x</span>')).toBe('<span>x</span>');
        expect(sanitizeTooltipHtml('<span class="text-red-500">x</span>')).toBe('<span class="text-red-500">x</span>');
    });
});

describe('sanitizeHtml', () => {
    it('preserves allowed formatting tags and attributes', () => {
        const input = '<p>Hello <strong>world</strong> <em>now</em></p>';
        expect(sanitizeHtml(input)).toBe(input);
    });

    it('keeps allowed links with their href/target/rel', () => {
        const input = '<a href="https://example.com" target="_blank" rel="noopener">link</a>';
        const out = sanitizeHtml(input);
        expect(out).toContain('href="https://example.com"');
        expect(out).toContain('target="_blank"');
        expect(out).toContain('rel="noopener"');
    });

    it('strips <script> tags entirely', () => {
        const out = sanitizeHtml('<p>ok</p><script>alert(1)</script>');
        expect(out).toContain('<p>ok</p>');
        expect(out).not.toContain('<script');
        expect(out).not.toContain('alert(1)');
    });

    it('removes inline event-handler attributes (XSS vector)', () => {
        const out = sanitizeHtml('<img src="x" onerror="alert(1)" />');
        expect(out).not.toContain('onerror');
        expect(out).not.toContain('alert(1)');
    });

    it('drops javascript: URIs from hrefs', () => {
        const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
        expect(out).not.toContain('javascript:');
        expect(out).not.toContain('alert(1)');
    });

    it('strips disallowed tags such as <iframe>', () => {
        const out = sanitizeHtml('<iframe src="https://evil.example"></iframe><p>safe</p>');
        expect(out).not.toContain('<iframe');
        expect(out).toContain('<p>safe</p>');
    });

    it('removes data-* attributes (ALLOW_DATA_ATTR is false)', () => {
        const out = sanitizeHtml('<span data-payload="evil">x</span>');
        expect(out).not.toContain('data-payload');
        expect(out).toContain('x');
    });

    // class and style are narrowed to what Quill's formats write: an arbitrary utility class or a positioning
    // style in pasted or stored HTML could otherwise lay an overlay across the page.
    it('keeps only the Quill format classes in a class attribute', () => {
        expect(sanitizeHtml('<p class="ql-align-center">x</p>')).toBe('<p class="ql-align-center">x</p>');
        expect(sanitizeHtml('<span class="ql-font-serif">x</span>')).toBe('<span class="ql-font-serif">x</span>');
        expect(sanitizeHtml('<p class="ql-indent-2 ql-direction-rtl">x</p>')).toBe('<p class="ql-indent-2 ql-direction-rtl">x</p>');
        expect(sanitizeHtml('<span class="ql-size-large">x</span>')).toBe('<span class="ql-size-large">x</span>');
        expect(sanitizeHtml('<p class="fixed inset-0 ql-align-right">x</p>')).toBe('<p class="ql-align-right">x</p>');
        expect(sanitizeHtml('<div class="fixed inset-0 z-50">x</div>')).toBe('<div>x</div>');
    });

    // Quill's code block names its language in data-language on <pre>; that one data attribute is kept there and
    // nowhere else.
    it('keeps data-language on pre only, with a plain language name', () => {
        expect(sanitizeHtml('<pre data-language="plain">x\n</pre>')).toBe('<pre data-language="plain">x\n</pre>');
        expect(sanitizeHtml('<pre data-language="javascript">x</pre>')).toBe('<pre data-language="javascript">x</pre>');
        expect(sanitizeHtml('<p data-language="plain">x</p>')).toBe('<p>x</p>');
        expect(sanitizeHtml('<pre data-language="a b" data-x="y">x</pre>')).toBe('<pre>x</pre>');
        expect(sanitizeHtml('<pre data-language="&quot;><img src=x onerror=alert(1)>">x</pre>')).toBe('<pre>x</pre>');
    });

    it('drops Quill classes that are not format classes', () => {
        expect(sanitizeHtml('<div class="ql-editor ql-tooltip ql-clipboard">x</div>')).toBe('<div>x</div>');
    });

    it('keeps only colour and background colour in a style attribute', () => {
        expect(sanitizeHtml('<span style="color: rgb(230, 0, 0);">x</span>')).toBe('<span style="color: rgb(230, 0, 0);">x</span>');
        expect(sanitizeHtml('<span style="background-color: #ffff00;">x</span>')).toBe('<span style="background-color: #ffff00;">x</span>');
        expect(sanitizeHtml('<span style="color: red; background-color: rgba(0, 0, 0, 0.5);">x</span>')).toBe('<span style="color: red; background-color: rgba(0, 0, 0, 0.5);">x</span>');
        expect(sanitizeHtml('<span style="position: fixed; inset: 0; color: red;">x</span>')).toBe('<span style="color: red;">x</span>');
    });

    it('strips positioning styles and url() backgrounds entirely', () => {
        expect(sanitizeHtml('<div style="position:fixed;top:0;left:0;width:100%;height:100%">x</div>')).toBe('<div>x</div>');
        expect(sanitizeHtml('<span style="background:url(https://evil.example/t.gif)">x</span>')).toBe('<span>x</span>');
        expect(sanitizeHtml('<span style="background-color: url(https://evil.example/t.gif)">x</span>')).toBe('<span>x</span>');
        expect(sanitizeHtml('<span style="color: expression(alert(1))">x</span>')).toBe('<span>x</span>');
        expect(sanitizeHtml('<span style="color: red; background-image: url(x)">x</span>')).toBe('<span style="color: red;">x</span>');
    });
});
