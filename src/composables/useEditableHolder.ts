import { getCurrentInstance, ref, watch, type Ref } from 'vue';

// @primeuix/utils isEmpty.
function isEmpty(value: unknown): boolean {
    return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0) || (!(value instanceof Date) && typeof value === 'object' && Object.keys(value as object).length === 0);
}

/**
 * PrimeVue's BaseEditableHolder (@primevue/core 4.5.5): the value starts from defaultValue when given, else from
 * modelValue, and follows both props. An empty starting value becomes undefined, as its immediate $formDefaultValue
 * watcher makes it (so a null model is undefined until something writes null). A write sets the value and emits
 * update:modelValue only when the component is controlled (modelValue passed, or neither prop passed); value-change
 * is emitted either way. Call from setup.
 */
export function useEditableHolder<T>(modelValue: () => T | undefined, defaultValue: () => T | undefined, emitModel: (value: T) => void, emitChange: (value: T) => void): { value: Ref<T | undefined>; writeValue: (value: T) => void } {
    const vnodeProps = getCurrentInstance()?.vnode.props ?? {};
    const passed = (camel: string, kebab: string) => camel in vnodeProps || kebab in vnodeProps;
    const controlled = passed('modelValue', 'model-value') || !passed('defaultValue', 'default-value');
    const initial = defaultValue() !== undefined ? defaultValue() : modelValue();
    const value = ref(isEmpty(initial) ? undefined : initial) as Ref<T | undefined>;
    watch(modelValue, (next) => (value.value = next), { deep: true });
    watch(defaultValue, (next) => (value.value = next));

    function writeValue(next: T): void {
        if (controlled) {
            value.value = next;
            emitModel(next);
        }
        emitChange(next);
    }

    return { value, writeValue };
}
