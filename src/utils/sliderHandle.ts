// Where the vendored Slider's handle goes for a value written by a v-model.number text field, which holds a number
// when parseFloat reads one and the raw text otherwise. PrimeVue's Slider places its handle by arithmetic on the
// value (primevue/slider handlePosition, (value - min) * 100 / (max - min)), so the text coerces as Number() does:
// '' and ' ' sit at 0, and text that is no number gives a NaN% position the browser ignores, leaving the handle.
export function sliderHandle(raw: number | string, previous: number[]): number[] {
    const next = Number(raw);
    return Number.isNaN(next) ? previous : [next];
}
