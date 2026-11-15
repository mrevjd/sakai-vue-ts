<script setup lang="ts">
    import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
    import { useEditableHolder } from '@/composables/useEditableHolder';
    import { useHideOnScrollOrResize } from '@/composables/useHideOnScrollOrResize';
    import { cn } from '@/lib/utils';
    import { hexToHsb, hsbToHex, hsbToRgb, rgbToHsb, validateHSB, type HSB, type RGB } from '@/utils/color';
    import { absolutePosition, OVERLAY_Z_INDEX, relativePosition, ZIndex } from '@/utils/overlay';

    // PrimeVue's ColorPicker (primevue/colorpicker 4.5.5): a readonly preview field painted in the colour, opening a
    // panel with a 150px saturation and brightness square and a 150px hue bar, or that panel in place when inline.
    // In hex format the model is six hex digits without a leading hash; a hash in a given value is ignored.
    type ColorValue = string | RGB | HSB | null;

    const props = withDefaults(
        defineProps<{
            modelValue?: ColorValue;
            defaultValue?: ColorValue;
            defaultColor?: string;
            inline?: boolean;
            format?: 'hex' | 'rgb' | 'hsb';
            tabindex?: string;
            autoZIndex?: boolean;
            baseZIndex?: number;
            appendTo?: string | HTMLElement;
            inputId?: string;
            panelClass?: string;
            overlayClass?: string;
            name?: string;
            invalid?: boolean;
            disabled?: boolean;
            class?: string;
        }>(),
        { defaultColor: 'ff0000', format: 'hex', autoZIndex: true, baseZIndex: 0, appendTo: 'body' }
    );

    const emit = defineEmits<{
        'update:modelValue': [value: ColorValue];
        'value-change': [value: ColorValue];
        change: [event: { event: Event; value: ColorValue }];
        show: [];
        hide: [];
    }>();

    const { writeValue } = useEditableHolder<ColorValue>(
        () => props.modelValue,
        () => props.defaultValue,
        (value) => emit('update:modelValue', value),
        (value) => emit('value-change', value)
    );

    const container = ref<HTMLElement | null>(null);
    const input = ref<HTMLInputElement | null>(null);
    const picker = ref<HTMLElement | null>(null);
    const colorSelector = ref<HTMLElement | null>(null);
    const hueView = ref<HTMLElement | null>(null);
    const overlayVisible = ref(false);
    const dragging = ref(false);

    // The painted parts, which PrimeVue writes straight to the elements' styles at fixed moments (updateUI on a model
    // change it did not make, and on opening; only the touched parts while picking), so they follow those moments.
    const previewColor = ref('');
    const selectorColor = ref('');
    const handleLeft = ref('');
    const handleTop = ref('');
    const hueTop = ref('');

    // A grey or black has no hue of its own, so the last hue is kept for it (null, read as 0, until there is one).
    let localHue: number | null = null;
    let hsbValue: HSB = { h: 0, s: 0, b: 0 };
    let selfUpdate = false;
    let colorDragging = false;
    let hueDragging = false;

    function toHSB(value: ColorValue | undefined): HSB {
        let hsb: HSB;
        if (value) {
            if (props.format === 'rgb') hsb = rgbToHsb(value as RGB);
            else if (props.format === 'hsb') hsb = { ...(value as HSB) };
            else hsb = hexToHsb(value as string);
        } else hsb = hexToHsb(props.defaultColor);
        if (hsb.s === 0 || hsb.b === 0) hsb.h = localHue ?? 0;
        else localHue = hsb.h;
        return hsb;
    }

    const updateColorSelector = () => (selectorColor.value = `#${hsbToHex(validateHSB({ h: hsbValue.h, s: 100, b: 100 }))}`);
    const updateHue = () => (hueTop.value = `${Math.floor(150 - (150 * hsbValue.h) / 360)}px`);
    const updateInput = () => (previewColor.value = `#${hsbToHex(hsbValue)}`);

    function updateColorHandle(): void {
        handleLeft.value = `${Math.floor((150 * hsbValue.s) / 100)}px`;
        handleTop.value = `${Math.floor((150 * (100 - hsbValue.b)) / 100)}px`;
    }

    function updateUI(): void {
        updateHue();
        updateColorHandle();
        updateInput();
        updateColorSelector();
    }

    watch(
        () => props.modelValue,
        (value) => {
            hsbValue = toHSB(value);
            if (selfUpdate) selfUpdate = false;
            else updateUI();
        },
        { immediate: true, deep: true }
    );

    function updateModel(event: Event): void {
        const value = props.format === 'rgb' ? hsbToRgb(hsbValue) : props.format === 'hsb' ? hsbValue : hsbToHex(hsbValue);
        writeValue(value);
        emit('change', { event, value });
    }

    function pagePoint(event: MouseEvent | TouchEvent): { x: number; y: number } {
        const point = 'changedTouches' in event ? event.changedTouches[0]! : event;
        return { x: point.pageX, y: point.pageY };
    }

    const scrollTop = () => window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const clamp150 = (offset: number) => Math.max(0, Math.min(150, offset));

    // PrimeVue adds document.body.scrollLeft to the square's left edge, which stays 0 while the page itself scrolls
    // sideways, so the picked saturation drifts by the scroll; the page's own horizontal scroll is used here.
    function pickColor(event: MouseEvent | TouchEvent): void {
        const rect = colorSelector.value!.getBoundingClientRect();
        const { x, y } = pagePoint(event);
        const saturation = Math.floor((100 * clamp150(x - (rect.left + window.scrollX))) / 150);
        const brightness = Math.floor((100 * (150 - clamp150(y - (rect.top + scrollTop())))) / 150);
        hsbValue = validateHSB({ h: localHue ?? 0, s: saturation, b: brightness });
        selfUpdate = true;
        updateColorHandle();
        updateInput();
        updateModel(event);
    }

    function pickHue(event: MouseEvent | TouchEvent): void {
        const top = hueView.value!.getBoundingClientRect().top + scrollTop();
        localHue = Math.floor((360 * (150 - clamp150(pagePoint(event).y - top))) / 150);
        hsbValue = validateHSB({ h: localHue, s: hsbValue.s, b: hsbValue.b });
        selfUpdate = true;
        updateColorSelector();
        updateHue();
        updateModel(event);
        updateInput();
    }

    function onDrag(event: MouseEvent | TouchEvent): void {
        if (colorDragging) {
            pickColor(event);
            event.preventDefault();
        }
        if (hueDragging) {
            pickHue(event);
            event.preventDefault();
        }
    }

    function onDragEnd(): void {
        colorDragging = false;
        hueDragging = false;
        dragging.value = false;
        unbindDragListeners();
    }

    function bindDragListeners(): void {
        document.addEventListener('mousemove', onDrag);
        document.addEventListener('mouseup', onDragEnd);
    }

    function unbindDragListeners(): void {
        document.removeEventListener('mousemove', onDrag);
        document.removeEventListener('mouseup', onDragEnd);
    }

    function onColorDragStart(event: MouseEvent | TouchEvent): void {
        if (props.disabled) return;
        colorDragging = true;
        pickColor(event);
        dragging.value = true;
        event.preventDefault();
    }

    function onHueDragStart(event: MouseEvent | TouchEvent): void {
        if (props.disabled) return;
        hueDragging = true;
        pickHue(event);
        dragging.value = true;
        event.preventDefault();
    }

    function onColorMousedown(event: MouseEvent): void {
        if (props.disabled) return;
        bindDragListeners();
        onColorDragStart(event);
    }

    function onHueMousedown(event: MouseEvent): void {
        if (props.disabled) return;
        bindDragListeners();
        onHueDragStart(event);
    }

    function hide(): void {
        overlayVisible.value = false;
    }

    function onInputClick(): void {
        if (props.disabled) return;
        overlayVisible.value = !overlayVisible.value;
    }

    function onInputKeydown(event: KeyboardEvent): void {
        switch (event.code) {
            case 'Space':
                overlayVisible.value = !overlayVisible.value;
                event.preventDefault();
                break;
            case 'Escape':
            case 'Tab':
                hide();
                break;
        }
    }

    function onOutsideClick(event: MouseEvent): void {
        const target = event.target as Node;
        if (overlayVisible.value && picker.value && !picker.value.contains(target) && input.value !== target) hide();
    }

    // PrimeVue's ConnectedOverlayScrollHandler on the root and its resize listener, bound while the panel is open.
    useHideOnScrollOrResize(container, () => !props.inline && overlayVisible.value, hide);

    // PrimeVue's onOverlayEnter and onOverlayLeave, run once the panel is in or out of the DOM.
    let overlay: HTMLElement | null = null;
    watch(
        overlayVisible,
        (visible) => {
            if (visible && picker.value && input.value) {
                overlay = picker.value;
                updateUI();
                if (props.appendTo === 'self') relativePosition(overlay, input.value);
                else absolutePosition(overlay, input.value);
                document.addEventListener('click', onOutsideClick, true);
                if (props.autoZIndex) ZIndex.set('overlay', overlay, props.baseZIndex || OVERLAY_Z_INDEX);
                emit('show');
            } else if (!visible) {
                // A drag the closing cut short ends with it: PrimeVue keeps it going, and its next mousemove reads the
                // gone square and throws until the button comes up.
                if (colorDragging || hueDragging) onDragEnd();
                document.removeEventListener('click', onOutsideClick, true);
                emit('hide');
                if (props.autoZIndex) ZIndex.clear(overlay);
                overlay = null;
            }
        },
        { flush: 'post' }
    );

    onMounted(updateUI);

    onBeforeUnmount(() => {
        document.removeEventListener('click', onOutsideClick, true);
        unbindDragListeners();
        if (props.autoZIndex) ZIndex.clear(overlay);
    });

    const colorBackground = 'linear-gradient(to top, #000 0%, rgba(0, 0, 0, 0) 100%), linear-gradient(to right, #fff 0%, rgba(255, 255, 255, 0) 100%)';
    const hueBackground = 'linear-gradient(0deg, red 0, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, red)';
