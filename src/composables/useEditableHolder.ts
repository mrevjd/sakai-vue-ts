import { getCurrentInstance, ref, watch, type Ref } from 'vue';

/**
 * PrimeVue's BaseEditableHolder (@primevue/core 4.5.5): the value starts from defaultValue when given, else from
 * modelValue, and follows both props. A write sets it and emits update:modelValue only when the component is
 * controlled (modelValue passed, or neither prop passed); value-change is emitted either way. Call from setup.
 */
export function useEditableHolder<T>(modelValue: () => T | undefined, defaultValue: () => T | undefined, emitModel: (value: T) => void, emitChange: (value: T) => void, empty: T): { value: Ref<T>; writeValue: (value: T) => void } {
    const vnodeProps = getCurrentInstance()?.vnode.props ?? {};
    const passed = (camel: string, kebab: string) => camel in vnodeProps || kebab in vnodeProps;
    const controlled = passed('modelValue', 'model-value') || !passed('defaultValue', 'default-value');
    const initial = defaultValue() !== undefined ? defaultValue() : modelValue();
    const value = ref(initial === undefined ? empty : initial) as Ref<T>;
    watch(modelValue, (next) => (value.value = next === undefined ? empty : next), { deep: true });
    watch(defaultValue, (next) => (value.value = next === undefined ? empty : next));

    function writeValue(next: T): void {
        if (controlled) {
            value.value = next;
            emitModel(next);
        }
        emitChange(next);
    }

    return { value, writeValue };
}
