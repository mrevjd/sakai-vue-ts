import type { InjectionKey } from 'vue';

// A Splitter inside a SplitterPanel tells the panel so, standing in for PrimeVue's nested-state check and its
// `.p-splitterpanel .p-splitter` rule.
export interface SplitterPanelContext {
    setNested(value: boolean): void;
}

export const SplitterPanelKey: InjectionKey<SplitterPanelContext> = Symbol('SplitterPanel');

export interface SplitterResizeEvent {
    originalEvent: Event | undefined;
    sizes: number[];
}
