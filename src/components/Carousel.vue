<script setup lang="ts" generic="T">
    import { useWindowSize } from '@vueuse/core';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { IconAngleDown, IconAngleLeft, IconAngleRight, IconAngleUp } from '@/components/icons';
    import { cn } from '@/lib/utils';

    // PrimeVue's Carousel (4.5.5, non-circular): the item list is translated a page of numScroll items at a time and
    // every item stays in the DOM, as PrimeVue renders them, so a card's state survives paging.
    export interface CarouselResponsiveOption {
        breakpoint: string;
        numVisible: number;
        numScroll: number;
    }

    const props = withDefaults(
        defineProps<{
            value?: T[] | null;
            numVisible?: number;
            numScroll?: number;
            responsiveOptions?: CarouselResponsiveOption[];
            orientation?: 'horizontal' | 'vertical';
            verticalViewPortHeight?: string;
            contentClass?: string;
            containerClass?: string;
            indicatorsContentClass?: string;
            showNavigators?: boolean;
            showIndicators?: boolean;
        }>(),
        {
            value: null,
            numVisible: 1,
            numScroll: 1,
            responsiveOptions: undefined,
            orientation: 'horizontal',
            verticalViewPortHeight: '300px',
            contentClass: undefined,
            containerClass: undefined,
            indicatorsContentClass: undefined,
            showNavigators: true,
            showIndicators: true
        }
    );

    defineSlots<{
        item?(props: { data: T; index: number }): unknown;
        header?(): unknown;
        footer?(): unknown;
        empty?(): unknown;
        previcon?(): unknown;
        nexticon?(): unknown;
    }>();

    const page = defineModel<number>('page', { default: 0 });

    const vertical = computed(() => props.orientation === 'vertical');
    const length = computed(() => props.value?.length ?? 0);
    const empty = computed(() => length.value === 0);

    // PrimeVue's calculatePosition: the smallest max-width breakpoint at or above window.innerWidth wins. PrimeVue
    // walks the options in the order given for the page maths but sorts them for its media queries; sorting for both
    // keeps the two from disagreeing when the options are not passed widest first.
    const { width } = useWindowSize();
    const sortedOptions = computed(() => [...(props.responsiveOptions ?? [])].sort((a, b) => parseInt(b.breakpoint, 10) - parseInt(a.breakpoint, 10)));
    const matched = computed(() => {
        let match: { numVisible: number; numScroll: number } = { numVisible: props.numVisible, numScroll: props.numScroll };
        for (const option of sortedOptions.value) if (parseInt(option.breakpoint, 10) >= width.value) match = option;
        return match;
    });
    const visible = computed(() => matched.value.numVisible);
    const scroll = computed(() => matched.value.numScroll);

    const totalIndicators = computed(() => (length.value ? Math.max(Math.ceil((length.value - visible.value) / scroll.value) + 1, 0) : 0));
    // Items left over after the last full page: the last page moves by these rather than by numScroll.
    const remainingItems = computed(() => (length.value - visible.value) % scroll.value);
    const currentPage = computed(() => Math.max(0, Math.min(page.value, totalIndicators.value - 1)));

    // PrimeVue's totalShiftedItems, in items: a full numScroll per page, the last page short by the remainder.
    const shiftedItems = computed(() => {
        let shift = currentPage.value * scroll.value * -1;
        if (currentPage.value === totalIndicators.value - 1 && remainingItems.value > 0) shift += -1 * remainingItems.value + scroll.value;
        return shift;
    });
    const firstIndex = computed(() => shiftedItems.value * -1);
    const lastIndex = computed(() => firstIndex.value + visible.value - 1);
    const isActive = (index: number) => firstIndex.value <= index && lastIndex.value >= index;

    const transform = computed(() => {
        const offset = `${shiftedItems.value * (100 / visible.value)}%`;
        return vertical.value ? `translate3d(0, ${offset}, 0)` : `translate3d(${offset}, 0, 0)`;
    });

    // PrimeVue sets the transition when it steps and clears it, hiding the off-page items, on transitionend. It only
    // starts hiding them after the first slide, so until then Tab reaches the buttons in off-page cards and the
    // browser scrolls the clipped viewport to show them, out of step with the transform: hidden from the start here.
    const sliding = ref(false);
    let lastSetPage = page.value;
    // The indicator holding the tab stop after an arrow key; null while it follows the current page.
    const focusedIndicator = ref<number | null>(null);

    function goTo(next: number): void {
        sliding.value = true;
        lastSetPage = next;
        page.value = next;
    }

    // A page set from outside (the v-model) slides too, as PrimeVue's page watcher steps to it.
    watch(page, (next) => {
        if (next !== lastSetPage) sliding.value = true;
        lastSetPage = next;
        focusedIndicator.value = null;
    });

    // PrimeVue's calculatePosition maps the page across a numScroll change so the first shown item stays near the
    // start, without a slide, and its updated hook clamps a page past the end; both report the new page.
    watch(scroll, (next, previous) => {
        const mapped = Math.trunc((page.value * previous) / next);
        lastSetPage = mapped;
        page.value = mapped;
    });
    watch(totalIndicators, (total) => {
        if (total !== 0 && page.value >= total) {
            lastSetPage = total - 1;
            page.value = total - 1;
        }
    });

    function onTransitionEnd(event: TransitionEvent): void {
        // PrimeVue ends the slide on any transitionend, so a card's own hover transition finishing mid-slide hid the
        // outgoing items early; only the list's transform ends it here.
        if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
        sliding.value = false;
    }

    const backwardIsDisabled = computed(() => !!props.value && currentPage.value === 0);
    const forwardIsDisabled = computed(() => !!props.value && (currentPage.value === totalIndicators.value - 1 || totalIndicators.value === 0));

    function navBackward(event?: Event): void {
        if (currentPage.value !== 0) goTo(currentPage.value - 1);
        if (event?.cancelable) event.preventDefault();
    }

    function navForward(event?: Event): void {
        if (currentPage.value < totalIndicators.value - 1) goTo(currentPage.value + 1);
        if (event?.cancelable) event.preventDefault();
    }

    function onIndicatorClick(index: number): void {
        if (index !== currentPage.value) goTo(index);
    }

    // Touch swipe only, as PrimeVue: no mouse drag and no keyboard on the viewport.
    const SWIPE_THRESHOLD = 20;
    let startPos = { x: 0, y: 0 };

    function onTouchStart(event: TouchEvent): void {
        const touch = event.changedTouches[0];
        if (touch) startPos = { x: touch.pageX, y: touch.pageY };
    }

    function touchDiff(event: TouchEvent): number {
        const touch = event.changedTouches[0];
        if (!touch) return 0;
        return vertical.value ? touch.pageY - startPos.y : touch.pageX - startPos.x;
    }

    function onTouchMove(event: TouchEvent): void {
        if (Math.abs(touchDiff(event)) > SWIPE_THRESHOLD && event.cancelable) event.preventDefault();
    }

    function onTouchEnd(event: TouchEvent): void {
        const diff = touchDiff(event);
        if (Math.abs(diff) <= SWIPE_THRESHOLD) return;
        if (diff < 0) navForward(event);
        else navBackward(event);
    }

    // The indicators are one tab stop: the arrows, Home and End move it without paging, Enter and Space click the
    // native button, and Tab hands it back to the current page's indicator as focus leaves.
    const indicatorList = ref<HTMLUListElement | null>(null);
    const tabStop = computed(() => focusedIndicator.value ?? currentPage.value);

    function moveIndicatorFocus(index: number): void {
        focusedIndicator.value = index;
        indicatorList.value?.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
    }

    function onIndicatorKeydown(event: KeyboardEvent): void {
        const last = totalIndicators.value - 1;
        switch (event.code) {
            case 'ArrowRight':
                moveIndicatorFocus(Math.min(tabStop.value + 1, last));
                break;
            case 'ArrowLeft':
                moveIndicatorFocus(Math.max(tabStop.value - 1, 0));
                break;
            case 'Home':
                moveIndicatorFocus(0);
                event.preventDefault();
                break;
            case 'End':
                moveIndicatorFocus(last);
                event.preventDefault();
                break;
            case 'ArrowUp':
            case 'ArrowDown':
            case 'PageUp':
            case 'PageDown':
                event.preventDefault();
                break;
            case 'Tab':
                focusedIndicator.value = null;
                break;
        }
    }
