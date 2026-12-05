<script setup lang="ts">
    import { computed, inject, onBeforeUnmount, onMounted, onUpdated, provide, ref, watch } from 'vue';
    import { IconAngleLeft, IconAngleRight } from '@/components/icons';
    import { TabListKey, TabsKey } from './context';

    // A port of PrimeVue's TabList: a horizontally scrolling viewport around the role=tablist row, Previous and Next
    // navigators shown while there is more to scroll that way, and an active bar that follows the active tab.
    const tabsCtx = inject(TabsKey)!;

    const list = ref<HTMLElement | null>(null);
    const content = ref<HTMLElement | null>(null);
    const tabs = ref<HTMLElement | null>(null);
    const inkbar = ref<HTMLElement | null>(null);
    const prevButton = ref<HTMLElement | null>(null);
    const nextButton = ref<HTMLElement | null>(null);

    // PrimeVue starts with Next shown and Previous hidden, then corrects both from the geometry once mounted.
    const isPrevButtonEnabled = ref(false);
    const isNextButtonEnabled = ref(true);
    const showNavigators = computed(() => tabsCtx.showNavigators.value);

    provide(TabListKey, { tabs });

    // getWidth from @primeuix/utils: the content box width, without padding or border.
    function contentWidth(el: HTMLElement): number {
        const style = getComputedStyle(el);
        return el.offsetWidth - (parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth));
    }

    function isRTL(el: HTMLElement): boolean {
        return getComputedStyle(el).direction === 'rtl';
    }

    function activeTab(): HTMLElement | null {
        return content.value?.querySelector<HTMLElement>('[role=tab][data-active]') ?? null;
    }

    function updateButtonState(): void {
        if (!list.value || !content.value) return;
        const el = content.value;
        const scrollLeft = Math.abs(el.scrollLeft);
        const width = contentWidth(el);
        isPrevButtonEnabled.value = scrollLeft !== 0;
        isNextButtonEnabled.value = list.value.offsetWidth >= el.offsetWidth && Math.trunc(scrollLeft) !== el.scrollWidth - width;
    }

    function visibleButtonWidths(): number {
        return showNavigators.value ? (prevButton.value?.offsetWidth ?? 0) + (nextButton.value?.offsetWidth ?? 0) : 0;
    }

    function scrollBy(direction: -1 | 1): void {
        const el = content.value;
        if (!el) return;
        const width = contentWidth(el) - visibleButtonWidths();
        const target = Math.abs(el.scrollLeft) + direction * width * 0.8;
        const scrollLeft = direction < 0 ? Math.max(target, 0) : Math.min(target, el.scrollWidth - width);
        el.scrollLeft = isRTL(el) ? -1 * scrollLeft : scrollLeft;
    }

    function onScroll(): void {
        if (showNavigators.value) updateButtonState();
    }

    function updateInkBar(): void {
        const tab = activeTab();
        if (!inkbar.value || !tabs.value || !tab) return;
        // getOffset differences: the page offsets cancel, leaving the tab's left edge relative to the row.
        inkbar.value.style.width = `${tab.offsetWidth}px`;
        inkbar.value.style.left = `${tab.getBoundingClientRect().left - tabs.value.getBoundingClientRect().left}px`;
    }

    let resizeObserver: ResizeObserver | undefined;
    let inkBarObserver: ResizeObserver | undefined;

    function bindResizeObserver(): void {
        if (!list.value) return;
        resizeObserver = new ResizeObserver(() => updateButtonState());
        resizeObserver.observe(list.value);
    }

    function unbindResizeObserver(): void {
        resizeObserver?.disconnect();
        resizeObserver = undefined;
    }

    // The bar is re-measured whenever the active tab itself resizes, for instance when its label changes.
    function bindInkBarObserver(): void {
        unbindInkBarObserver();
        const tab = activeTab();
        if (!tab) return;
        inkBarObserver = new ResizeObserver(() => updateInkBar());
        inkBarObserver.observe(tab);
    }

    function unbindInkBarObserver(): void {
        inkBarObserver?.disconnect();
        inkBarObserver = undefined;
    }

    watch(showNavigators, (next) => (next ? bindResizeObserver() : unbindResizeObserver()));
    watch(
        () => tabsCtx.value.value,
        () => {
            updateInkBar();
            bindInkBarObserver();
        },
        { flush: 'post' }
    );

    // PrimeVue measures the bar 150ms after mount, once fonts and the surrounding layout have settled.
    let inkBarTimer: ReturnType<typeof setTimeout> | undefined;
    onMounted(() => {
        inkBarTimer = setTimeout(() => {
            updateInkBar();
            bindInkBarObserver();
        }, 150);
        if (showNavigators.value) {
            updateButtonState();
            bindResizeObserver();
        }
    });

    onUpdated(() => {
        if (showNavigators.value) updateButtonState();
    });

    onBeforeUnmount(() => {
        clearTimeout(inkBarTimer);
        unbindResizeObserver();
        unbindInkBarObserver();
    });

    const navButton =
        'absolute top-0 z-2 flex h-full w-10 shrink-0 cursor-pointer items-center justify-center bg-background text-muted-foreground shadow-md outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 rtl:rotate-180 [&_svg]:size-4';
</script>

<template>
    <div ref="list" class="relative flex overflow-hidden" data-slot="tab-list">
        <button v-if="showNavigators && isPrevButtonEnabled" ref="prevButton" type="button" :class="[navButton, 'start-0']" aria-label="Previous" :tabindex="tabsCtx.tabindex.value" data-slot="tab-list-prev" @click="scrollBy(-1)">
            <component :is="tabsCtx.slots.previcon ?? IconAngleLeft" aria-hidden="true" />
        </button>
        <div ref="content" class="grow overflow-x-auto overflow-y-hidden scroll-smooth overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-slot="tab-list-content" @scroll="onScroll">
            <div ref="tabs" role="tablist" aria-orientation="horizontal" class="relative flex h-8 w-fit items-center rounded-lg bg-muted p-0.75 text-muted-foreground" data-slot="tab-list-tabs">
                <slot />
                <!-- Positioned by updateInkBar; its colour is the Aura look, left to the tabs restyle. -->
                <span ref="inkbar" class="absolute bottom-0 z-1 block" role="presentation" aria-hidden="true" data-slot="tab-list-active-bar" />
            </div>
        </div>
        <button v-if="showNavigators && isNextButtonEnabled" ref="nextButton" type="button" :class="[navButton, 'end-0']" aria-label="Next" :tabindex="tabsCtx.tabindex.value" data-slot="tab-list-next" @click="scrollBy(1)">
            <component :is="tabsCtx.slots.nexticon ?? IconAngleRight" aria-hidden="true" />
        </button>
    </div>
</template>
