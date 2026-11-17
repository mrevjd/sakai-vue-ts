<script setup lang="ts">
    import { useFullscreen, useIntervalFn } from '@vueuse/core';
    import { computed, ref, useId, watch, type CSSProperties } from 'vue';
    import GalleriaThumbnails from '@/components/galleria/GalleriaThumbnails.vue';
    import type { GalleriaItem, GalleriaResponsiveOption } from '@/components/galleria/types';
    import { Button } from '@/components/ui/button';
    import { IconAngleLeft, IconAngleRight, IconWindowMaximize, IconWindowMinimize } from '@/components/icons';
    import { cn } from '@/lib/utils';

    export type { GalleriaItem, GalleriaResponsiveOption } from '@/components/galleria/types';

    // PrimeVue's Galleria (4.5.5): the active item alone, optional item navigators, and a thumbnail strip.
    const props = withDefaults(
        defineProps<{
            value?: GalleriaItem[] | null;
            id?: string;
            numVisible?: number;
            responsiveOptions?: GalleriaResponsiveOption[];
            showItemNavigators?: boolean;
            showThumbnailNavigators?: boolean;
            showThumbnails?: boolean;
            showIndicators?: boolean;
            circular?: boolean;
            autoPlay?: boolean;
            transitionInterval?: number;
            fullScreen?: boolean;
            containerStyle?: string | CSSProperties;
            containerClass?: string;
            ariaLabel?: string;
            ariaRoledescription?: string;
        }>(),
        {
            value: null,
            id: undefined,
            numVisible: 3,
            responsiveOptions: undefined,
            showItemNavigators: false,
            showThumbnailNavigators: true,
            showThumbnails: true,
            showIndicators: false,
            circular: false,
            autoPlay: false,
            transitionInterval: 4000,
            fullScreen: false,
            containerStyle: undefined,
            containerClass: undefined,
            ariaLabel: undefined,
            ariaRoledescription: undefined
        }
    );

    defineSlots<{
        item?(props: { item: GalleriaItem; index: number }): unknown;
        thumbnail?(props: { item: GalleriaItem; index: number }): unknown;
        caption?(props: { item: GalleriaItem; index: number }): unknown;
        header?(): unknown;
        footer?(): unknown;
    }>();

    const activeIndex = defineModel<number>('activeIndex', { default: 0 });

    const generatedId = useId();
    const containerId = computed(() => props.id ?? generatedId);
    const items = computed(() => props.value ?? []);
    const activeItem = computed(() => items.value[activeIndex.value]);

    const root = ref<HTMLElement | null>(null);

    function goTo(index: number): void {
        activeIndex.value = index;
    }

    // PrimeVue's GalleriaItem navigators: disabled at the ends unless circular.
    const isNavBackwardDisabled = computed(() => !props.circular && activeIndex.value === 0);
    const isNavForwardDisabled = computed(() => !props.circular && activeIndex.value === items.value.length - 1);

    function itemBackward(event: Event): void {
        const previous = activeIndex.value !== 0 ? activeIndex.value - 1 : 0;
        goTo(props.circular && activeIndex.value === 0 ? items.value.length - 1 : previous);
        if (event.cancelable) event.preventDefault();
    }

    function itemForward(event: Event): void {
        goTo(props.circular && items.value.length - 1 === activeIndex.value ? 0 : activeIndex.value + 1);
        if (event.cancelable) event.preventDefault();
    }

    const { pause, resume } = useIntervalFn(
        () => {
            const next = activeIndex.value + 1;
            goTo(next >= items.value.length ? 0 : next);
        },
        () => props.transitionInterval,
        { immediate: props.autoPlay }
    );
    watch(
        () => props.autoPlay,
        (on) => (on ? resume() : pause())
    );

    const { isFullscreen, toggle: toggleFullscreen } = useFullscreen(root);
</script>

<template>
    <div
        v-if="items.length > 0"
        :id="containerId"
        ref="root"
        role="region"
        :class="cn('flex flex-col gap-3 bg-card', isFullscreen && 'justify-center p-4', props.containerClass)"
        :style="props.containerStyle"
        :aria-label="props.ariaLabel"
        :aria-roledescription="props.ariaRoledescription"
        data-slot="galleria"
    >
        <div v-if="$slots.header" data-slot="galleria-header"><slot name="header" /></div>
        <div class="flex flex-col gap-3" :aria-live="props.autoPlay ? 'polite' : 'off'" data-slot="galleria-content">
            <div class="relative flex" data-slot="galleria-items">
                <!-- PrimeVue renders these icon-only buttons with no name; the locale's Previous and Next give them one. -->
                <button
                    v-if="props.showItemNavigators"
                    type="button"
                    class="absolute top-1/2 left-2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50 disabled:pointer-events-none disabled:opacity-50"
                    :disabled="isNavBackwardDisabled"
                    aria-label="Previous"
                    data-slot="galleria-item-prev"
                    @click="itemBackward"
                >
                    <IconAngleLeft class="size-5" />
                </button>
                <div :id="`${containerId}_item_${activeIndex}`" class="flex w-full items-center justify-center" role="group" :aria-label="String(activeIndex + 1)" aria-roledescription="Slide" data-slot="galleria-item">
                    <template v-if="activeItem">
                        <slot name="item" :item="activeItem" :index="activeIndex"><img :src="activeItem.itemImageSrc" :alt="activeItem.alt ?? ''" class="w-full" /></slot>
                    </template>
                </div>
                <button
                    v-if="props.showItemNavigators"
                    type="button"
                    class="absolute top-1/2 right-2 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50 disabled:pointer-events-none disabled:opacity-50"
                    :disabled="isNavForwardDisabled"
                    aria-label="Next"
                    data-slot="galleria-item-next"
                    @click="itemForward"
                >
                    <IconAngleRight class="size-5" />
                </button>
                <div v-if="$slots.caption && activeItem" class="absolute inset-x-0 bottom-0 bg-black/50 p-3 text-white" data-slot="galleria-caption"><slot name="caption" :item="activeItem" :index="activeIndex" /></div>
                <Button v-if="props.fullScreen" variant="secondary" size="icon-sm" class="absolute top-2 right-2" aria-label="Toggle fullscreen" @click="toggleFullscreen">
                    <IconWindowMinimize v-if="isFullscreen" class="size-4" />
                    <IconWindowMaximize v-else class="size-4" />
                </Button>
            </div>
            <div v-if="props.showIndicators" class="flex justify-center gap-2" data-slot="galleria-indicators">
                <button
                    v-for="(_, index) in items"
                    :key="index"
                    type="button"
                    :class="cn('size-2.5 rounded-full bg-muted transition-colors', index === activeIndex && 'bg-primary')"
                    :aria-label="`Go to item ${index + 1}`"
                    :data-active="index === activeIndex || undefined"
                    data-slot="galleria-indicator"
                    @click="goTo(index)"
                />
            </div>
            <GalleriaThumbnails
                v-if="props.showThumbnails"
                v-model:active-index="activeIndex"
                :value="items"
                :num-visible="props.numVisible"
                :responsive-options="props.responsiveOptions"
                :circular="props.circular"
                :show-thumbnail-navigators="props.showThumbnailNavigators"
                :container-id="containerId"
            >
                <template v-if="$slots.thumbnail" #thumbnail="slotProps"><slot name="thumbnail" v-bind="slotProps" /></template>
            </GalleriaThumbnails>
        </div>
        <div v-if="$slots.footer" data-slot="galleria-footer"><slot name="footer" /></div>
    </div>
</template>