</script>

<template>
    <div role="region" class="flex flex-col" data-slot="carousel" :data-orientation="props.orientation">
        <div v-if="$slots.header" data-slot="carousel-header"><slot name="header" /></div>
        <div v-if="!empty" :class="cn('flex flex-col overflow-auto', props.containerClass)" data-slot="carousel-content-container">
            <div :class="cn('flex gap-1', vertical ? 'flex-col' : 'flex-row', props.contentClass)" aria-live="off" data-slot="carousel-content">
                <Button v-if="props.showNavigators" variant="ghost" size="icon" class="shrink-0 self-center rounded-full" :disabled="backwardIsDisabled" aria-label="Previous Page" @click="navBackward">
                    <slot name="previcon">
                        <IconAngleUp v-if="vertical" />
                        <IconAngleLeft v-else />
                    </slot>
                </Button>
                <div class="w-full overflow-hidden" :style="{ height: vertical ? props.verticalViewPortHeight : 'auto' }" data-slot="carousel-viewport" @touchstart="onTouchStart" @touchmove="onTouchMove" @touchend="onTouchEnd">
                    <div :class="cn('flex', vertical ? 'h-full flex-col' : 'flex-row')" :style="{ transform, transition: sliding ? 'transform 500ms ease 0s' : '' }" data-slot="carousel-item-list" @transitionend="onTransitionEnd">
                        <div
                            v-for="(item, index) in props.value ?? []"
                            :key="index"
                            role="group"
                            :aria-hidden="isActive(index) ? undefined : true"
                            :aria-label="String(index)"
                            aria-roledescription="Slide"
                            :class="cn(!sliding && !isActive(index) && 'invisible')"
                            :style="{ flex: `1 0 ${100 / visible}%` }"
                            :data-active="isActive(index) || undefined"
                            data-slot="carousel-item"
                        >
                            <slot name="item" :data="item" :index="index" />
                        </div>
                    </div>
                </div>
                <Button v-if="props.showNavigators" variant="ghost" size="icon" class="shrink-0 self-center rounded-full" :disabled="forwardIsDisabled" aria-label="Next Page" @click="navForward">
                    <slot name="nexticon">
                        <IconAngleDown v-if="vertical" />
                        <IconAngleRight v-else />
                    </slot>
                </Button>
            </div>
            <ul v-if="props.showIndicators" ref="indicatorList" :class="cn('m-0 flex list-none flex-row flex-wrap justify-center gap-2 p-4', props.indicatorsContentClass)" data-slot="carousel-indicators" @keydown="onIndicatorKeydown">
                <li v-for="(_, index) in totalIndicators" :key="index" :data-active="currentPage === index || undefined" data-slot="carousel-indicator">
                    <button
                        type="button"
                        :class="cn('block h-2 w-8 rounded-sm bg-muted transition-colors hover:bg-muted-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none', currentPage === index && 'bg-primary hover:bg-primary')"
                        :tabindex="tabStop === index ? 0 : -1"
                        :aria-label="`Page ${index + 1}`"
                        :aria-current="currentPage === index ? 'page' : undefined"
                        @click="onIndicatorClick(index)"
                    />
                </li>
            </ul>
        </div>
        <slot v-else name="empty">No available options</slot>
        <div v-if="$slots.footer" data-slot="carousel-footer"><slot name="footer" /></div>
    </div>
</template>
