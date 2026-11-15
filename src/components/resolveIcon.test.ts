import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { IconCalendarPlus, IconInbox, IconQuestion, IconStarFill } from '@/components/icons';
import { resolveIcon } from './resolveIcon';

describe('resolveIcon', () => {
    it('maps a PrimeIcons class string to the icon component', () => {
        expect(resolveIcon('pi pi-fw pi-inbox')).toBe(IconInbox);
        expect(resolveIcon('pi-calendar-plus')).toBe(IconCalendarPlus);
    });

    it('ignores the pi and pi-fw tokens', () => {
        expect(resolveIcon('pi pi-fw')).toBeUndefined();
        expect(resolveIcon('pi')).toBeUndefined();
    });

    it('returns undefined for an unknown glyph, an empty string and undefined', () => {
        expect(resolveIcon('pi pi-fw pi-no-such-icon')).toBeUndefined();
        expect(resolveIcon('')).toBeUndefined();
        expect(resolveIcon(undefined)).toBeUndefined();
    });

    it('derives the glyph name from the export name, so a one-word and a multi-word name both resolve', () => {
        expect(resolveIcon('pi-question')).toBe(IconQuestion);
        expect(resolveIcon('pi-calendar-plus')).toBe(IconCalendarPlus);
    });

    // NodeService's Movies, Al Pacino and Robert De Niro nodes carry pi-star-fill, which PrimeIcons draws solid.
    it('resolves pi-star-fill to a star filled with its stroke colour', () => {
        const icon = resolveIcon('pi pi-fw pi-star-fill');
        expect(icon).toBeDefined();
        expect(icon).toBe(IconStarFill);
        expect(mount(icon!).attributes('fill')).toBe('currentColor');
    });
});
