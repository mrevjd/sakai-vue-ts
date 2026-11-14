// Ports of the @primeuix/utils object helpers PrimeVue's DataView sorts with (isEmpty, resolveFieldData, sort), so
// the port orders records the same way: numeric collation for strings, and empty values last in either direction.

export type FieldAccessor<T> = string | ((item: T) => unknown);

export function isEmptyValue(value: unknown): boolean {
    if (value === null || value === undefined || value === '') return true;
    if (Array.isArray(value)) return value.length === 0;
    return !(value instanceof Date) && typeof value === 'object' && Object.keys(value).length === 0;
}

export function resolveFieldData<T>(data: T, field: FieldAccessor<T> | null | undefined): unknown {
    if (!data || !field) return null;
    const record = data as Record<string, unknown>;
    // A key that exists literally wins over a dotted path, as in PrimeVue.
    if (typeof field === 'string' && !isEmptyValue(record[field])) return record[field];
    if (Object.keys(record).length === 0) return null;
    if (typeof field === 'function') return field(data);
    if (!field.includes('.')) return record[field];
    let value: unknown = record;
    for (const key of field.split('.')) {
        if (value === null || value === undefined) return null;
        value = (value as Record<string, unknown>)[key];
    }
    return value;
}

export function localeComparator(): (a: string, b: string) => number {
    return new Intl.Collator(undefined, { numeric: true }).compare;
}

// PrimeVue multiplies by sortOrder, so a null order (DataView's default) compares everything equal and keeps the
// original order (only an omitted order defaults to ascending); `|| 0` folds the -0 that multiplication can produce.
export function compareField(value1: unknown, value2: unknown, order: number | null | undefined, comparer: (a: string, b: string) => number): number {
    const factor = order === undefined ? 1 : (order ?? 0);
    const empty1 = isEmptyValue(value1);
    const empty2 = isEmptyValue(value2);
    let result: number;
    if (empty1 && empty2) result = 0;
    else if (empty1) result = factor;
    else if (empty2) result = -factor;
    else if (typeof value1 === 'string' && typeof value2 === 'string') result = comparer(value1, value2);
    else result = (value1 as number) < (value2 as number) ? -1 : (value1 as number) > (value2 as number) ? 1 : 0;
    return factor * result || 0;
}
