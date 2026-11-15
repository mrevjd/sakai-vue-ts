<script setup lang="ts">
    import { computed, onBeforeUnmount, ref } from 'vue';
    import { useEditableHolder } from '@/composables/useEditableHolder';
    import { cn } from '@/lib/utils';

    // PrimeVue's Slider (primevue/slider 4.5.5), in place of Reka's: one handle, or a start and an end handle with
    // `range`. Without a step the arrows move 1 and PageUp and PageDown 10 (1 on a range), Shift adds nothing, a drag
    // or a bar click floors to a whole number, and a range's handles may pass each other. The handles are placed by
    // arithmetic on the value, so a string from a v-model.number field works as in PrimeVue: '' sits at 0, and text
    // that is no number gives a NaN% position the browser ignores, leaving the handle where it was.
    type SliderValue = number | number[] | string | null;

    const props = withDefaults(
        defineProps<{
            modelValue?: SliderValue;
            defaultValue?: SliderValue;
            min?: number;
            max?: number;
            orientation?: 'horizontal' | 'vertical';
            step?: number | null;
            range?: boolean;
            tabindex?: number;
            ariaLabelledby?: string;
            ariaLabel?: string;
            disabled?: boolean;
            class?: string;
        }>(),
        { min: 0, max: 100, orientation: 'horizontal', step: null, tabindex: 0 }
    );

    const emit = defineEmits<{
        'update:modelValue': [value: number | number[]];
        'value-change': [value: number | number[]];
        change: [value: number | number[]];
        slideend: [event: { originalEvent: Event; value: SliderValue }];
    }>();

    const { value: dValue, writeValue } = useEditableHolder<SliderValue>(
        () => props.modelValue,
        () => props.defaultValue,
        (next) => emit('update:modelValue', next as number | number[]),
        (next) => emit('value-change', next as number | number[]),
        null
    );

    const root = ref<HTMLElement | null>(null);
    const sliding = ref(false);
    const horizontal = computed(() => props.orientation === 'horizontal');

    // PrimeVue's value: min (or min and max for a range) stand in for no value. A value is read with plain JS
    // arithmetic from here on, as PrimeVue reads it, string or not.
    const value = computed<number | number[]>(() => {
        const current = dValue.value as number | number[] | null;
        if (props.range) {
            const pair = (current ?? []) as number[];
            return [pair[0] ?? props.min, pair[1] ?? props.max];
        }
        return (current ?? props.min) as number;
    });
    const single = () => value.value as number;
    const pair = () => value.value as number[];

    const handlePosition = computed(() => {
        const v = single();
        if (v < props.min) return 0;
        if (v > props.max) return 100;
        return ((v - props.min) * 100) / (props.max - props.min);
    });
    const rangeStartPosition = computed(() => {
        const v = pair();
        if (v && v[0] !== undefined) return v[0] < props.min ? 0 : ((v[0] - props.min) * 100) / (props.max - props.min);
        return 0;
    });
    const rangeEndPosition = computed(() => {
        const v = pair();
        if (v && v.length === 2 && v[1] !== undefined) return v[1] > props.max ? 100 : ((v[1] - props.min) * 100) / (props.max - props.min);
        return 100;
    });

    const at = (position: number) => (horizontal.value ? { insetInlineStart: `${position}%` } : { bottom: `${position}%` });
    const rangeStyle = computed(() => {
        if (!props.range) return horizontal.value ? { width: `${handlePosition.value}%` } : { height: `${handlePosition.value}%` };
        const start = rangeStartPosition.value;
        const end = rangeEndPosition.value;
        const size = `${end > start ? end - start : start - end}%`;
        const from = `${end > start ? start : end}%`;
        return horizontal.value ? { insetInlineStart: from, width: size } : { bottom: from, height: size };
    });

    let handleIndex: number | null = null;
    let dragging = false;
    let initX = 0;
    let initY = 0;
    let barWidth = 0;
    let barHeight = 0;

    function updateDomData(): void {
        const el = root.value!;
        const rect = el.getBoundingClientRect();
        initX = rect.left + window.scrollX;
        initY = rect.top + window.scrollY;
        barWidth = el.offsetWidth;
        barHeight = el.offsetHeight;
    }

    function updateModel(raw: number): void {
        let next = Math.round(raw * 100) / 100;
        // An arrow key on a handle placed from text that is no number would write NaN to the model in PrimeVue
        // ("abc" + 1); the port leaves the value alone.
        if (Number.isNaN(next)) return;
        let modelValue: number | number[];
        if (props.range) {
            modelValue = [...pair()];
            if (handleIndex == 0) {
                if (next < props.min) next = props.min;
                else if (next >= props.max) next = props.max;
                modelValue[0] = next;
            } else {
                if (next > props.max) next = props.max;
                else if (next <= props.min) next = props.min;
                modelValue[1] = next;
            }
        } else {
            if (next < props.min) next = props.min;
            else if (next > props.max) next = props.max;
            modelValue = next;
        }
        writeValue(modelValue);
        emit('change', modelValue);
    }

    function setValue(event: MouseEvent | TouchEvent): void {
        const point = 'touches' in event ? event.touches[0]! : event;
        const rtl = getComputedStyle(root.value!).direction === 'rtl';
        let handleValue: number;
        if (horizontal.value) handleValue = rtl ? ((initX + barWidth - point.pageX) * 100) / barWidth : ((point.pageX - initX) * 100) / barWidth;
        else handleValue = ((initY + barHeight - point.pageY) * 100) / barHeight;
        let next = (props.max - props.min) * (handleValue / 100) + props.min;
        if (props.step) {
            // From the old value in whole steps, toward the pointer, as PrimeVue snaps.
            const old = props.range ? pair()[handleIndex as number]! : single();
            const diff = next - old;
            if (diff < 0) next = old + Math.ceil(next / props.step - old / props.step) * props.step;
            else if (diff > 0) next = old + Math.floor(next / props.step - old / props.step) * props.step;
        } else next = Math.floor(next);
        updateModel(next);
    }

    function onDrag(event: MouseEvent | TouchEvent): void {
        if (dragging) setValue(event);
    }

    function onDragEnd(event: Event): void {
        if (!dragging) return;
        dragging = false;
        sliding.value = false;
        unbindDragListeners();
        emit('slideend', { originalEvent: event, value: value.value });
    }

    function bindDragListeners(): void {
        document.addEventListener('mousemove', onDrag);
        document.addEventListener('mouseup', onDragEnd);
    }

    function unbindDragListeners(): void {
        document.removeEventListener('mousemove', onDrag);
        document.removeEventListener('mouseup', onDragEnd);
    }

    onBeforeUnmount(unbindDragListeners);

    function onDragStart(event: MouseEvent | TouchEvent, index?: number): void {
        if (props.disabled) return;
        sliding.value = true;
        dragging = true;
        updateDomData();
        handleIndex = props.range && pair()[0] === props.max ? 0 : (index ?? null);
        (event.currentTarget as HTMLElement).focus();
    }

    function onMouseDown(event: MouseEvent, index?: number): void {
        if (props.disabled) return;
        bindDragListeners();
        onDragStart(event, index);
    }

    function onBarClick(event: MouseEvent): void {
        if (props.disabled) return;
        if ((event.target as HTMLElement).getAttribute('data-slot') === 'slider-handle') return;
        updateDomData();
        setValue(event);
    }

    function stepValue(index: number | undefined, dir: number, pageKey: boolean): void {
        let next: number;
        if (props.range) next = pair()[index!]! + dir * (props.step || 1);
        else if (props.step) next = single() + dir * props.step;
        else next = single() + dir * (pageKey ? 10 : 1);
        updateModel(next);
    }

    // PrimeVue's onKeyDown, reading event.code. It has no disabled check, so a disabled slider's focused handle still
    // moves in PrimeVue; here it does not.
    function onKeyDown(event: KeyboardEvent, index?: number): void {
        if (props.disabled) return;
        handleIndex = index ?? null;
        switch (event.code) {
            case 'ArrowDown':
            case 'ArrowLeft':
                stepValue(index, -1, false);
                break;
            case 'ArrowUp':
            case 'ArrowRight':
                stepValue(index, 1, false);
                break;
            case 'PageDown':
                stepValue(index, -1, true);
                break;
            case 'PageUp':
                stepValue(index, 1, true);
                break;
            case 'Home':
                updateModel(props.min);
                break;
            case 'End':
                updateModel(props.max);
                break;
            default:
                return;
        }
        event.preventDefault();
    }

    const handles = computed(() => {
        if (!props.range) return [{ index: undefined, style: at(handlePosition.value), now: dValue.value as number | string | null }];
        const current = dValue.value as number[] | null;
        return [
            { index: 0, style: at(rangeStartPosition.value), now: current ? current[0] : null },
            { index: 1, style: at(rangeEndPosition.value), now: current ? current[1] : null }
        ];
    });
