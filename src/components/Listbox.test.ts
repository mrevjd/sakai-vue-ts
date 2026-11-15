import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Listbox from './Listbox.vue';

const options = [
    { name: 'New York', code: 'NY' },
    { name: 'Rome', code: 'RM' },
    { name: 'London', code: 'LDN' }
];

describe('Listbox', () => {
    it('renders labels from optionLabel and emits the option on click', async () => {
        const wrapper = mount(Listbox, { props: { modelValue: null, options, optionLabel: 'name' } });
        expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['New York', 'Rome', 'London']);
        await wrapper.findAll('[role=option]')[1]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([options[1]]);
    });

    it('emits optionValue when set and toggles in multiple mode', async () => {
        const wrapper = mount(Listbox, { props: { modelValue: [], options, optionLabel: 'name', optionValue: 'code', multiple: true } });
        await wrapper.findAll('[role=option]')[0]!.trigger('click');
        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([['NY']]);
    });

    it('leaves the filter box without placeholder text unless filterPlaceholder is given, as PrimeVue has no default', () => {
        expect(
            mount(Listbox, { props: { modelValue: null, options, optionLabel: 'name', filter: true } })
                .get('[data-slot=listbox-filter]')
                .attributes('placeholder')
        ).toBeUndefined();
        expect(
            mount(Listbox, { props: { modelValue: null, options, optionLabel: 'name', filter: true, filterPlaceholder: 'Find' } })
                .get('[data-slot=listbox-filter]')
                .attributes('placeholder')
        ).toBe('Find');
    });

    describe('filter (PrimeVue FilterService)', () => {
        const cities = [...options, { name: 'Zürich', code: 'ZH' }, { name: 'Istanbul', code: 'IST' }];

        async function filterBy(props: Record<string, unknown>, text: string): Promise<string[]> {
            const wrapper = mount(Listbox, { props: { modelValue: null, options: cities, optionLabel: 'name', filter: true, ...props } });
            await wrapper.get('[data-slot=listbox-filter]').setValue(text);
            return wrapper.findAll('[role=option]').map((o) => o.text());
        }

        it('folds accents, as contains does', async () => {
            expect(await filterBy({}, 'zuri')).toEqual(['Zürich']);
        });

        it('takes filterMatchMode', async () => {
            expect(await filterBy({ filterMatchMode: 'startsWith' }, 'o')).toEqual([]);
            expect(await filterBy({ filterMatchMode: 'endsWith' }, 'ON')).toEqual(['London']);
            expect(await filterBy({ filterMatchMode: 'equals' }, 'rome')).toEqual(['Rome']);
        });

        it('lowercases with filterLocale', async () => {
            // Under Turkish a capital I lowercases to a dotless ı, so "istanbul" no longer matches Istanbul.
            expect(await filterBy({}, 'istanbul')).toEqual(['Istanbul']);
            expect(await filterBy({ filterLocale: 'tr' }, 'istanbul')).toEqual([]);
        });

        it('searches filterFields instead of the label when given', async () => {
            expect(await filterBy({ filterFields: ['code'] }, 'ldn')).toEqual(['London']);
        });
    });

    it('filters options from the filter input', async () => {
        const wrapper = mount(Listbox, { props: { modelValue: null, options, optionLabel: 'name', filter: true } });
        await wrapper.get('[data-slot=listbox-filter]').setValue('lon');
        expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['London']);
    });
});
