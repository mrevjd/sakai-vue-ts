import { describe, expect, it } from 'vitest';
import { hexToHsb, hexToRgb, hsbToHex, hsbToRgb, rgbToHex, validateHSB } from './color';

// Expected values worked through PrimeVue ColorPicker's own HEXtoRGB, RGBtoHSB and HSBtoRGB arithmetic.
describe('colour conversions', () => {
    it('reads hex with or without a hash', () => {
        expect(hexToRgb('#1976D2')).toEqual({ r: 25, g: 118, b: 210 });
        expect(hexToRgb('1976d2')).toEqual({ r: 25, g: 118, b: 210 });
    });

    it('converts hex to HSB and back, with PrimeVue rounding (1976d2 comes back as 1975d2)', () => {
        const hsb = hexToHsb('1976D2');
        expect(hsb.h).toBeCloseTo(209.84, 2);
        expect(hsb.s).toBeCloseTo(88.1, 1);
        expect(hsb.b).toBeCloseTo(82.35, 2);
        expect(hsbToHex(hsb)).toBe('1975d2');
        expect(hsbToHex(hexToHsb('ff0000'))).toBe('ff0000');
    });

    it('gives a grey the hue -1 * 60 + 360 and no saturation', () => {
        expect(hexToHsb('808080')).toEqual({ h: 300, s: 0, b: (128 * 100) / 255 });
        expect(hsbToRgb({ h: 300, s: 0, b: 50 })).toEqual({ r: 128, g: 128, b: 128 });
    });

    it('converts HSB through each sixth of the hue circle', () => {
        expect(hsbToHex({ h: 0, s: 50, b: 100 })).toBe('ff7f7f');
        expect(hsbToHex({ h: 180, s: 100, b: 100 })).toBe('00ffff');
        expect(hsbToHex({ h: 360, s: 100, b: 100 })).toBe('ff0000');
        expect(hsbToHex({ h: 300, s: 100, b: 100 })).toBe('ff00ff');
        expect(rgbToHex({ r: 1, g: 2, b: 255 })).toBe('0102ff');
    });

    it('holds HSB to its ranges', () => {
        expect(validateHSB({ h: 400, s: -5, b: 120 })).toEqual({ h: 360, s: 0, b: 100 });
    });
});
