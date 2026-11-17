<script setup lang="ts">
    import { useWindowSize } from '@vueuse/core';
    import { computed, ref, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { IconAngleLeft, IconAngleRight } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import type { GalleriaItem, GalleriaResponsiveOption } from './types';

    // PrimeVue's GalleriaThumbnails (4.5.5, horizontal): a strip translated so the active thumbnail sits at the median
    // slot, a single roving tab stop, Previous and Next that change the active item, and touch swipe.
    const props = defineProps<{
        value: GalleriaItem[];
        numVisible: number;
        responsiveOptions?: GalleriaResponsiveOption[];
        circular: boolean;
        showThumbnailNavigators: boolean;
        containerId: string;
    }>();

    defineSlots<{
        thumbnail?(props: { item: GalleriaItem; index: number }): unknown;
    }>();

    const activeIndex = defineModel<number>('activeIndex', { required: true });

    const length = computed(() => props.value.length);

    // PrimeVue sorts the options widest first and the last one at or above window.innerWidth wins.
    const { width } = useWindowSize();
    const visible = computed(() => {
        const sorted = [...(props.responsiveOptions ?? [])].sort((a, b) => parseInt(b.breakpoint, 10) - parseInt(a.breakpoint, 10));
        let match = props.numVisible;
        for (const option of sorted) if (parseInt(option.breakpoint, 10) >= width.value) match = option.numVisible;
        return Math.max(1, match);
    });

    function medianIndex(): number {
        const index = Math.floor(visible.value / 2);
        return visible.value % 2 ? index : index - 1;
    }

    // PrimeVue's updated hook, as a function of the active index: the strip keeps the active thumbnail at the median
    // slot, pinned at either end. PrimeVue only runs it once the index or the slot count changes, so an initial
    // activeIndex past the median left the active thumbnail out of view; and with fewer thumbnails than slots its
    // last-slots branch shifted the strip right, past its start. Neither is copied.
    const shiftedItems = computed(() => {
        const active = activeIndex.value;
        const median = medianIndex();
        let shift: number;
        if (active <= median) shift = 0;
        else if (length.value - visible.value + median < active) shift = visible.value - length.value;
        else if (length.value - visible.value < active && visible.value % 2 === 0) shift = active * -1 + median + 1;
        else shift = active * -1 + median;
        return Math.min(0, shift);
    });
    const isInView = (index: number) => shiftedItems.value * -1 <= index && shiftedItems.value * -1 + visible.value - 1 >= index;
    const transform = computed(() => `translate3d(${shiftedItems.value * (100 / visible.value)}%, 0, 0)`);

    // PrimeVue animates a change of active item and clears the transition on the strip's own transform transitionend.
    const sliding = ref(false);
    const viewport = ref<HTMLElement | null>(null);
    // The thumbnail holding the tab stop after an arrow key; null while it follows the active thumbnail.
    const focusedIndex = ref<number | null>(null);

    watch(activeIndex, () => {
        sliding.value = true;
        focusedIndex.value = null;
        // Focusing a thumbnail outside the window scrolls this clipped viewport, which PrimeVue then left scrolled
        // on top of its transform, so the strip settled one window off. A change of item puts the scroll back.
        if (viewport.value) {
            viewport.value.scrollLeft = 0;
            viewport.value.scrollTop = 0;
        }
    });

    function onTransitionEnd(event: TransitionEvent): void {
        if (event.target === event.currentTarget && event.propertyName === 'transform') sliding.value = false;
    }

    const isNavBackwardDisabled = computed(() => (!props.circular && activeIndex.value === 0) || length.value <= visible.value);
    const isNavForwardDisabled = computed(() => (!props.circular && activeIndex.value === length.value - 1) || length.value <= visible.value);

    function navBackward(event: Event): void {
        const previous = activeIndex.value !== 0 ? activeIndex.value - 1 : 0;
        activeIndex.value = props.circular && activeIndex.value === 0 ? length.value - 1 : previous;
        if (event.cancelable) event.preventDefault();
    }

    function navForward(event: Event): void {
        const next = activeIndex.value === length.value - 1 ? length.value - 1 : activeIndex.value + 1;
        activeIndex.value = props.circular && activeIndex.value === length.value - 1 ? 0 : next;
        if (event.cancelable) event.preventDefault();
    }

    function onItemClick(index: number): void {
        if (index !== activeIndex.value) activeIndex.value = index;
    }

    // One tab stop on the active thumbnail. The arrows, Home and End move it without selecting; Enter and Space
    // select the focused one; Tab hands it back to the active thumbnail as focus leaves. PrimeVue hides the thumbnails
    // outside the window once a slide ends, so its arrows moved the tab stop onto hidden thumbnails that could not
    // take focus, leaving focus behind and two tab stops; they stay visible here so focus follows the tab stop.
    const tabStop = computed(() => focusedIndex.value ?? activeIndex.value);
    const items = ref<HTMLElement | null>(null);

    function moveFocus(index: number): void {
        focusedIndex.value = index;
        items.value?.querySelectorAll<HTMLElement>('[data-slot=galleria-thumbnail]')[index]?.focus();
    }

    function onThumbnailKeydown(event: KeyboardEvent, index: number): void {
        if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
            onItemClick(index);
            event.preventDefault();
        }
        switch (event.code) {
            case 'ArrowRight':
                moveFocus(Math.min(tabStop.value + 1, length.value - 1));
                break;
            case 'ArrowLeft':
                moveFocus(Math.max(tabStop.value - 1, 0));
                break;
            case 'Home':
                moveFocus(0);
                event.preventDefault();
                break;
            case 'End':
                moveFocus(length.value - 1);
                event.preventDefault();
                break;
            case 'ArrowUp':
            case 'ArrowDown':
                event.preventDefault();
                break;
            case 'Tab':
                focusedIndex.value = null;
                break;
        }
    }

    // PrimeVue's swipe: a tap under 10px does nothing, a swipe moves one item, and the strip holds the page still.
    const TOUCH_THRESHOLD = 10;
    let startX = 0;

    function onTouchStart(event: TouchEvent): void {
        startX = event.changedTouches[0]?.pageX ?? 0;
    }

    function onTouchMove(event: TouchEvent): void {
        if (event.cancelable) event.preventDefault();
    }

    function onTouchEnd(event: TouchEvent): void {
        const diff = (event.changedTouches[0]?.pageX ?? startX) - startX;
        if (Math.abs(diff) < TOUCH_THRESHOLD) return;
        if (diff < 0) navForward(event);
        else navBackward(event);
    }
