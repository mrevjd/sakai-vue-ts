import DOMPurify from 'dompurify';

const QUILL_ALLOWED_TAGS = ['p', 'br', 'span', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'sub', 'sup', 'blockquote', 'pre', 'code', 'ol', 'ul', 'li', 'a', 'img'];

const QUILL_ALLOWED_ATTR = ['href', 'target', 'rel', 'src', 'alt', 'class', 'style'];

// class and style are allowed only as far as Quill's formats write them. Wholesale, an arbitrary utility class
// ("fixed inset-0") or a positioning style in pasted or stored HTML could lay an overlay across the page.
// Quill's class attributors are align, font, size, indent and direction; its style attributors in the
// semantic HTML are color and background (written as background-color).
const QUILL_FORMAT_CLASS = /^ql-(align|font|size|indent|direction)-[a-z0-9-]+$/;
const QUILL_STYLE_PROPERTIES = new Set(['color', 'background-color']);
// A colour keyword, a hex colour or an rgb()/rgba() of plain numbers: nothing that can carry url(), var() or
// expression().
const SAFE_COLOUR = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\(\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*){2,3}\))$/i;
// Quill's code-block languages ('plain', 'javascript', 'cpp', 'csharp' and so on).
const QUILL_LANGUAGE = /^[a-z0-9+#-]+$/i;

function keptClasses(value: string): string {
    return value
        .split(/\s+/)
        .filter((name) => QUILL_FORMAT_CLASS.test(name))
        .join(' ');
}

// Any declaration whose value cannot be read safely is dropped on its own; a value that holds a ';' inside
// parentheses splits into pieces none of which passes SAFE_COLOUR.
function keptStyle(value: string): string {
    return value
        .split(';')
        .map((declaration) => {
            const colon = declaration.indexOf(':');
            if (colon < 0) return '';
            const property = declaration.slice(0, colon).trim().toLowerCase();
            const colour = declaration.slice(colon + 1).trim();
            return QUILL_STYLE_PROPERTIES.has(property) && SAFE_COLOUR.test(colour) ? `${property}: ${colour};` : '';
        })
        .filter(Boolean)
        .join(' ');
}

// A private instance, so the hook does not reach any other DOMPurify user in the bundle.
const purifier = DOMPurify(window);
purifier.addHook('uponSanitizeAttribute', (node, data) => {
    // Quill's code block names its language here. It is the one data attribute kept, on <pre> only and with a plain
    // language name; forceKeepAttr is needed because ALLOW_DATA_ATTR stays false for every other data-*.
    if (data.attrName === 'data-language') {
        if (node.nodeName === 'PRE' && QUILL_LANGUAGE.test(data.attrValue)) data.forceKeepAttr = true;
        else data.keepAttr = false;
        return;
    }
    if (data.attrName !== 'class' && data.attrName !== 'style') return;
    const kept = data.attrName === 'class' ? keptClasses(data.attrValue) : keptStyle(data.attrValue);
    if (kept) data.attrValue = kept;
    else data.keepAttr = false;
});

// For developer-authored tooltip markup only (v-tooltip with escape false), never user content: it keeps classes and
// any style, so user HTML through it could still lay an overlay across the page. PrimeVue renders this markup raw;
// here it is DOMPurify's default profile on an instance without the editor's hook, which removes scripts, event
// handlers, iframes and javascript: URLs, and additionally forbids the elements that restyle the whole page
// (<style>) or collect and submit data (forms and their controls), none of which tooltip text needs.
const TOOLTIP_FORBIDDEN_TAGS = ['style', 'form', 'input', 'button', 'textarea', 'select', 'option', 'optgroup', 'datalist', 'output', 'fieldset', 'legend', 'label'];
const tooltipPurifier = DOMPurify(window);

export function sanitizeTooltipHtml(dirty: string): string {
    return tooltipPurifier.sanitize(dirty, { FORBID_TAGS: TOOLTIP_FORBIDDEN_TAGS });
}

// For editor output and any other user-supplied HTML: the strict Quill profile.
export function sanitizeHtml(dirty: string): string {
    return purifier.sanitize(dirty, {
        ALLOWED_TAGS: QUILL_ALLOWED_TAGS,
        ALLOWED_ATTR: QUILL_ALLOWED_ATTR,
        ALLOW_DATA_ATTR: false
    });
}
