<script setup lang="ts">
    import { computed, ref } from 'vue';
    import { cn } from '@/lib/utils';
    import { angleToValue, knobArc } from './knob-math';

    const props = withDefaults(
        defineProps<{
            min?: number;
            max?: number;
            step?: number;
            size?: number;
            strokeWidth?: number;
            valueColor?: string;
            rangeColor?: string;
            textColor?: string;
            valueTemplate?: string | ((value: number) => string);
            readonly?: boolean;
            disabled?: boolean;
            showValue?: boolean;
            class?: string;
        }>(),
        { min: 0, max: 100, step: 1, size: 100, strokeWidth: 14, valueColor: 'var(--primary)', rangeColor: 'var(--muted)', textColor: 'var(--foreground)', valueTemplate: '{value}', readonly: false, disabled: false, showValue: true, class: undefined }
    );

    const emit = defineEmits<{ change: [value: number] }>();
    const model = defineModel<number>({ default: 0 });
    const inert = computed(() => props.readonly || props.disabled);
    const radius = 40;
    // The arc, label and ARIA all read the clamped value so a bound value outside the range never
    // reports beyond aria-valuemin/max; the model itself is only rewritten by user interaction. A value off the
    // step grid shows as it is, as in PrimeVue.
    const displayValue = computed(() => Math.min(props.max, Math.max(props.min, model.value)));
    const arc = computed(() => knobArc({ value: displayValue.value, min: props.min, max: props.max, radius }));
    // PrimeVue's valueToDisplay: every {value} in a string template, or the template's result when it is a function.
    const label = computed(() => (typeof props.valueTemplate === 'string' ? props.valueTemplate.replace(/{value}/g, String(displayValue.value)) : props.valueTemplate(displayValue.value)));

    // PrimeVue's updateModelValue, for the keys: held to min and max, not snapped to the step grid.
    function setFromKey(value: number): void {
        model.value = Math.min(props.max, Math.max(props.min, value));
    }

    const svg = ref<SVGSVGElement | null>(null);
    let dragging = false;

    function fromPointer(event: PointerEvent): void {
        const rect = svg.value?.getBoundingClientRect();
        if (!rect) return;
        const dx = event.clientX - rect.left - rect.width / 2;
        const dy = rect.height / 2 - (event.clientY - rect.top);
        // A pointer value is snapped to the step grid, as PrimeVue's updateModel does, and emits change.
        const value = angleToValue(Math.atan2(dy, dx), props.min, props.max, props.step);
        if (value === undefined) return;
        model.value = value;
        emit('change', value);
    }

    function onPointerDown(event: PointerEvent): void {
        if (inert.value) return;
        dragging = true;
        svg.value?.setPointerCapture?.(event.pointerId);
        fromPointer(event);
    }

    function onPointerMove(event: PointerEvent): void {
        if (dragging) fromPointer(event);
    }

    function onPointerUp(): void {
        dragging = false;
    }

    // PrimeVue's onKeyDown: the arrows add or take the step, PageUp and PageDown a fixed 10.
    function onKeydown(event: KeyboardEvent): void {
        if (inert.value) return;
        const steps: Record<string, number> = { ArrowUp: props.step, ArrowRight: props.step, ArrowDown: -props.step, ArrowLeft: -props.step, PageUp: 10, PageDown: -10 };
        if (event.code === 'Home') model.value = props.min;
        else if (event.code === 'End') model.value = props.max;
        else if (event.code in steps) setFromKey(model.value + steps[event.code]!);
        else return;
        event.preventDefault();
    }
</script>

<template>
    <div :class="cn('inline-flex', props.class)" data-slot="knob">
        <!-- touch-none: a touch drag turns the dial rather than panning the page, which would cancel the pointer;
             PrimeVue cancels its touchstart to the same end. -->
        <svg
            ref="svg"
            viewBox="0 0 100 100"
            :width="props.size"
            :height="props.size"
            role="slider"
            :tabindex="inert ? -1 : 0"
            :aria-valuemin="props.min"
            :aria-valuemax="props.max"
            :aria-valuenow="displayValue"
            :aria-valuetext="label"
            :aria-disabled="props.disabled || undefined"
            :aria-readonly="props.readonly || undefined"
            :class="cn('touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring', inert ? 'cursor-default' : 'cursor-pointer')"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
            @keydown="onKeydown"
        >
            <path :d="arc.rangePath" :stroke-width="props.strokeWidth" :stroke="props.rangeColor" fill="none" stroke-linecap="round" />
            <path :d="arc.valuePath" :stroke-width="props.strokeWidth" :stroke="props.valueColor" fill="none" stroke-linecap="round" />
            <text v-if="props.showValue" x="50" y="57" text-anchor="middle" :fill="props.textColor" class="text-[1.1rem] font-medium" data-slot="knob-value">{{ label }}</text>
        </svg>
    </div>
</template>
