// A port of PrimeVue's InputNumber parser and editing rules (primevue/inputnumber, 4.5.5): the text is edited the way
// InputNumber edits it, then reformatted on every change. The InputNumber component and the Paginator's jump input
// (JumpToPageInput, an InputNumber with the defaults) both edit through these functions.

export type ParsedNumber = number | '-' | null;

export type EditOperation = 'insert' | 'range-insert' | 'delete-single' | 'delete-back-single' | 'delete-range' | 'spin';

export type RoundingMode = 'ceil' | 'floor' | 'expand' | 'trunc' | 'halfCeil' | 'halfFloor' | 'halfExpand' | 'halfTrunc' | 'halfEven';

// InputNumber's formatting props, with its defaults.
export interface NumberInputOptions {
    locale?: string;
    localeMatcher?: 'lookup' | 'best fit';
    mode?: 'decimal' | 'currency';
    currency?: string;
    currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
    useGrouping?: boolean;
    minFractionDigits?: number;
    maxFractionDigits?: number;
    roundingMode?: RoundingMode;
    prefix?: string | null;
    suffix?: string | null;
    format?: boolean;
}

export interface NumberInputFormat {
    groupChar: string;
    prefixChar: string;
    suffixChar: string;
    // The maxFractionDigits prop as given, which decides whether a typed decimal sign is taken into a whole number.
    maxFractionDigits: number | undefined;
    // The formatter's resolved maximum, which caps the digits typed after the decimal sign.
    resolvedMaxFractionDigits: number;
    isDecimalMode: boolean;
    formatter: Intl.NumberFormat;
    format(value: ParsedNumber | string): string;
    parse(text: string): ParsedNumber;
    isNumeralChar(char: string): boolean;
    isGroupChar(char: string): boolean;
    isMinusSign(char: string): boolean;
    isDecimalSign(char: string): boolean;
    isDecimalChar(char: string): boolean;
    decimalIndexes(text: string): { decimalCharIndex: number; decimalCharIndexWithoutPrefix: number };
    charIndexes(text: string): { decimalCharIndex: number; minusCharIndex: number; suffixCharIndex: number; currencyCharIndex: number };
    decimalLength(text: string): number;
    concatValues(formatted: string, typed: string | undefined): string;
    containsMinusSign(text: string): boolean;
}

// InputNumber's `new RegExp("[]")`, which never matches: no currency, or no decimal sign.
const matchNothing = () => new RegExp('[]', 'g');

function escapeRegExp(text: string): string {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
}

