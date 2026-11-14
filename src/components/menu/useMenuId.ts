import { computed, useAttrs, useId, type ComputedRef } from 'vue';

// PrimeVue's BaseComponent `$id`: the consumer's `id` attribute when given, otherwise a generated one. The menus
// build their list and item ids from it, so `<Menu id="config_menu">` yields `config_menu_list`, `config_menu_0`.
export function useMenuId(): ComputedRef<string> {
    const attrs = useAttrs();
    const generated = useId();
    return computed(() => (typeof attrs.id === 'string' && attrs.id ? attrs.id : generated));
}
