// PrimeVue's default English locale (@primevue/core/config), the names its DatePicker formats, parses and shows.
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES_MIN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// .NET ticks at the Unix epoch, for the `!` token.
const TICKS_TO_1970 = ((1970 - 1) * 365 + Math.floor(1970 / 4) - Math.floor(1970 / 100) + Math.floor(1970 / 400)) * 24 * 60 * 60 * 10000000;

function dayOfYear(date: Date): number {
    return Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000);
}

// PrimeVue's dateFormat grammar (jQuery UI lineage), ported from DatePicker.formatDate: d dd day, o oo day of the
// year, D DD day name, m mm month, M MM month name, y yy two or four digit year, @ epoch milliseconds, ! ticks,
// '...' literal text and '' a quote.
export function formatDate(date: Date | null | undefined, format: string): string {
    if (!date) return '';
    let i = 0;
    const lookAhead = (match: string): boolean => {
        const matches = i + 1 < format.length && format.charAt(i + 1) === match;
        if (matches) i++;
        return matches;
    };
    const formatNumber = (match: string, value: number, length: number): string => {
        let num = String(value);
        if (lookAhead(match)) while (num.length < length) num = '0' + num;
        return num;
    };
    const formatName = (match: string, value: number, shortNames: string[], longNames: string[]): string => (lookAhead(match) ? longNames[value]! : shortNames[value]!);

    let output = '';
    let literal = false;
    for (i = 0; i < format.length; i++) {
        const char = format.charAt(i);
        if (literal) {
            if (char === "'" && !lookAhead("'")) literal = false;
            else output += format.charAt(i);
            continue;
        }
        switch (char) {
            case 'd':
                output += formatNumber('d', date.getDate(), 2);
                break;
            case 'D':
                output += formatName('D', date.getDay(), DAY_NAMES_SHORT, DAY_NAMES);
                break;
            case 'o':
                output += formatNumber('o', dayOfYear(date), 3);
                break;
            case 'm':
                output += formatNumber('m', date.getMonth() + 1, 2);
                break;
            case 'M':
                output += formatName('M', date.getMonth(), MONTH_NAMES_SHORT, MONTH_NAMES);
                break;
            case 'y':
                output += lookAhead('y') ? String(date.getFullYear()) : (date.getFullYear() % 100 < 10 ? '0' : '') + (date.getFullYear() % 100);
                break;
            case '@':
                output += String(date.getTime());
                break;
            case '!':
                output += String(date.getTime() * 10000 + TICKS_TO_1970);
                break;
            case "'":
                if (lookAhead("'")) output += "'";
                else literal = true;
                break;
            default:
                output += char;
        }
    }
    return output;
}

function daysInMonth(month: number, year: number): number {
    return 32 - new Date(year, month, 32).getDate();
}

/**
 * PrimeVue's DatePicker.parseDate: reads `value` against `format` (the grammar of formatDate) and returns that
 * local calendar day at midnight, or null for empty text. Anything that is not a whole date in the format throws,
 * as PrimeVue's does, so a half-typed value never becomes a model. A two-digit year falls in this century up to
 * `shortYearCutoff` years ahead (PrimeVue's default '+10'), otherwise in the last; a missing year is this one.
 */
export function parseDate(value: string, format: string, shortYearCutoff: string | number = '+10'): Date | null {
    if (value === '') return null;
    const now = new Date();
    const cutoff = typeof shortYearCutoff !== 'string' ? shortYearCutoff : (now.getFullYear() % 100) + parseInt(shortYearCutoff, 10);
    let i = 0;
    let iValue = 0;
    let year = -1;
    let month = -1;
    let day = -1;
    let doy = -1;
    let literal = false;

    const lookAhead = (match: string): boolean => {
        const matches = i + 1 < format.length && format.charAt(i + 1) === match;
        if (matches) i++;
        return matches;
    };
    const getNumber = (match: string): number => {
        const isDoubled = lookAhead(match);
        const size = match === '@' ? 14 : match === '!' ? 20 : match === 'y' && isDoubled ? 4 : match === 'o' ? 3 : 2;
        const minSize = match === 'y' ? size : 1;
        const num = value.substring(iValue).match(new RegExp('^\\d{' + minSize + ',' + size + '}'));
        if (!num) throw new Error('Missing number at position ' + iValue);
        iValue += num[0].length;
        return parseInt(num[0], 10);
    };
    // Longest name first, so "June" is not read as "Jun" plus a stray "e".
    const getName = (match: string, shortNames: string[], longNames: string[]): number => {
        const names = (lookAhead(match) ? longNames : shortNames).map((name, index) => [index, name] as const).sort((a, b) => b[1].length - a[1].length);
        for (const [index, name] of names) {
            if (value.substring(iValue, iValue + name.length).toLowerCase() === name.toLowerCase()) {
                iValue += name.length;
                return index + 1;
            }
        }
        throw new Error('Unknown name at position ' + iValue);
    };
    const checkLiteral = (): void => {
        if (value.charAt(iValue) !== format.charAt(i)) throw new Error('Unexpected literal at position ' + iValue);
        iValue++;
    };

    for (i = 0; i < format.length; i++) {
        if (literal) {
            if (format.charAt(i) === "'" && !lookAhead("'")) literal = false;
            else checkLiteral();
            continue;
        }
        switch (format.charAt(i)) {
            case 'd':
                day = getNumber('d');
                break;
            case 'D':
                getName('D', DAY_NAMES_SHORT, DAY_NAMES);
                break;
            case 'o':
                doy = getNumber('o');
                break;
            case 'm':
                month = getNumber('m');
                break;
            case 'M':
                month = getName('M', MONTH_NAMES_SHORT, MONTH_NAMES);
                break;
            case 'y':
                year = getNumber('y');
                break;
            case '@': {
                const date = new Date(getNumber('@'));
                year = date.getFullYear();
                month = date.getMonth() + 1;
                day = date.getDate();
                break;
            }
            case '!': {
                const date = new Date((getNumber('!') - TICKS_TO_1970) / 10000);
                year = date.getFullYear();
                month = date.getMonth() + 1;
                day = date.getDate();
                break;
            }
            case "'":
                if (lookAhead("'")) checkLiteral();
                else literal = true;
                break;
            default:
                checkLiteral();
        }
    }

    if (iValue < value.length && !/^\s+/.test(value.substring(iValue))) throw new Error('Extra/unparsed characters found in date: ' + value.substring(iValue));

    if (year === -1) year = now.getFullYear();
    else if (year < 100) year += now.getFullYear() - (now.getFullYear() % 100) + (year <= cutoff ? 0 : -100);

    if (doy > -1) {
        month = 1;
        day = doy;
        for (;;) {
            const dim = daysInMonth(month - 1, year);
            if (day <= dim) break;
            month++;
            day -= dim;
        }
    }

    // PrimeVue's daylightSavingAdjust, ported as it is: hour 0 unless the zone moved the day past noon.
    const date = new Date(year, month - 1, day);
    date.setHours(date.getHours() > 12 ? date.getHours() + 2 : 0);
    if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) throw new Error('Invalid date');
    return date;
}
