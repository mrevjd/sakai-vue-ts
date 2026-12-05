import type { InjectionKey, Ref, Slots } from 'vue';

export type TabValue = string | number;

// What Tabs shares with its parts, as PrimeVue's $pcTabs does: the current value and the root's options.
export interface TabsContext {
    id: string;
    value: Readonly<Ref<TabValue | undefined>>;
    updateValue(value: TabValue | undefined): void;
    lazy: Readonly<Ref<boolean>>;
    scrollable: Readonly<Ref<boolean>>;
    showNavigators: Readonly<Ref<boolean>>;
    tabindex: Readonly<Ref<number>>;
    selectOnFocus: Readonly<Ref<boolean>>;
    // PrimeVue's TabList draws its navigator icons from the root's previcon and nexticon slots.
    slots: Slots;
}

// TabList hands its role=tablist element to each Tab, which finds its first and last siblings there (PrimeVue's $pcTabList.$refs.tabs).
export interface TabListContext {
    tabs: Readonly<Ref<HTMLElement | null>>;
}

export const TabsKey: InjectionKey<TabsContext> = Symbol('Tabs');
export const TabListKey: InjectionKey<TabListContext> = Symbol('TabList');

// PrimeVue derives both ids from the root's id and the value, so a tab and its panel find each other without registering.
export const tabId = (ctx: TabsContext, value: TabValue | undefined) => `${ctx.id}_tab_${value}`;
export const panelId = (ctx: TabsContext, value: TabValue | undefined) => `${ctx.id}_tabpanel_${value}`;

// PrimeVue compares with its deep `equals`; tab values are strings or numbers, where that is strict equality.
export const isActive = (ctx: TabsContext | undefined, value: TabValue | undefined) => ctx !== undefined && ctx.value.value === value;
