// A port of the parts of PrimeVue's InputNumber that its Paginator's JumpToPageInput uses: decimal mode with the
// default grouping and locale, and no prefix, suffix, currency, min or max (none of which have a character to strip
// in that mode). Text is edited the way InputNumber edits it, then reformatted on every change.

export type ParsedNumber = number | '-' | null;

export type EditOperation = 'insert' | 'range-insert' | 'delete-single' | 'delete-back-single' | 'delete-range' | 'spin';

export interface NumberInputFormat {
    groupChar: string;
    format(value: ParsedNumber | string): string;
    parse(text: string): ParsedNumber;
    isNumeralChar(char: string): boolean;
    isGroupChar(char: string): boolean;
    isMinusSign(char: string): boolean;
    isDecimalSign(char: string): boolean;
}

// InputNumber's constructParser: the numerals, group, minus and decimal characters come from Intl for the locale.
export function createNumberInputFormat(locale?: string): NumberInputFormat {
    const formatter = new Intl.NumberFormat(locale, { style: 'decimal', useGrouping: true });
    const numerals = [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210)].reverse();
    const index = new Map(numerals.map((digit, position) => [digit, position]));
    const numeral = new RegExp(`[${numerals.join('')}]`, 'g');
    const groupChar = new Intl.NumberFormat(locale, { useGrouping: true }).format(1000000).trim().replace(numeral, '').charAt(0);
    const group = new RegExp(`[${groupChar}]`, 'g');
    const minusSign = new RegExp(`[${new Intl.NumberFormat(locale, { useGrouping: false }).format(-1).trim().replace(numeral, '')}]`, 'g');
    const plain = new Intl.NumberFormat(locale, { style: 'decimal', useGrouping: false });
    // A locale whose default format drops the fraction has no decimal sign; InputNumber's `[]` matches nothing.
    const decimal = plain.format(1.1) === plain.format(1) ? /(?!)/g : new RegExp(`[${plain.format(1.1).trim().replace(numeral, '')}]`, 'g');
    // The global regexes keep a lastIndex between test() calls, which InputNumber resets after each use.
    const matches = (pattern: RegExp, char: string) => {
        pattern.lastIndex = 0;
        const result = pattern.test(char);
        pattern.lastIndex = 0;
        return result;
    };

    return {
        groupChar,
        format(value) {
            if (value === null || value === undefined) return '';
            if (value === '-') return value;
            // Intl reads a string as a number, so a lone space formats as 0, as it does in InputNumber.
            return formatter.format(value as unknown as number);
        },
        parse(text) {
            const filtered = text
                .trim()
                .replace(/\s/g, '')
                .replace(group, '')
                .replace(minusSign, '-')
                .replace(decimal, '.')
                .replace(numeral, (digit) => String(index.get(digit)));
            if (!filtered) return null;
            if (filtered === '-') return filtered;
            const parsed = +filtered;
            return Number.isNaN(parsed) ? null : parsed;
        },
        isNumeralChar(char) {
            return char.length === 1 && (matches(numeral, char) || matches(decimal, char) || matches(group, char) || matches(minusSign, char));
        },
        isGroupChar: (char) => matches(group, char),
        isMinusSign: (char) => matches(minusSign, char) || char === '-',
        isDecimalSign: (char) => matches(decimal, char)
    };
}

// InputNumber's insertText, without the decimal branch: the jump input never takes a decimal sign.
function insertText(format: NumberInputFormat, value: string, text: string, start: number, end: number): string {
    if (end - start === value.length) return format.format(text);
    if (start === 0) return text + value.slice(end);
    if (end === value.length) return value.slice(0, start) + text;
    return value.slice(0, start) + text + value.slice(end);
}

function deleteRange(value: string, start: number, end: number): string {
    if (end - start === value.length) return '';
    if (start === 0) return value.slice(end);
    if (end === value.length) return value.slice(0, start);
    return value.slice(0, start) + value.slice(end);
}

