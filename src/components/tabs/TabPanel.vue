<script setup lang="ts">
    import { type Component, computed, inject } from 'vue';
    import { isActive, panelId, tabId, TabsKey, type TabValue } from './context';

    // A port of PrimeVue's TabPanel. Inactive panels stay mounted and hidden with v-show, keeping their state, unless
    // the root is lazy, when only the active panel is rendered.
    const props = withDefaults(defineProps<{ value: TabValue; as?: string | Component; asChild?: boolean }>(), { as: 'DIV', asChild: false });

    const tabsCtx = inject(TabsKey, undefined);

    const active = computed(() => isActive(tabsCtx, props.value));
    const rendered = computed(() => (tabsCtx?.lazy.value ? active.value : true));
    const shown = computed(() => (tabsCtx?.lazy.value ? true : active.value));

    const a11yAttrs = computed(() =>
        tabsCtx
            ? {
                  id: panelId(tabsCtx, props.value),
                  tabindex: tabsCtx.tabindex.value,
                  role: 'tabpanel',
                  'aria-labelledby': tabId(tabsCtx, props.value),
                  'data-pc-name': 'tabpanel',
                  'data-p-active': active.value
              }
            : {}
    );

    const classes = 'text-sm outline-none';
</script>

<template>
    <!-- Outside a Tabs root PrimeVue renders the content alone. -->
    <slot v-if="!tabsCtx" />
    <template v-else-if="!props.asChild">
        <component :is="props.as" v-if="rendered" v-show="shown" :class="classes" data-slot="tab-panel" v-bind="a11yAttrs">
            <slot />
        </component>
    </template>
    <slot v-else :class="classes" :active="active" :a11yAttrs="a11yAttrs" />
</template>
