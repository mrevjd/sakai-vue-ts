import { describe, expect, it } from 'vitest';
import { removeAccents } from './removeAccents';

describe('removeAccents', () => {
    it('folds Latin-1 and Latin Extended-A letters to their base letters', () => {
        expect(removeAccents('Café')).toBe('Cafe');
        expect(removeAccents('Ångström')).toBe('Angstrom');
        expect(removeAccents('Łódź')).toBe('Lodz');
        expect(removeAccents('Œuvre Æsir')).toBe('OEuvre AEsir');
    });

    it('leaves a string with no accented letter untouched', () => {
        expect(removeAccents('plain, text')).toBe('plain, text');
    });

    // PrimeVue's k class is written [ķ,ĸ], so a comma also maps to k once any accent is present.
    it('maps a comma to k when the string holds an accented letter, as PrimeVue does', () => {
        expect(removeAccents('Café, Paris')).toBe('Cafek Paris');
    });

    it('leaves letters outside the Latin ranges alone', () => {
        expect(removeAccents('é ß ×')).toBe('e ß ×');
    });
});
