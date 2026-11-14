<script setup lang="ts">
    import { computed, useSlots } from 'vue';
    import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
    import { cn } from '@/lib/utils';
    import { ICON_CLASS, isMenuItemVisible, menuItemLabel, type MenuModelItem } from './model';

    // PrimeVue 4.5.5's Breadcrumb (breadcrumb/Breadcrumb.vue, BreadcrumbItem.vue): every item, home and the last
    // included, is a plain anchor to its `url` or to `#`. `to` is never navigated to; it only marks the item
    // aria-current when it is the current path. A click runs the item's command and nothing else. Label and visible
    // are called bound to the item, as PrimeVue's BreadcrumbItem does.
    const props = withDefaults(defineProps<{ home?: MenuModelItem; model: MenuModelItem[]; class?: string }>(), { home: undefined, class: undefined });
    const slots = useSlots();

    // Hidden items are dropped together with their separator, so a hidden crumb never leaves two separators in a row.
    const visibleItems = computed(() => props.model.filter(isMenuItemVisible));

    function isCurrentUrl(item: MenuModelItem): 'page' | undefined {
        const lastPath = typeof window !== 'undefined' ? window.location.pathname : '';
        return item.to === lastPath || item.url === lastPath ? 'page' : undefined;
    }

    function onClick(item: MenuModelItem, event: Event): void {
        item.command?.({ originalEvent: event, item });
    }

    const linkClass = 'flex items-center gap-2 hover:text-foreground';
    // Built fresh per render, as PrimeVue's getMenuItemProps is, and carrying the click as PrimeVue's action does.
    const slotProps = (item: MenuModelItem) => ({
        action: { class: linkClass, 'aria-current': isCurrentUrl(item), 'data-slot': 'breadcrumb-link', onClick: (event: Event) => onClick(item, event) },
        icon: { class: ICON_CLASS },
        label: {}
    });
</script>

<template>
    <Breadcrumb :class="props.class" data-slot="app-breadcrumb">
        <BreadcrumbList>
            <template v-for="(item, index) in props.home ? [props.home, ...visibleItems] : visibleItems" :key="index">
                <BreadcrumbSeparator v-if="index > 0">
                    <slot name="separator" />
                </BreadcrumbSeparator>
                <!-- A data-slot here would replace the vendored breadcrumb-item value, so the home marker is a testid. -->
                <BreadcrumbItem :class="cn(item.class)" :data-testid="props.home && index === 0 ? 'breadcrumb-home' : undefined">
                    <component :is="slots.item" v-if="slots.item" :item="item" :label="menuItemLabel(item)" :props="slotProps(item)" />
                    <!-- The home item is usually icon-only, which would leave the link with no accessible name. -->
                    <BreadcrumbLink
                        v-else
                        :href="item.url || '#'"
                        :target="item.target"
                        :aria-current="isCurrentUrl(item)"
                        :aria-label="props.home && index === 0 && !menuItemLabel(item) ? 'Home' : undefined"
                        :class="linkClass"
                        @click="onClick(item, $event)"
                    >
                        <slot v-if="slots.itemicon" name="itemicon" :item="item" :class="ICON_CLASS" />
                        <component :is="item.icon" v-else-if="item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
                        <span v-if="item.label" data-slot="menu-item-label">{{ menuItemLabel(item) }}</span>
                    </BreadcrumbLink>
                </BreadcrumbItem>
            </template>
        </BreadcrumbList>
    </Breadcrumb>
</template>
