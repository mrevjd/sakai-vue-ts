import { describe, expect, it } from 'vitest';
import { sliderHandle } from './sliderHandle';

// PrimeVue's Slider places its handle at (value - min) * 100 / (max - min) (primevue/slider handlePosition), so a
// v-model.number field that writes '' puts it at 0 and text that is no number (NaN%) leaves it where it was.
describe('sliderHandle', () => {
    it('follows a number', () => {
        expect(sliderHandle(30, [50])).toEqual([30]);
        expect(sliderHandle(-5, [50])).toEqual([-5]);
    });

    it('moves to 0 for a cleared field or a lone space, as arithmetic on the empty string gives', () => {
        expect(sliderHandle('', [50])).toEqual([0]);
        expect(sliderHandle(' ', [50])).toEqual([0]);
    });

    it('stays where it was for text that is not a number', () => {
        expect(sliderHandle('-', [50])).toEqual([50]);
        expect(sliderHandle('abc', [20])).toEqual([20]);
    });
});
