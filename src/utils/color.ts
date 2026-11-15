// PrimeVue ColorPicker's colour conversions (primevue/colorpicker 4.5.5), kept as they are: HSB holds hue 0-360 and
// saturation and brightness 0-100, RGB 0-255, and HEX six digits without a leading hash.

export interface HSB {
    h: number;
    s: number;
    b: number;
}

export interface RGB {
    r: number;
    g: number;
    b: number;
}

export function validateHSB(hsb: HSB): HSB {
    return { h: Math.min(360, Math.max(0, hsb.h)), s: Math.min(100, Math.max(0, hsb.s)), b: Math.min(100, Math.max(0, hsb.b)) };
}

// A hash in front is ignored, so "#1976D2" reads as "1976D2".
export function hexToRgb(hex: string): RGB {
    const value = parseInt(hex.indexOf('#') > -1 ? hex.substring(1) : hex, 16);
    return { r: value >> 16, g: (value & 0x00ff00) >> 8, b: value & 0x0000ff };
}

export function rgbToHsb(rgb: RGB): HSB {
    const min = Math.min(rgb.r, rgb.g, rgb.b);
    const max = Math.max(rgb.r, rgb.g, rgb.b);
    const delta = max - min;
    const hsb = { h: 0, s: max !== 0 ? (255 * delta) / max : 0, b: max };
    if (hsb.s !== 0) {
        if (rgb.r === max) hsb.h = (rgb.g - rgb.b) / delta;
        else if (rgb.g === max) hsb.h = 2 + (rgb.b - rgb.r) / delta;
        else hsb.h = 4 + (rgb.r - rgb.g) / delta;
    } else hsb.h = -1;
    hsb.h *= 60;
    if (hsb.h < 0) hsb.h += 360;
    hsb.s *= 100 / 255;
    hsb.b *= 100 / 255;
    return hsb;
}

export function hsbToRgb(hsb: HSB): RGB {
    let h = Math.round(hsb.h);
    const s = Math.round((hsb.s * 255) / 100);
    const v = Math.round((hsb.b * 255) / 100);
    if (s === 0) return { r: v, g: v, b: v };
    const t1 = v;
    const t2 = ((255 - s) * v) / 255;
    const t3 = ((t1 - t2) * (h % 60)) / 60;
    if (h === 360) h = 0;
    let rgb: RGB;
    if (h < 60) rgb = { r: t1, g: t2 + t3, b: t2 };
    else if (h < 120) rgb = { r: t1 - t3, g: t1, b: t2 };
    else if (h < 180) rgb = { r: t2, g: t1, b: t2 + t3 };
    else if (h < 240) rgb = { r: t2, g: t1 - t3, b: t1 };
    else if (h < 300) rgb = { r: t2 + t3, g: t2, b: t1 };
    else if (h < 360) rgb = { r: t1, g: t2, b: t1 - t3 };
    else rgb = { r: 0, g: 0, b: 0 };
    return { r: Math.round(rgb.r), g: Math.round(rgb.g), b: Math.round(rgb.b) };
}

export function rgbToHex(rgb: RGB): string {
    return [rgb.r, rgb.g, rgb.b].map((channel) => channel.toString(16).padStart(2, '0')).join('');
}

export const hsbToHex = (hsb: HSB): string => rgbToHex(hsbToRgb(hsb));
export const hexToHsb = (hex: string): HSB => rgbToHsb(hexToRgb(hex));