// InputNumber's insert for a digit (or the space its keypress filter lets through) or a minus sign.
export function insertEdit(format: NumberInputFormat, current: string, selectionStart: number, selectionEnd: number, text: string, isMinusSign: boolean): { valueStr: string; operation: EditOperation } | null {
    const value = current.trim();
    if (isMinusSign) {
        if (selectionStart !== 0) return null;
        const hasMinus = [...value].some((char) => format.isMinusSign(char));
        return { valueStr: !hasMinus || selectionEnd !== 0 ? insertText(format, value, text, 0, selectionEnd) : value, operation: 'insert' };
    }
    return { valueStr: insertText(format, value, text, selectionStart, selectionEnd), operation: selectionStart !== selectionEnd ? 'range-insert' : 'insert' };
}

// InputNumber's Backspace: a group separator before the caret takes the digit before it with it.
export function backspaceEdit(format: NumberInputFormat, value: string, selectionStart: number, selectionEnd: number): { valueStr: string | null; operation: EditOperation } {
    if (selectionStart !== selectionEnd) return { valueStr: deleteRange(value, selectionStart, selectionEnd), operation: 'delete-range' };
    const deleteChar = value.charAt(selectionStart - 1);
    if (!format.isNumeralChar(deleteChar)) return { valueStr: null, operation: 'delete-single' };
    if (format.isGroupChar(deleteChar)) return { valueStr: value.slice(0, selectionStart - 2) + value.slice(selectionStart - 1), operation: 'delete-single' };
    return { valueStr: value.slice(0, selectionStart - 1) + value.slice(selectionStart), operation: 'delete-single' };
}

// InputNumber's Delete: a group separator after the caret takes the digit after it with it.
export function deleteEdit(format: NumberInputFormat, value: string, selectionStart: number, selectionEnd: number): { valueStr: string | null; operation: EditOperation } {
    if (selectionStart !== selectionEnd) return { valueStr: deleteRange(value, selectionStart, selectionEnd), operation: 'delete-range' };
    const deleteChar = value.charAt(selectionStart);
    if (!format.isNumeralChar(deleteChar)) return { valueStr: null, operation: 'delete-back-single' };
    if (format.isGroupChar(deleteChar)) return { valueStr: value.slice(0, selectionStart) + value.slice(selectionStart + 2), operation: 'delete-back-single' };
    return { valueStr: value.slice(0, selectionStart) + value.slice(selectionStart + 1), operation: 'delete-back-single' };
}

// InputNumber's updateValue and updateInput: the edited text is parsed, written back formatted, and the caret moved
// by the same rules (including the regex walk for a range replacement).
export function renderEdit(format: NumberInputFormat, current: string, selectionStart: number, selectionEnd: number, valueStr: string, inserted: string, operation: EditOperation): { text: string; caret: number; value: ParsedNumber } {
    const value = format.parse(valueStr);
    const text = format.format(value);
    const currentLength = current.length;
    const newLength = text.length;
    let caret: number;
    if (currentLength === 0) caret = inserted.length;
    else if (operation === 'range-insert') {
        const startValue = format.parse(current.slice(0, selectionStart));
        const startExpr = (startValue !== null ? String(startValue) : '').split('').join(`(${format.groupChar})?`);
        const startRegex = new RegExp(startExpr, 'g');
        startRegex.test(text);
        const insertedRegex = new RegExp(inserted.split('').join(`(${format.groupChar})?`), 'g');
        insertedRegex.test(text.slice(startRegex.lastIndex));
        caret = startRegex.lastIndex + insertedRegex.lastIndex;
    } else if (newLength === currentLength) {
        if (operation === 'insert' || operation === 'delete-back-single') caret = selectionEnd + 1;
        else if (operation === 'delete-single') caret = selectionEnd - 1;
        else caret = selectionEnd;
    } else if (operation === 'delete-back-single') {
        const prevChar = current.charAt(selectionEnd - 1);
        const nextChar = current.charAt(selectionEnd);
        const diff = currentLength - newLength;
        const isGroup = format.isGroupChar(nextChar);
        caret = selectionEnd;
        if (isGroup && diff === 1) caret += 1;
        else if (!isGroup && format.isNumeralChar(prevChar)) caret += -1 * diff + 1;
    } else if (current === '-' && operation === 'insert') caret = inserted.length + 1;
    else caret = selectionEnd + (newLength - currentLength);
    return { text, caret, value };
}