</script>

<template>
    <div ref="container" :class="cn('relative inline-block', dragging && 'cursor-pointer', props.class)" data-slot="color-picker" :data-inline="props.inline || undefined" :data-dragging="dragging || undefined">
        <input
            v-if="!props.inline"
            :id="props.inputId"
            ref="input"
            type="text"
            readonly
            :tabindex="props.tabindex"
            :disabled="props.disabled"
            :style="{ backgroundColor: previewColor }"
            :class="cn('block size-6 cursor-pointer rounded-md border-0 p-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50', props.disabled && 'cursor-default opacity-60')"
            data-slot="color-picker-preview"
            @click="onInputClick"
            @keydown="onInputKeydown"
        />
        <!-- PrimeVue's Portal: the panel moves to appendTo ('body' by default); 'self' and inline keep it in place. -->
        <Teleport :to="props.appendTo === 'self' ? 'body' : props.appendTo" :disabled="props.inline || props.appendTo === 'self'">
            <div
                v-if="props.inline || overlayVisible"
                ref="picker"
                :class="
                    cn(
                        'h-[166px] w-[193px] rounded-md border border-border bg-popover',
                        props.inline ? 'static' : 'absolute top-0 left-0 shadow-md',
                        props.disabled && 'pointer-events-none opacity-60',
                        props.invalid && 'border-destructive',
                        props.panelClass,
                        props.overlayClass
                    )
                "
                data-slot="color-picker-panel"
            >
                <div class="relative">
                    <div
                        ref="colorSelector"
                        class="absolute top-2 left-2 size-[150px]"
                        :style="{ backgroundColor: selectorColor }"
                        data-slot="color-picker-selector"
                        @mousedown="onColorMousedown"
                        @touchstart="onColorDragStart"
                        @touchmove="onDrag"
                        @touchend="onDragEnd"
                    >
                        <div class="size-full" :style="{ background: colorBackground }">
                            <div class="absolute -mt-[5px] -ml-[5px] size-2.5 cursor-pointer rounded-full border border-white opacity-85" :style="{ left: handleLeft, top: handleTop }" data-slot="color-picker-color-handle" />
                        </div>
                    </div>
                    <div
                        ref="hueView"
                        class="absolute top-2 left-[167px] h-[150px] w-[17px] opacity-85"
                        :style="{ background: hueBackground }"
                        data-slot="color-picker-hue"
                        @mousedown="onHueMousedown"
                        @touchstart="onHueDragStart"
                        @touchmove="onDrag"
                        @touchend="onDragEnd"
                    >
                        <div class="absolute left-0 -mt-[5px] -ml-0.5 h-2.5 w-[21px] cursor-pointer border-2 border-white opacity-85" :style="{ top: hueTop }" data-slot="color-picker-hue-handle" />
                    </div>
                </div>
            </div>
        </Teleport>
    </div>
</template>
