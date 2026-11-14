// A copy of @primeuix/utils removeAccents, which PrimeVue's FilterService runs on both sides of every text match.
// It is a fixed map over Latin-1 and Latin Extended-A rather than Unicode normalisation, so the same strings match
// as on the original pages (ß stays ß, Æ becomes AE). The k class is written [ķ,ĸ] upstream, so a comma
// also becomes k whenever the string holds an accented letter; that is kept so results agree with the original.
const ACCENTS: [string, RegExp][] = [
    ['A', /[\xC0-\xC5ĀĂĄ]/g],
    ['AE', /[\xC6]/g],
    ['C', /[\xC7ĆĈĊČ]/g],
    ['D', /[\xD0ĎĐ]/g],
    ['E', /[\xC8-\xCBĒĔĖĘĚ]/g],
    ['G', /[ĜĞĠĢ]/g],
    ['H', /[ĤĦ]/g],
    ['I', /[\xCC-\xCFĨĪĬĮİ]/g],
    ['IJ', /[Ĳ]/g],
    ['J', /[Ĵ]/g],
    ['K', /[Ķ]/g],
    ['L', /[ĹĻĽĿŁ]/g],
    ['N', /[\xD1ŃŅŇŊ]/g],
    ['O', /[\xD2-\xD6\xD8ŌŎŐ]/g],
    ['OE', /[Œ]/g],
    ['R', /[ŔŖŘ]/g],
    ['S', /[ŚŜŞŠ]/g],
    ['T', /[ŢŤŦ]/g],
    ['U', /[\xD9-\xDCŨŪŬŮŰŲ]/g],
    ['W', /[Ŵ]/g],
    ['Y', /[\xDDŶŸ]/g],
    ['Z', /[ŹŻŽ]/g],
    ['a', /[\xE0-\xE5āăą]/g],
    ['ae', /[\xE6]/g],
    ['c', /[\xE7ćĉċč]/g],
    ['d', /[ďđ]/g],
    ['e', /[\xE8-\xEBēĕėęě]/g],
    ['g', /[ĝğġģ]/g],
    ['i', /[\xEC-\xEFĩīĭįı]/g],
    ['ij', /[ĳ]/g],
    ['j', /[ĵ]/g],
    ['k', /[ķ,ĸ]/g],
    ['l', /[ĺļľŀł]/g],
    ['n', /[\xF1ńņňŋ]/g],
    ['p', /[\xFE]/g],
    ['o', /[\xF2-\xF6\xF8ōŏő]/g],
    ['oe', /[œ]/g],
    ['r', /[ŕŗř]/g],
    ['s', /[śŝşš]/g],
    ['t', /[ţťŧ]/g],
    ['u', /[\xF9-\xFCũūŭůűų]/g],
    ['w', /[ŵ]/g],
    ['y', /[\xFD\xFFŷ]/g],
    ['z', /[źżž]/g]
];

export function removeAccents(value: string): string {
    if (!/[\xC0-\xFFĀ-ž]/.test(value)) return value;
    return ACCENTS.reduce((result, [base, pattern]) => result.replace(pattern, base), value);
}
