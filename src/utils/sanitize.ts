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
purifier.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName !== 'class' && data.attrName !== 'style') return;
    const kept = data.attrName === 'class' ? keptClasses(data.attrValue) : keptStyle(data.attrValue);
    if (kept) data.attrValue = kept;
    else data.keepAttr = false;
});

// Tooltip markup (v-tooltip with escape false) is written by the developer and PrimeVue renders it raw, so it
// keeps its classes and ordinary styles: DOMPurify's default profile on an instance without the editor's hook,
// which still removes scripts, event handlers, iframes and javascript: URLs.
const tooltipPurifier = DOMPurify(window);

export function sanitizeTooltipHtml(dirty: string): string {
    return tooltipPurifier.sanitize(dirty);
}

// For editor output and any other user-supplied HTML: the strict Quill profile.
export function sanitizeHtml(dirty: string): string {
    return purifier.sanitize(dirty, {
        ALLOWED_TAGS: QUILL_ALLOWED_TAGS,
        ALLOWED_ATTR: QUILL_ALLOWED_ATTR,
        ALLOW_DATA_ATTR: false
    });
}