</script>

<template>
    <div class="flex items-center gap-2" data-slot="galleria-thumbnails">
        <Button v-if="props.showThumbnailNavigators" variant="ghost" size="icon-sm" :disabled="isNavBackwardDisabled" aria-label="Previous Page" @click="navBackward"><IconAngleLeft class="size-4" /></Button>
        <div ref="viewport" class="w-full overflow-hidden" data-slot="galleria-thumbnails-viewport">
            <div
                ref="items"
                class="flex"
                role="tablist"
                :style="{ transform, transition: sliding ? 'transform 500ms ease 0s' : '' }"
                data-slot="galleria-thumbnail-items"
                @transitionend="onTransitionEnd"
                @touchstart="onTouchStart"
                @touchmove="onTouchMove"
                @touchend="onTouchEnd"
            >
                <div
                    v-for="(item, index) in props.value"
                    :key="index"
                    role="tab"
                    :aria-selected="activeIndex === index"
                    :aria-controls="`${props.containerId}_item_${index}`"
                    :class="cn('flex cursor-pointer items-center justify-center p-1 opacity-50 transition-opacity hover:opacity-100', activeIndex === index && 'opacity-100')"
                    :style="{ flex: `1 0 ${100 / visible}%` }"
                    :data-active="activeIndex === index || undefined"
                    :data-in-view="isInView(index)"
                    data-slot="galleria-thumbnail-item"
                    @keydown="onThumbnailKeydown($event, index)"
                >
                    <div
                        :tabindex="tabStop === index ? 0 : -1"
                        :aria-label="`Page ${index + 1}`"
                        :aria-current="activeIndex === index ? 'page' : undefined"
                        :class="cn('overflow-hidden rounded-md border-2 border-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/50', activeIndex === index && 'border-primary')"
                        :data-active="activeIndex === index || undefined"
                        data-slot="galleria-thumbnail"
                        @click="onItemClick(index)"
                    >
                        <slot name="thumbnail" :item="item" :index="index"><img :src="item.thumbnailImageSrc" :alt="item.alt ?? ''" class="w-full" /></slot>
                    </div>
                </div>
            </div>
        </div>
        <Button v-if="props.showThumbnailNavigators" variant="ghost" size="icon-sm" :disabled="isNavForwardDisabled" aria-label="Next Page" @click="navForward"><IconAngleRight class="size-4" /></Button>
    </div>
</template>