</script>

<template>
    <div
        ref="root"
        :class="cn('relative rounded-full bg-muted', horizontal ? 'h-1 w-full' : 'min-h-[100px] w-1', props.disabled && 'pointer-events-none opacity-50', props.class)"
        data-slot="slider"
        :data-orientation="props.orientation"
        :data-sliding="sliding"
        @click="onBarClick"
    >
        <span :class="cn('absolute rounded-full bg-primary', horizontal ? 'top-0 h-full' : 'bottom-0 left-0 w-full')" :style="rangeStyle" data-slot="slider-range" />
        <span
            v-for="handle in handles"
            :key="handle.index ?? 'single'"
            :class="
                cn(
                    'absolute size-3 rounded-full border border-ring bg-white ring-ring/50 transition-[color,box-shadow] select-none hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden',
                    horizontal ? 'top-1/2 -ms-1.5 -mt-1.5' : 'start-1/2 -ms-1.5 -mb-1.5'
                )
            "
            :style="handle.style"
            :tabindex="props.tabindex"
            role="slider"
            :aria-valuemin="props.min"
            :aria-valuenow="typeof handle.now === 'number' ? handle.now : undefined"
            :aria-valuemax="props.max"
            :aria-labelledby="props.ariaLabelledby"
            :aria-label="props.ariaLabel"
            :aria-orientation="props.orientation"
            data-slot="slider-handle"
            @touchstart.passive="onDragStart($event, handle.index)"
            @touchmove.passive="onDrag"
            @touchend="onDragEnd"
            @mousedown="onMouseDown($event, handle.index)"
            @keydown="onKeyDown($event, handle.index)"
        />
    </div>
</template>
