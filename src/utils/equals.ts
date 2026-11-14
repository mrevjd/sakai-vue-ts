// @primeuix/utils deepEquals and equals, as PrimeVue's PanelMenu compares its items with them: structural for
// objects and arrays (key order free, array order kept), Dates by time, RegExps by source and flags, functions and
// other primitives by identity. A structure met twice on one walk compares unequal rather than recursing for ever,
// which also makes a sub-object shared by two positions unequal to the same shape rebuilt twice, as PrimeVue's is.
function deepEqualsWalk(a: unknown, b: unknown, visited: WeakSet<object>): boolean {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (visited.has(a) || visited.has(b)) return false;
    visited.add(a).add(b);

    const arrayA = Array.isArray(a);
    const arrayB = Array.isArray(b);
    if (arrayA && arrayB) {
        if (a.length !== b.length) return false;
        for (let i = a.length; i-- !== 0;) if (!deepEqualsWalk(a[i], b[i], visited)) return false;
        return true;
    }
    if (arrayA !== arrayB) return false;

    const dateA = a instanceof Date;
    const dateB = b instanceof Date;
    if (dateA !== dateB) return false;
    if (dateA && dateB) return a.getTime() === b.getTime();

    const regexpA = a instanceof RegExp;
    const regexpB = b instanceof RegExp;
    if (regexpA !== regexpB) return false;
    if (regexpA && regexpB) return a.toString() === b.toString();

    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (let i = keys.length; i-- !== 0;) if (!Object.prototype.hasOwnProperty.call(b, keys[i]!)) return false;
    for (let i = keys.length; i-- !== 0;) {
        const key = keys[i]!;
        if (!deepEqualsWalk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], visited)) return false;
    }
    return true;
}

export function deepEquals(a: unknown, b: unknown): boolean {
    return deepEqualsWalk(a, b, new WeakSet());
}

// @primeuix/utils equals without a field: deepEquals. (PrimeVue's PanelMenu never passes a field.)
export function equals(a: unknown, b: unknown): boolean {
    return deepEquals(a, b);
}