// InputNumber's constructParser, getOptions and the get*Expression methods: the numeral, group, minus, currency,
// decimal, suffix and prefix patterns all come from Intl for the locale and options.
export function createNumberInputFormat(options: NumberInputOptions = {}): NumberInputFormat {
    const { locale, localeMatcher, mode = 'decimal', currency, currencyDisplay, useGrouping = true, minFractionDigits, maxFractionDigits, roundingMode = 'halfExpand', prefix = null, suffix = null, format = true } = options;
    // roundingMode is ES2023 Intl, past the ES2022 lib this project types against; the runtime reads it.
    const intlOptions = { localeMatcher, style: mode, currency, currencyDisplay, useGrouping, minimumFractionDigits: minFractionDigits, maximumFractionDigits: maxFractionDigits, roundingMode } as Intl.NumberFormatOptions;
    const formatter = new Intl.NumberFormat(locale, intlOptions);
    const numerals = [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210)].reverse();
    const index = new Map(numerals.map((digit, position) => [digit, position]));
    const numeral = new RegExp(`[${numerals.join('')}]`, 'g');
    const groupChar = new Intl.NumberFormat(locale, { useGrouping: true }).format(1000000).trim().replace(numeral, '').charAt(0);
    const group = new RegExp(`[${groupChar}]`, 'g');
    const minusSign = new RegExp(`[${new Intl.NumberFormat(locale, { useGrouping: false }).format(-1).trim().replace(numeral, '')}]`, 'g');
    const currencyPattern = currency
        ? new RegExp(
              `[${new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay, minimumFractionDigits: 0, maximumFractionDigits: 0, roundingMode } as Intl.NumberFormatOptions)
                  .format(1)
                  .replace(/\s/g, '')
                  .replace(numeral, '')
                  .replace(group, '')}]`,
              'g'
          )
        : matchNothing();
    const plain = new Intl.NumberFormat(locale, { ...intlOptions, useGrouping: false });
    // A format that drops the fraction has no decimal sign; InputNumber's `[]` matches nothing.
    const decimal = plain.format(1.1) === plain.format(1) ? matchNothing() : new RegExp(`[${plain.format(1.1).replace(currencyPattern, '').trim().replace(numeral, '')}]`, 'g');
    // InputNumber reads the affixes off a formatted 1. A locale whose 1 is not the ASCII digit has none to split on,
    // where InputNumber would leave an undefined suffix that its Backspace then reads the length of.
    const suffixChar = suffix ? suffix : (new Intl.NumberFormat(locale, { style: mode, currency, currencyDisplay, minimumFractionDigits: 0, maximumFractionDigits: 0, roundingMode } as Intl.NumberFormatOptions).format(1).split('1')[1] ?? '');
    const suffixPattern = new RegExp(escapeRegExp(suffixChar), 'g');
    const prefixChar = prefix ? prefix : (new Intl.NumberFormat(locale, { style: mode, currency, currencyDisplay }).format(1).split('1')[0] ?? '');
    const prefixPattern = new RegExp(escapeRegExp(prefixChar), 'g');

    // The global patterns keep a lastIndex between test() calls, which InputNumber resets after each use.
    const matches = (pattern: RegExp, char: string) => {
        pattern.lastIndex = 0;
        const result = pattern.test(char);
        pattern.lastIndex = 0;
        return result;
    };
    const isDecimalChar = (char: string) => matches(decimal, char);

    return {
        groupChar,
        prefixChar,
        suffixChar,
        maxFractionDigits,
        resolvedMaxFractionDigits: formatter.resolvedOptions().maximumFractionDigits ?? 0,
        isDecimalMode: mode === 'decimal',
        formatter,
        // formatValue: a fresh formatter each time, as InputNumber builds one per call, with the prefix and suffix
        // props wrapped round it. Intl reads a string as a number, so a lone space formats as 0.
        format(value) {
            if (value === null || value === undefined) return '';
            if (value === '-') return value;
            if (!format) return value.toString();
            let formatted = new Intl.NumberFormat(locale, intlOptions).format(value as unknown as number);
            if (prefix) formatted = prefix + formatted;
            if (suffix) formatted = formatted + suffix;
            return formatted;
        },
        parse(text) {
            const filtered = text
                .replace(suffixPattern, '')
                .replace(prefixPattern, '')
                .trim()
                .replace(/\s/g, '')
                .replace(currencyPattern, '')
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
        // InputNumber also takes either mark as the decimal sign for a French locale.
        isDecimalSign: (char) => (!!locale?.includes('fr') && ['.', ','].includes(char)) || matches(decimal, char),
        isDecimalChar,
        decimalIndexes(text) {
            const decimalCharIndex = text.search(decimal);
            const filtered = text.replace(prefixPattern, '').trim().replace(/\s/g, '').replace(currencyPattern, '');
            return { decimalCharIndex, decimalCharIndexWithoutPrefix: filtered.search(decimal) };
        },
        // An empty suffix pattern matches at 0, so suffixCharIndex is 0 without a suffix, as in InputNumber.
        charIndexes: (text) => ({ decimalCharIndex: text.search(decimal), minusCharIndex: text.search(minusSign), suffixCharIndex: text.search(suffixPattern), currencyCharIndex: text.search(currencyPattern) }),
        decimalLength(text) {
            if (!text) return 0;
            const parts = text.split(decimal);
            return parts.length === 2 ? parts[1]!.replace(suffixPattern, '').trim().replace(/\s/g, '').replace(currencyPattern, '').length : 0;
        },
        // concatValues: the typed fraction is kept over the formatted one, so "1.50" is not cut back to "1.5".
        concatValues(formatted, typed) {
            if (!formatted || !typed) return formatted;
            const decimalCharIndex = typed.search(decimal);
            if (decimalCharIndex === -1) return formatted;
            if (suffixChar) return formatted.replace(suffixChar, '').split(decimal)[0] + typed.replace(suffixChar, '').slice(decimalCharIndex) + suffixChar;
            return formatted.split(decimal)[0] + typed.slice(decimalCharIndex);
        },
        containsMinusSign: (text) => text.search(minusSign) !== -1
    };
}

