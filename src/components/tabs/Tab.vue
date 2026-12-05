<script setup lang="ts">
    import { type Component, computed, inject } from 'vue';
    import { cn } from '@/lib/utils';
    import { isActive, panelId, tabId, TabListKey, TabsKey, type TabValue } from './context';

    // A port of PrimeVue's Tab. Click, Enter, NumpadEnter and Space activate it; the arrows, Home and End only move
    // focus (activating too when the root's selectOnFocus is set). The tab stop stays on the active tab, so focus
    // moved by the arrows does not carry it, as in PrimeVue.
    const props = withDefaults(defineProps<{ value: TabValue; disabled?: boolean; as?: string | Component; asChild?: boolean }>(), { disabled: false, as: 'BUTTON', asChild: false });

    const tabsCtx = inject(TabsKey)!;
    const listCtx = inject(TabListKey)!;

    const active = computed(() => isActive(tabsCtx, props.value));

    function changeActiveValue(): void {
        tabsCtx.updateValue(props.value);
    }

    function onFocus(): void {
        if (tabsCtx.selectOnFocus.value) changeActiveValue();
    }

    // PrimeVue walks the DOM siblings, skipping disabled tabs and the active bar, and looks for a tab at or inside each.
    function tabAt(element: Element | null, step: 'nextElementSibling' | 'previousElementSibling', selfCheck = false): HTMLElement | null {
        const candidate = selfCheck ? element : (element?.[step] ?? null);
        if (!candidate) return null;
        if (candidate.getAttribute('data-p-disabled') === 'true' || candidate.getAttribute('data-slot') === 'tab-list-active-bar') return tabAt(candidate, step);
        return candidate.matches('[data-pc-name=tab]') ? (candidate as HTMLElement) : candidate.querySelector<HTMLElement>('[data-pc-name=tab]');
    }

    const firstTab = () => tabAt(listCtx.tabs.value?.firstElementChild ?? null, 'nextElementSibling', true);
    const lastTab = () => tabAt(listCtx.tabs.value?.lastElementChild ?? null, 'previousElementSibling', true);

    function scrollInView(element: HTMLElement | null): void {
        element?.scrollIntoView?.({ block: 'nearest' });
    }

    function changeFocusedTab(element: HTMLElement | null): void {
        if (element && document.activeElement !== element) element.focus();
        scrollInView(element);
    }

    function onKeydown(event: KeyboardEvent): void {
        const current = event.currentTarget as HTMLElement;
        switch (event.code) {
            case 'ArrowRight':
                changeFocusedTab(tabAt(current, 'nextElementSibling') ?? firstTab());
                event.preventDefault();
                break;
            case 'ArrowLeft':
                changeFocusedTab(tabAt(current, 'previousElementSibling') ?? lastTab());
                event.preventDefault();
                break;
            case 'Home':
                changeFocusedTab(firstTab());
                event.preventDefault();
                break;
            case 'End':
                changeFocusedTab(lastTab());
                event.preventDefault();
                break;
            case 'PageDown':
                scrollInView(lastTab());
                event.preventDefault();
                break;
            case 'PageUp':
                scrollInView(firstTab());
                event.preventDefault();
                break;
            case 'Enter':
            case 'NumpadEnter':
            case 'Space':
                changeActiveValue();
                break;
        }
    }

    const a11yAttrs = computed(() => ({
        id: tabId(tabsCtx, props.value),
        tabindex: active.value ? tabsCtx.tabindex.value : -1,
        role: 'tab',
        'aria-selected': active.value,
        'aria-controls': panelId(tabsCtx, props.value),
        'data-pc-name': 'tab',
        'data-p-disabled': props.disabled,
        'data-p-active': active.value,
        onFocus,
        onKeydown
    }));

    const asAttrs = computed(() => (typeof props.as === 'string' && props.as.toUpperCase() === 'BUTTON' ? { type: 'button', disabled: props.disabled } : undefined));

    // The current shadcn trigger look, kept until the tabs restyle; data-active drives it.
    const classes = computed(() =>
        cn(
            'relative inline-flex h-[calc(100%-1px)] flex-1 shrink-0 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium text-foreground/60 transition-all hover:text-foreground focus-visible:border-ring focus-visible:outline-1 focus-visible:outline-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
            'data-active:bg-background data-active:text-foreground data-active:shadow-sm dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground'
        )
    );
</script>

<template>
    <component :is="props.as" v-if="!props.asChild" :class="classes" data-slot="tab" :data-active="active || undefined" v-bind="{ ...asAttrs, ...a11yAttrs }" @click="changeActiveValue">
        <slot />
    </component>
    <slot v-else :class="classes" :active="active" :a11yAttrs="a11yAttrs" :onClick="changeActiveValue" />
</template>
