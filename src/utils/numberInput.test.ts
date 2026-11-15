import { describe, expect, it } from 'vitest';
import { addWithPrecision, backspaceEdit, createNumberInputFormat, deleteEdit, insertEdit, renderEdit, validateValue } from './numberInput';

// The runtime's default locale, which PrimeVue's InputNumber also uses when no locale is given.
const group = new Intl.NumberFormat(undefined, { useGrouping: true }).format(1000000).replace(/\d/g, '').charAt(0);
const grouped = (value: number) => new Intl.NumberFormat(undefined, { useGrouping: true }).format(value);

describe('createNumberInputFormat', () => {
    const format = createNumberInputFormat();

    it('formats with grouping in the default locale, null as empty and a lone minus as itself', () => {
        expect(format.format(1234567)).toBe(grouped(1234567));
        expect(format.format(1234567)).toContain(group);
        expect(format.format(null)).toBe('');
        expect(format.format('-')).toBe('-');
    });

    it('parses away whitespace and group separators, keeps a lone minus, and gives null for anything else', () => {
        expect(format.parse(`1${group}234`)).toBe(1234);
        expect(format.parse(' 1 234 ')).toBe(1234);
        expect(format.parse('-12')).toBe(-12);
        expect(format.parse('-')).toBe('-');
        expect(format.parse('')).toBeNull();
        expect(format.parse('abc')).toBeNull();
        expect(format.parse('2x')).toBeNull();
    });

    it('counts digits, the group separator, the decimal sign and the minus sign as numeral characters', () => {
        expect(['7', group, '.', '-'].map((char) => format.isNumeralChar(char))).toEqual([true, true, true, true]);
        expect(['a', ' ', '', '12'].map((char) => format.isNumeralChar(char))).toEqual([false, false, false, false]);
    });
});

describe('editing, as InputNumber edits its text', () => {
    const format = createNumberInputFormat();
    const thousand = grouped(1234);

    it('inserts at the caret and regroups, keeping the caret after the typed digit', () => {
        const edit = insertEdit(format, '123', 3, 3, '4', false)!;
        expect(renderEdit(format, '123', 3, 3, edit.valueStr, '4', edit.operation)).toEqual({ text: thousand, caret: 5, value: 1234 });
        const middle = insertEdit(format, '123', 1, 1, '4', false)!;
        expect(renderEdit(format, '123', 1, 1, middle.valueStr, '4', middle.operation)).toEqual({ text: grouped(1423), caret: 3, value: 1423 });
    });

    it('formats a digit typed into an empty box, and turns a lone space into 0 as Intl does', () => {
        const digit = insertEdit(format, '', 0, 0, '5', false)!;
        expect(renderEdit(format, '', 0, 0, digit.valueStr, '5', digit.operation)).toEqual({ text: '5', caret: 1, value: 5 });
        const space = insertEdit(format, '', 0, 0, ' ', false)!;
        expect(renderEdit(format, '', 0, 0, space.valueStr, ' ', space.operation).text).toBe('0');
        const trailing = insertEdit(format, '12', 2, 2, ' ', false)!;
        expect(renderEdit(format, '12', 2, 2, trailing.valueStr, ' ', trailing.operation).text).toBe('12');
    });

    it('takes a minus sign only at the start', () => {
        expect(insertEdit(format, '12', 0, 0, '-', true)).toEqual({ valueStr: '-12', operation: 'insert' });
        expect(insertEdit(format, '12', 1, 1, '-', true)).toBeNull();
    });

    it('replaces a selected range and places the caret after the inserted digits', () => {
        const edit = insertEdit(format, thousand, 0, 1, '9', false)!;
        expect(edit.operation).toBe('range-insert');
        expect(renderEdit(format, thousand, 0, 1, edit.valueStr, '9', edit.operation)).toEqual({ text: grouped(9234), caret: 1, value: 9234 });
    });

    it('backspaces over a group separator by removing the digit before it', () => {
        const edit = backspaceEdit(format, thousand, 2, 2);
        expect(edit.valueStr).toBe(`${group}234`);
        expect(renderEdit(format, thousand, 2, 2, edit.valueStr!, '', edit.operation)).toEqual({ text: '234', caret: 0, value: 234 });
    });

    it('deletes forward over a group separator by removing the digit after it', () => {
        const edit = deleteEdit(format, thousand, 1, 1);
        expect(edit.valueStr).toBe('134');
        expect(renderEdit(format, thousand, 1, 1, edit.valueStr!, '', edit.operation)).toEqual({ text: '134', caret: 1, value: 134 });
    });

    it('does nothing for a backspace at the start, and empties the box when everything is deleted', () => {
        expect(backspaceEdit(format, '12', 0, 0).valueStr).toBeNull();
        const all = backspaceEdit(format, thousand, 0, thousand.length);
        expect(all).toEqual({ valueStr: '', operation: 'delete-range' });
        expect(renderEdit(format, thousand, 0, thousand.length, '', '', 'delete-range').text).toBe('');
    });
});

describe('formats beyond the jump input', () => {
    it('reads and writes currency with its symbol, grouping and two fraction digits', () => {
        const format = createNumberInputFormat({ locale: 'en-US', mode: 'currency', currency: 'USD' });
        expect(format.format(1234.5)).toBe('$1,234.50');
        expect(format.parse('$1,234.50')).toBe(1234.5);
        expect(format.prefixChar).toBe('$');
        expect(format.suffixChar).toBe('');
        expect(format.resolvedMaxFractionDigits).toBe(2);
    });

    it('takes the decimal and group signs of the locale, and either mark as the decimal sign in French', () => {
        const german = createNumberInputFormat({ locale: 'de-DE', minFractionDigits: 2 });
        expect(german.format(1234.5)).toBe('1.234,50');
        expect(german.parse('1.234,5')).toBe(1234.5);
        expect([german.isDecimalSign(','), german.isDecimalSign('.')]).toEqual([true, false]);
        const french = createNumberInputFormat({ locale: 'fr-FR' });
        expect([french.isDecimalSign(','), french.isDecimalSign('.')]).toEqual([true, true]);
    });

    it('wraps the prefix and suffix props round the number and parses them away', () => {
        const format = createNumberInputFormat({ locale: 'en-US', prefix: '~', suffix: ' km' });
        expect(format.format(12)).toBe('~12 km');
        expect(format.parse('~1,200 km')).toBe(1200);
    });

    it('shows a value without grouping, or without Intl when format is off', () => {
        expect(createNumberInputFormat({ locale: 'en-US', format: false }).format(1234.5)).toBe('1234.5');
        expect(createNumberInputFormat({ locale: 'en-US', useGrouping: false }).format(1234)).toBe('1234');
    });
});

describe('spinning and committing', () => {
    it('adds at the precision of the longer fraction, and concatenates onto a lone minus as InputNumber does', () => {
        expect(addWithPrecision(0.1, 0.2)).toBe(0.3);
        expect(addWithPrecision(1.25, 1)).toBe(2.25);
        expect(addWithPrecision('-', 1)).toBe(-1);
        expect(addWithPrecision('-', -1)).toBeNaN();
    });

    it('holds a value to min and max and reads a lone minus as no value', () => {
        expect(validateValue(5, 0, 3)).toBe(3);
        expect(validateValue(-5, 0, null)).toBe(0);
        expect(validateValue('-', 0, 3)).toBeNull();
        expect(validateValue(2, null, null)).toBe(2);
    });
});