// InputNumber's insertText.
function insertText(format: NumberInputFormat, value: string, text: string, start: number, end: number): string {
    const textSplit = text === '.' ? [text] : text.split('.');
    if (textSplit.length === 2) {
        const decimalCharIndex = format.charIndexes(value.slice(start, end)).decimalCharIndex;
        return decimalCharIndex > 0 ? value.slice(0, start) + format.format(text) + value.slice(end) : format.format(text) || value;
    }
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

export interface InsertSign {
    isMinusSign?: boolean;
    isDecimalSign?: boolean;
}

// InputNumber's insert, for a typed digit (or the space its keypress filter lets through), minus or decimal sign, or
// pasted text. `allowMinusSign` is false when min is set and not negative. Null means the text is left as it is.
export function insertEdit(format: NumberInputFormat, current: string, selectionStart: number, selectionEnd: number, text: string, sign: boolean | InsertSign = {}, allowMinusSign = true): { valueStr: string; operation: EditOperation } | null {
    const { isMinusSign = false, isDecimalSign = false } = typeof sign === 'boolean' ? { isMinusSign: sign } : sign;
    if (!allowMinusSign && format.containsMinusSign(text)) return null;
    const value = current.trim();
    const { decimalCharIndex, minusCharIndex, suffixCharIndex, currencyCharIndex } = format.charIndexes(value);
    if (isMinusSign) {
        if (selectionStart !== 0 && selectionStart !== currencyCharIndex + 1) return null;
        return { valueStr: minusCharIndex === -1 || selectionEnd !== 0 ? insertText(format, value, text, 0, selectionEnd) : value, operation: 'insert' };
    }
    if (isDecimalSign) {
        if (decimalCharIndex > 0 && selectionStart === decimalCharIndex) return { valueStr: value, operation: 'insert' };
        if (decimalCharIndex > selectionStart && decimalCharIndex < selectionEnd) return { valueStr: insertText(format, value, text, selectionStart, selectionEnd), operation: 'insert' };
        if (decimalCharIndex === -1 && format.maxFractionDigits) return { valueStr: insertText(format, value, text, selectionStart, selectionEnd), operation: 'insert' };
        return null;
    }
    const operation: EditOperation = selectionStart !== selectionEnd ? 'range-insert' : 'insert';
    if (decimalCharIndex > 0 && selectionStart > decimalCharIndex) {
        // After the decimal sign a digit overwrites the next one, up to the formatter's maximum fraction digits.
        if (selectionStart + text.length - (decimalCharIndex + 1) > format.resolvedMaxFractionDigits) return null;
        const charIndex = currencyCharIndex >= selectionStart ? currencyCharIndex - 1 : suffixCharIndex >= selectionStart ? suffixCharIndex : value.length;
        return { valueStr: value.slice(0, selectionStart) + text + value.slice(selectionStart + text.length, charIndex) + value.slice(charIndex), operation };
    }
    return { valueStr: insertText(format, value, text, selectionStart, selectionEnd), operation };
}

// The result of a Backspace or Delete: the edited text (null for none), and a caret InputNumber moves first, either
// before the edit (over a suffix) or instead of one (over the decimal sign).
export interface DeleteEdit {
    valueStr: string | null;
    operation: EditOperation;
    selection?: number;
}

// InputNumber's Backspace, for one character: a group separator takes the digit before it with it; inside the
// fraction a digit becomes 0 unless the fraction is longer than minFractionDigits in decimal mode.
export function backspaceEdit(format: NumberInputFormat, value: string, selectionStart: number, selectionEnd: number, minFractionDigits?: number): DeleteEdit {
    if (selectionStart !== selectionEnd) return { valueStr: deleteRange(value, selectionStart, selectionEnd), operation: 'delete-range' };
    let start = selectionStart;
    let selection: number | undefined;
    if (start >= value.length) {
        start = value.length - format.suffixChar.length;
        selection = start;
    }
    const deleteChar = value.charAt(start - 1);
    const { decimalCharIndex, decimalCharIndexWithoutPrefix } = format.decimalIndexes(value);
    if (!format.isNumeralChar(deleteChar)) return { valueStr: null, operation: 'delete-single', selection };
    const decimalLength = format.decimalLength(value);
    if (format.isGroupChar(deleteChar)) return { valueStr: value.slice(0, start - 2) + value.slice(start - 1), operation: 'delete-single', selection };
    if (format.isDecimalChar(deleteChar)) {
        if (decimalLength) return { valueStr: null, operation: 'delete-single', selection: start - 1 };
        return { valueStr: value.slice(0, start - 1) + value.slice(start), operation: 'delete-single', selection };
    }
    if (decimalCharIndex > 0 && start > decimalCharIndex) {
        const inserted = format.isDecimalMode && (minFractionDigits || 0) < decimalLength ? '' : '0';
        return { valueStr: value.slice(0, start - 1) + inserted + value.slice(start), operation: 'delete-single', selection };
    }
    if (decimalCharIndexWithoutPrefix === 1) {
        const valueStr = value.slice(0, start - 1) + '0' + value.slice(start);
        const parsed = format.parse(valueStr);
        return { valueStr: typeof parsed === 'number' && parsed > 0 ? valueStr : '', operation: 'delete-single', selection };
    }
    return { valueStr: value.slice(0, start - 1) + value.slice(start), operation: 'delete-single', selection };
}

// InputNumber's Delete, the same rules looking forward from the caret.
export function deleteEdit(format: NumberInputFormat, value: string, selectionStart: number, selectionEnd: number, minFractionDigits?: number): DeleteEdit {
    if (selectionStart !== selectionEnd) return { valueStr: deleteRange(value, selectionStart, selectionEnd), operation: 'delete-range' };
    const deleteChar = value.charAt(selectionStart);
    const { decimalCharIndex, decimalCharIndexWithoutPrefix } = format.decimalIndexes(value);
    if (!format.isNumeralChar(deleteChar)) return { valueStr: null, operation: 'delete-back-single' };
    const decimalLength = format.decimalLength(value);
    if (format.isGroupChar(deleteChar)) return { valueStr: value.slice(0, selectionStart) + value.slice(selectionStart + 2), operation: 'delete-back-single' };
    if (format.isDecimalChar(deleteChar)) {
        if (decimalLength) return { valueStr: null, operation: 'delete-back-single', selection: selectionStart + 1 };
        return { valueStr: value.slice(0, selectionStart) + value.slice(selectionStart + 1), operation: 'delete-back-single' };
    }
    if (decimalCharIndex > 0 && selectionStart > decimalCharIndex) {
        const inserted = format.isDecimalMode && (minFractionDigits || 0) < decimalLength ? '' : '0';
        return { valueStr: value.slice(0, selectionStart) + inserted + value.slice(selectionStart + 1), operation: 'delete-back-single' };
    }
    if (decimalCharIndexWithoutPrefix === 1) {
        const valueStr = value.slice(0, selectionStart) + '0' + value.slice(selectionStart + 1);
        const parsed = format.parse(valueStr);
        return { valueStr: typeof parsed === 'number' && parsed > 0 ? valueStr : '', operation: 'delete-back-single' };
    }
    return { valueStr: value.slice(0, selectionStart) + value.slice(selectionStart + 1), operation: 'delete-back-single' };
}

// InputNumber's initCursor: the caret is kept on a numeral, else moved after the nearest one to its left, else before
// the nearest one to its right. `selection` is where InputNumber would set it (null when it leaves it).
export function initCursor(format: NumberInputFormat, value: string, selectionStart: number): { index: number; selection: number | null } {
    const prefixLength = format.prefixChar.length;
    const text = value.replace(new RegExp(escapeRegExp(format.prefixChar), 'g'), '');
    const start = selectionStart - prefixLength;
    if (format.isNumeralChar(text.charAt(start))) return { index: start + prefixLength, selection: null };
    for (let i = start - 1; i >= 0; i--) {
        if (format.isNumeralChar(text.charAt(i))) return { index: i + prefixLength, selection: i + prefixLength + 1 };
    }
    for (let i = start; i < value.length; i++) {
        if (format.isNumeralChar(text.charAt(i))) return { index: i + prefixLength || 0, selection: i + prefixLength };
    }
    return { index: 0, selection: null };
}

// InputNumber's updateInput: the value is written back formatted (keeping a typed fraction) and the caret moved by
// the same rules, including the regex walk for a range replacement.
export function renderValue(format: NumberInputFormat, current: string, selectionStart: number, selectionEnd: number, value: ParsedNumber, inserted: string, operation: EditOperation, valueStr?: string): { text: string; caret: number } {
    let text = format.format(value);
    if (text !== valueStr) text = format.concatValues(text, valueStr);
    const currentLength = current.length;
    const newLength = text.length;
    if (currentLength === 0) return { text, caret: initCursor(format, text, 0).index + inserted.length };
    if (operation === 'range-insert') {
        const startValue = format.parse(current.slice(0, selectionStart));
        const startExpr = (startValue !== null ? String(startValue) : '').split('').join(`(${format.groupChar})?`);
        const startRegex = new RegExp(startExpr, 'g');
        startRegex.test(text);
        const insertedRegex = new RegExp(inserted.split('').join(`(${format.groupChar})?`), 'g');
        insertedRegex.test(text.slice(startRegex.lastIndex));
        return { text, caret: startRegex.lastIndex + insertedRegex.lastIndex };
    }
    if (newLength === currentLength) {
        if (operation === 'insert' || operation === 'delete-back-single') return { text, caret: selectionEnd + 1 };
        if (operation === 'delete-single') return { text, caret: selectionEnd - 1 };
        return { text, caret: selectionEnd };
    }
    if (operation === 'delete-back-single') {
        const prevChar = current.charAt(selectionEnd - 1);
        const nextChar = current.charAt(selectionEnd);
        const diff = currentLength - newLength;
        const isGroup = format.isGroupChar(nextChar);
        let caret = selectionEnd;
        if (isGroup && diff === 1) caret += 1;
        else if (!isGroup && format.isNumeralChar(prevChar)) caret += -1 * diff + 1;
        return { text, caret };
    }
    if (current === '-' && operation === 'insert') return { text, caret: initCursor(format, text, 0).index + inserted.length + 1 };
    return { text, caret: selectionEnd + (newLength - currentLength) };
}

// InputNumber's updateValue: the edited text is parsed (an empty value is 0 when allowEmpty is off) and rendered.
export function renderEdit(
    format: NumberInputFormat,
    current: string,
    selectionStart: number,
    selectionEnd: number,
    valueStr: string,
    inserted: string,
    operation: EditOperation,
    allowEmpty = true
): { text: string; caret: number; value: ParsedNumber } {
    const parsed = format.parse(valueStr);
    const value = !parsed && !allowEmpty ? 0 : parsed;
    return { ...renderValue(format, current, selectionStart, selectionEnd, value, inserted, operation, valueStr), value };
}

// InputNumber's validateValue: a lone minus is no value, and a number is held to min and max.
export function validateValue(value: ParsedNumber, min: number | null | undefined, max: number | null | undefined): number | null {
    if (value === '-' || value === null) return null;
    if (min != null && value < min) return min;
    if (max != null && value > max) return max;
    return value;
}

// InputNumber's addWithPrecision: the sum rounded to the longer of the two fractions, so 0.1 + 0.2 spins to 0.3. A
// lone minus concatenates as InputNumber's `base + increment` does: "-" and 1 make -1, "-" and -1 make NaN.
export function addWithPrecision(base: number | '-', increment: number): number {
    const places = (n: number | string) => (String(n).includes('.') ? String(n).split('.')[1]!.length : 0);
    const precision = Math.pow(10, Math.max(places(base), places(increment)));
    const sum = base === '-' ? Number(`-${increment}`) : base + increment;
    return Math.round(sum * precision) / precision;
}

// InputNumber's isValueChanged, which decides whether an edit emits `input`.
export function isValueChanged(format: NumberInputFormat, current: string | number | null, next: ParsedNumber): boolean {
    if (next === null && current !== null) return true;
    if (next !== null) return next !== (typeof current === 'string' ? format.parse(current) : current);
    return false;
}
