<script setup lang="ts">
    import { RouterLink } from 'vue-router';
    import { cn } from '@/lib/utils';
    import { ICON_CLASS, type MenuModelItem } from './model';

    // The one element a user activates: a RouterLink, an anchor or a button, never nested in another
    // control. It never runs `command` itself; the wrapper that owns the activation does, exactly once,
    // so a click and its keyboard equivalent cannot double-fire. `labelOnly` renders a plain span for
    // triggers that are already the interactive element (menubar and collapsible headers).
    // The model item's `class` merges last so one entry (a red "Delete") can override the wrapper's styling.
    // An `icon` slot (a menu's PrimeVue `itemicon` slot, forwarded) replaces the icon for every item, with or without
    // a model icon, as PrimeVue's does.
    const props = withDefaults(defineProps<{ item: MenuModelItem; labelOnly?: boolean; class?: string }>(), { labelOnly: false, class: undefined });
    defineSlots<{ icon?: (props: { item: MenuModelItem; class: string }) => unknown }>();
</script>

<template>
    <span v-if="props.labelOnly" :class="cn('flex w-full items-center gap-2', props.class, props.item.class)">
        <slot v-if="$slots.icon" name="icon" :item="props.item" :class="ICON_CLASS" />
        <component :is="props.item.icon" v-else-if="props.item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
        <span data-slot="menu-item-label">{{ props.item.label }}</span>
    </span>
    <RouterLink
        v-else-if="props.item.to"
        :to="props.item.to"
        :aria-disabled="props.item.disabled || undefined"
        :tabindex="props.item.disabled ? -1 : undefined"
        :class="cn('flex w-full items-center gap-2', props.item.disabled && 'pointer-events-none opacity-50', props.class, props.item.class)"
    >
        <slot v-if="$slots.icon" name="icon" :item="props.item" :class="ICON_CLASS" />
        <component :is="props.item.icon" v-else-if="props.item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
        <span data-slot="menu-item-label">{{ props.item.label }}</span>
    </RouterLink>
    <a
        v-else-if="props.item.url"
        :href="props.item.url"
        :target="props.item.target"
        :rel="props.item.target === '_blank' ? 'noopener noreferrer' : undefined"
        :aria-disabled="props.item.disabled || undefined"
        :tabindex="props.item.disabled ? -1 : undefined"
        :class="cn('flex w-full items-center gap-2', props.item.disabled && 'pointer-events-none opacity-50', props.class, props.item.class)"
    >
        <slot v-if="$slots.icon" name="icon" :item="props.item" :class="ICON_CLASS" />
        <component :is="props.item.icon" v-else-if="props.item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
        <span data-slot="menu-item-label">{{ props.item.label }}</span>
    </a>
    <button v-else type="button" :disabled="props.item.disabled" :aria-disabled="props.item.disabled || undefined" :class="cn('flex w-full items-center gap-2 text-left disabled:opacity-50', props.class, props.item.class)">
        <slot v-if="$slots.icon" name="icon" :item="props.item" :class="ICON_CLASS" />
        <component :is="props.item.icon" v-else-if="props.item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
        <span data-slot="menu-item-label">{{ props.item.label }}</span>
    </button>
</template>
