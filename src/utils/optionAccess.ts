// PrimeVue's optionLabel, optionValue and optionDisabled contract (resolveFieldData): a key into the option object, a
// function of the option, or (no key) the option itself.
export type OptionField = string | ((option: any) => unknown); // eslint-disable-line @typescript-eslint/no-explicit-any

export function optionValue(option: unknown, key?: OptionField): unknown {
    if (typeof key === 'function') return key(option);
    if (key && option !== null && typeof option === 'object') return (option as Record<string, unknown>)[key];
    return option;
}

export function optionLabel(option: unknown, key?: OptionField): string {
    const label = typeof key === 'function' || (key && option !== null && typeof option === 'object') ? optionValue(option, key) : option;
    return label === null || label === undefined ? '' : String(label);
}

// A string key on an option that is not an object reads nothing, so it never disables it.
export function optionDisabled(option: unknown, key?: OptionField): boolean {
    if (typeof key === 'function') return !!key(option);
    return !!key && option !== null && typeof option === 'object' && !!(option as Record<string, unknown>)[key];
}

// Structural equality for demo-service records (PrimeVue compared options and `in` filters deeply): field order
// does not matter, array order does, and Dates compare by time because they have no enumerable fields to walk.
export function deepEquals(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => deepEquals(item, b[index]));
    const left = a as Record<string, unknown>;
    const right = b as Record<string, unknown>;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEquals(left[key], right[key]));
}

export function sameOption(a: unknown, b: unknown, key?: OptionField): boolean {
    if (key) return optionValue(a, key) === optionValue(b, key);
    return deepEquals(a, b);
}
