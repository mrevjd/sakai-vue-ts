<script setup lang="ts">
    import { computed, inject, isVNode, onBeforeUnmount, onMounted, onUpdated, ref, useSlots, type VNode } from 'vue';
    import { type SplitterResizeEvent, SplitterPanelKey } from './context';
    import SplitterPanel from './SplitterPanel.vue';

    // A port of PrimeVue's Splitter. Panel sizes are flex-bases in percent less the gutters, with flex-grow sharing out
    // whatever they leave, so sizes need not total 100. A gutter drags with the mouse or touch, and its handle steps
    // `step` pixels every 40ms while an arrow key is held, as PrimeVue's does.
    const props = withDefaults(defineProps<{ layout?: 'horizontal' | 'vertical'; gutterSize?: number; stateKey?: string; stateStorage?: 'local' | 'session'; step?: number }>(), {
        layout: 'horizontal',
        gutterSize: 4,
        stateKey: undefined,
        stateStorage: 'session',
        step: 5
    });
    const emit = defineEmits<{ resizestart: [event: SplitterResizeEvent]; resize: [event: SplitterResizeEvent]; resizeend: [event: SplitterResizeEvent] }>();
    const slots = useSlots();

    const panelCtx = inject(SplitterPanelKey, undefined);
    panelCtx?.setNested(true);
    const nested = panelCtx !== undefined;

    const root = ref<HTMLElement | null>(null);
    const horizontal = computed(() => props.layout === 'horizontal');
    // aria-valuenow of every handle: PrimeVue shows the first panel's size, then whichever panel was last resized.
    const prevSize = ref<string | null>(null);
    const resizing = ref(false);
    const resizingGutter = ref<number | null>(null);

    // The SplitterPanel children, looking one level into fragments so a v-for of panels counts.
    const panels = computed(() => {
        const found: VNode[] = [];
        for (const child of slots.default?.() ?? []) {
            if (child.type === SplitterPanel) found.push(child);
            else if (Array.isArray(child.children)) for (const inner of child.children) if (isVNode(inner) && inner.type === SplitterPanel) found.push(inner);
        }
        return found;
    });

    function vnodeProp(panel: VNode | undefined, name: 'size' | 'minSize'): unknown {
        const vnodeProps = panel?.props;
        if (!vnodeProps) return null;
        const kebab = name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
        return Object.prototype.hasOwnProperty.call(vnodeProps, kebab) ? vnodeProps[kebab] : vnodeProps[name];
    }

    function panelSize(panel: VNode): number {
        const size = vnodeProp(panel, 'size');
        return size !== null && size !== undefined && size !== '' ? Number(size) : 100 / panels.value.length;
    }

    const basis = (size: number) => `calc(${size}% - ${(panels.value.length - 1) * props.gutterSize}px)`;
    const panelElements = () => [...(root.value?.children ?? [])].filter((child): child is HTMLElement => child.getAttribute('data-slot') === 'splitter-panel');

    // getWidth and getHeight from @primeuix/utils: the content box, without padding or border.
    function contentSize(el: HTMLElement): number {
        const style = getComputedStyle(el);
        const px = (value: string) => parseFloat(value) || 0;
        return horizontal.value
            ? el.offsetWidth - px(style.paddingLeft) - px(style.paddingRight) - px(style.borderLeftWidth) - px(style.borderRightWidth)
            : el.offsetHeight - px(style.paddingTop) - px(style.paddingBottom) - px(style.borderTopWidth) - px(style.borderBottomWidth);
    }

    // getOuterWidth and getOuterHeight with margins.
    function outerSize(el: HTMLElement): number {
        const style = getComputedStyle(el);
        const px = (value: string) => parseFloat(value) || 0;
        return horizontal.value ? el.offsetWidth + px(style.marginLeft) + px(style.marginRight) : el.offsetHeight + px(style.marginTop) + px(style.marginBottom);
    }

    let panelSizes: number[] = [];

    function storage(): Storage {
        if (props.stateStorage === 'local') return window.localStorage;
        if (props.stateStorage === 'session') return window.sessionStorage;
        throw new Error(`${props.stateStorage} is not a valid value for the state storage, supported values are "local" and "session".`);
    }

    const isStateful = () => props.stateKey != null;

    // Storage can be blocked (a SecurityError on access) or full (a quota error on write), and a stored value can be
    // corrupt or written for a different number of panels. PrimeVue lets each of these throw or lay out
    // calc(undefined%); here a failed save is reported and the resize still ends, and a failed restore is reported and
    // falls back to the declared sizes.
    function saveState(): void {
        try {
            storage().setItem(props.stateKey!, JSON.stringify(panelSizes));
        } catch (error) {
            console.warn(`Splitter: could not save the panel sizes under "${props.stateKey}".`, error);
        }
    }

    function readState(): number[] | null {
        const stored = storage().getItem(props.stateKey!);
        if (!stored) return null;
        const sizes: unknown = JSON.parse(stored);
        if (!Array.isArray(sizes) || sizes.length !== panels.value.length || !sizes.every((s) => typeof s === 'number' && Number.isFinite(s))) {
            throw new Error(`expected ${panels.value.length} numeric sizes, found ${stored}`);
        }
        return sizes as number[];
    }

    function restoreState(): boolean {
        let sizes: number[] | null;
        try {
            sizes = readState();
        } catch (error) {
            console.warn(`Splitter: ignoring the stored panel sizes under "${props.stateKey}".`, error);
            return false;
        }
        if (!sizes) return false;
        panelSizes = sizes;
        panelElements().forEach((el, i) => (el.style.flexBasis = basis(sizes[i]!)));
        return true;
    }

    function initializePanels(): void {
        if (!panels.value.length) return;
        if (isStateful() && restoreState()) return;
        const elements = panelElements();
        panelSizes = panels.value.map((panel, i) => {
            const size = panelSize(panel);
            if (elements[i]) elements[i].style.flexBasis = basis(size);
            return size;
        });
        prevSize.value = panelSizes[0]!.toFixed(4);
    }

    // Programmatic size changes re-run the initial layout, as PrimeVue's panelSizeConfig watcher does.
    let sizeConfig = '';
    function syncSizeConfig(): void {
        const next = panels.value.map(panelSize).join(',');
        if (next === sizeConfig) return;
        sizeConfig = next;
        initializePanels();
    }
    onMounted(syncSizeConfig);
    onUpdated(syncSizeConfig);

    // The drag in progress, as PrimeVue keeps it on the instance.
    let size = 0;
    let startPos = 0;
    let prevPanelElement: HTMLElement | null = null;
    let nextPanelElement: HTMLElement | null = null;
    let prevPanelSize = 0;
    let nextPanelSize = 0;
    let prevPanelIndex = -1;

    const minSizeOf = (index: number) => Number(vnodeProp(panels.value[index], 'minSize')) || 0;

    function onResizeStart(event: Event, gutter: HTMLElement, index: number, pointer?: { pageX: number; pageY: number }): void {
        size = root.value ? contentSize(root.value) : 0;
        if (pointer) startPos = horizontal.value ? pointer.pageX : pointer.pageY;
        prevPanelElement = gutter.previousElementSibling as HTMLElement;
        nextPanelElement = gutter.nextElementSibling as HTMLElement;
        // The keyboard steps in pixels, so it keeps pixel sizes; a drag works in percent of the container.
        prevPanelSize = pointer ? (100 * outerSize(prevPanelElement)) / size : outerSize(prevPanelElement);
        nextPanelSize = pointer ? (100 * outerSize(nextPanelElement)) / size : outerSize(nextPanelElement);
        prevPanelIndex = index;
        emit('resizestart', { originalEvent: event, sizes: panelSizes });
        resizingGutter.value = index;
        resizing.value = true;
    }

    function validateResize(newPrev: number, newNext: number): boolean {
        if (newPrev > 100 || newPrev < 0 || newNext > 100 || newNext < 0) return false;
        return minSizeOf(prevPanelIndex) <= newPrev && minSizeOf(prevPanelIndex + 1) <= newNext;
    }

    function onResize(event: Event, move: { step: number } | { pageX: number; pageY: number }): void {
        if (!prevPanelElement || !nextPanelElement) return;
        let newPrev: number;
        let newNext: number;
        if ('step' in move) {
            // A vertical step is negated, so ArrowDown (negative) grows the upper panel.
            const delta = horizontal.value ? move.step : -move.step;
            newPrev = (100 * (prevPanelSize + delta)) / size;
            newNext = (100 * (nextPanelSize - delta)) / size;
        } else {
            let newPos: number;
            if (horizontal.value) newPos = root.value && getComputedStyle(root.value).direction === 'rtl' ? ((startPos - move.pageX) * 100) / size : ((move.pageX - startPos) * 100) / size;
            else newPos = ((move.pageY - startPos) * 100) / size;
            newPrev = prevPanelSize + newPos;
            newNext = nextPanelSize - newPos;
        }
        if (!validateResize(newPrev, newNext)) {
            const prevMin = minSizeOf(prevPanelIndex);
            const nextMin = minSizeOf(prevPanelIndex + 1);
            newPrev = Math.min(Math.max(prevMin, newPrev), 100 - nextMin);
            newNext = Math.min(Math.max(nextMin, newNext), 100 - prevMin);
        }
        prevPanelElement.style.flexBasis = basis(newPrev);
        nextPanelElement.style.flexBasis = basis(newNext);
        panelSizes[prevPanelIndex] = newPrev;
        panelSizes[prevPanelIndex + 1] = newNext;
        prevSize.value = newPrev.toFixed(4);
        emit('resize', { originalEvent: event, sizes: panelSizes });
    }

    function clear(): void {
        size = 0;
        startPos = 0;
        prevPanelElement = null;
        nextPanelElement = null;
        prevPanelSize = 0;
        nextPanelSize = 0;
        prevPanelIndex = -1;
    }

    // The resizing state is dropped even if a resizeend listener throws, so the splitter never stays mid-resize.
    function onResizeEnd(event?: Event): void {
        try {
            if (isStateful()) saveState();
            emit('resizeend', { originalEvent: event, sizes: panelSizes });
        } finally {
            resizingGutter.value = null;
            resizing.value = false;
            clear();
        }
    }

    // Keyboard: nothing moves on the keydown itself; a 40ms interval steps until any keyup on the handle.
    let timer: ReturnType<typeof setInterval> | null = null;

    function setTimer(event: KeyboardEvent, gutter: HTMLElement, index: number, step: number): void {
        if (timer) return;
        timer = setInterval(() => {
            onResizeStart(event, gutter, index);
            onResize(event, { step });
        }, 40);
    }

    function clearTimer(): void {
        if (timer) clearInterval(timer);
        timer = null;
    }

    function onGutterKeyDown(event: KeyboardEvent, index: number): void {
        // The interval outlives this dispatch, after which currentTarget is gone, so the gutter is taken now.
        const gutter = (event.currentTarget as HTMLElement).parentElement!;
        const steps: Record<string, [axis: 'horizontal' | 'vertical', sign: number]> = { ArrowLeft: ['horizontal', -1], ArrowRight: ['horizontal', 1], ArrowDown: ['vertical', -1], ArrowUp: ['vertical', 1] };
        const entry = steps[event.code];
        if (!entry) return;
        if (props.layout === entry[0]) setTimer(event, gutter, index, props.step * entry[1]);
        event.preventDefault();
    }

    function onGutterKeyUp(): void {
        clearTimer();
        onResizeEnd();
    }

    function onMouseMove(event: MouseEvent): void {
        onResize(event, event);
    }

    function onMouseUp(event: MouseEvent): void {
        try {
            onResizeEnd(event);
        } finally {
            unbindMouseListeners();
        }
    }

    function unbindMouseListeners(): void {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    }

    function onGutterMouseDown(event: MouseEvent, index: number): void {
        onResizeStart(event, event.currentTarget as HTMLElement, index, event);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    const firstTouch = (event: TouchEvent) => event.changedTouches[0]!;

    // PrimeVue also runs onResize from the gutter's own touchmove with the TouchEvent itself, which has no pageX, so
    // it emits a resize with NaN sizes before the document listener applies the real one; only the latter is kept.
    function onTouchMove(event: TouchEvent): void {
        onResize(event, firstTouch(event));
    }

    function onTouchEnd(event: TouchEvent): void {
        try {
            onResizeEnd(event);
        } finally {
            unbindTouchListeners();
        }
    }

    function unbindTouchListeners(): void {
        document.removeEventListener('touchmove', onTouchMove);
        document.removeEventListener('touchend', onTouchEnd);
    }

    function onGutterTouchStart(event: TouchEvent, index: number): void {
        onResizeStart(event, event.currentTarget as HTMLElement, index, firstTouch(event));
        document.addEventListener('touchmove', onTouchMove);
        document.addEventListener('touchend', onTouchEnd);
        event.preventDefault();
    }

    // Only the gutter's own listener can stop the page scrolling: Chrome makes document-level touchmove listeners passive.
    function onGutterTouchMove(event: TouchEvent): void {
        event.preventDefault();
    }

    function onGutterTouchEnd(event: TouchEvent): void {
        onTouchEnd(event);
        event.preventDefault();
    }

    // PrimeVue leaves a held key's interval running after unmount; it is cleared here, with the touch listeners.
    onBeforeUnmount(() => {
        clearTimer();
        clear();
        unbindMouseListeners();
        unbindTouchListeners();
        panelCtx?.setNested(false);
    });

    function resetState(): void {
        initializePanels();
    }

    defineExpose({ resetState });

    const gutterStyle = computed(() => (horizontal.value ? { width: `${props.gutterSize}px` } : { height: `${props.gutterSize}px` }));
</script>

<template>
    <div
        ref="root"
        :class="['flex flex-nowrap rounded-lg border border-border', !horizontal && 'flex-col', nested && 'min-h-0 min-w-0 grow border-0', resizing && ['select-none', horizontal ? 'cursor-col-resize' : 'cursor-row-resize']]"
        data-slot="splitter"
        :data-layout="props.layout"
        :data-nested="nested || undefined"
        :data-resizing="resizing || undefined"
    >
        <template v-for="(panel, i) in panels" :key="i">
            <component :is="panel" tabindex="-1" />
            <div
                v-if="i !== panels.length - 1"
                :class="['z-1 flex shrink-0 grow-0 items-center justify-center bg-border', horizontal ? 'cursor-col-resize' : 'cursor-row-resize']"
                tabindex="-1"
                data-slot="splitter-gutter"
                :data-resizing="resizingGutter === i || undefined"
                @mousedown="onGutterMouseDown($event, i)"
                @touchstart="onGutterTouchStart($event, i)"
                @touchmove="onGutterTouchMove($event)"
                @touchend="onGutterTouchEnd($event)"
            >
                <div
                    :class="['rounded-md bg-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/50', horizontal ? 'h-6 w-full' : 'h-full w-6']"
                    role="separator"
                    tabindex="0"
                    :style="gutterStyle"
                    :aria-orientation="props.layout"
                    :aria-valuenow="prevSize ?? undefined"
                    data-slot="splitter-handle"
                    @keyup="onGutterKeyUp"
                    @keydown="onGutterKeyDown($event, i)"
                />
            </div>
        </template>
    </div>
</template>
