<script setup lang="ts">
    import { computed, useSlots } from 'vue';
    import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
    import { cn } from '@/lib/utils';
    import { ICON_CLASS, isMenuItemDisabled, isMenuItemVisible, menuItemLabel, type MenuModelItem } from './model';

    // PrimeVue 4.5.5's Breadcrumb (breadcrumb/Breadcrumb.vue, BreadcrumbItem.vue): every item, home and the last
    // included, is a plain anchor to its `url` or to `#`. `to` is never navigated to; it only marks the item
    // aria-current when it is the current path. A click runs the item's command and nothing else. Label, visible and
    // disabled are called bound to the item, as PrimeVue's BreadcrumbItem does.
    const props = withDefaults(defineProps<{ home?: MenuModelItem; model: MenuModelItem[]; class?: string }>(), { home: undefined, class: undefined });
    const slots = useSlots();

    interface Entry {
        item: MenuModelItem;
        isHome: boolean;
        separator: boolean;
    }

    // PrimeVue hides the home item by its own visible() but draws the separator before the first crumb whenever a home
    // is given (`home || i !== 0`), so a hidden home leaves that separator leading. A hidden crumb is dropped together
    // with its separator (a ruled departure: PrimeVue keeps it, leaving two separators in a row).
    const entries = computed<Entry[]>(() => {
        const crumbs = props.model.filter(isMenuItemVisible).map((item, index) => ({ item, isHome: false, separator: !!props.home || index > 0 }));
        return props.home && isMenuItemVisible(props.home) ? [{ item: props.home, isHome: true, separator: false }, ...crumbs] : crumbs;
    });

    function isCurrentUrl(item: MenuModelItem): 'page' | undefined {
        const lastPath = typeof window !== 'undefined' ? window.location.pathname : '';
        return item.to === lastPath || item.url === lastPath ? 'page' : undefined;
    }

    // A ruled departure: PrimeVue's BreadcrumbItem defines disabled() but never reads it, so its disabled crumbs still
    // run their command. Here a disabled crumb is inert, as PrimeVue's other menus make a disabled item.
    function onClick(item: MenuModelItem, event: Event): void {
        // The click is cancelled too: an assistive-technology click arrives whatever the pointer-events, and would
        // otherwise follow the href.
        if (isMenuItemDisabled(item)) {
            event.preventDefault();
            return;
        }
        item.command?.({ originalEvent: event, item });
    }

    const linkClass = 'flex items-center gap-2 hover:text-foreground';
    const disabledClass = 'pointer-events-none opacity-50';
    // Built fresh per render, as PrimeVue's getMenuItemProps is, and carrying the click as PrimeVue's action does.
    const slotProps = (item: MenuModelItem) => ({
        action: {
            class: cn(linkClass, isMenuItemDisabled(item) && disabledClass),
            'aria-current': isCurrentUrl(item),
            'aria-disabled': isMenuItemDisabled(item) || undefined,
            tabindex: isMenuItemDisabled(item) ? -1 : undefined,
            'data-slot': 'breadcrumb-link',
            onClick: (event: Event) => onClick(item, event)
        },
        icon: { class: ICON_CLASS },
        label: {}
    });
</script>

<template>
    <Breadcrumb :class="props.class" data-slot="app-breadcrumb">
        <BreadcrumbList>
            <template v-for="(entry, index) in entries" :key="index">
                <BreadcrumbSeparator v-if="entry.separator">
                    <slot name="separator" />
                </BreadcrumbSeparator>
                <!-- A data-slot here would replace the vendored breadcrumb-item value, so the home marker is a testid. -->
                <BreadcrumbItem :class="cn(entry.item.class)" :data-testid="entry.isHome ? 'breadcrumb-home' : undefined">
                    <component :is="slots.item" v-if="slots.item" :item="entry.item" :label="menuItemLabel(entry.item)" :props="slotProps(entry.item)" />
                    <!-- The home item is usually icon-only, which would leave the link with no accessible name. -->
                    <BreadcrumbLink
                        v-else
                        :href="entry.item.url || '#'"
                        :target="entry.item.target"
                        :aria-current="isCurrentUrl(entry.item)"
                        :aria-label="entry.isHome && !menuItemLabel(entry.item) ? 'Home' : undefined"
                        :aria-disabled="isMenuItemDisabled(entry.item) || undefined"
                        :tabindex="isMenuItemDisabled(entry.item) ? -1 : undefined"
                        :class="cn(linkClass, isMenuItemDisabled(entry.item) && disabledClass)"
                        @click="onClick(entry.item, $event)"
                    >
                        <slot v-if="slots.itemicon" name="itemicon" :item="entry.item" :class="ICON_CLASS" />
                        <component :is="entry.item.icon" v-else-if="entry.item.icon" :class="ICON_CLASS" data-slot="menu-item-icon" />
                        <span v-if="entry.item.label" data-slot="menu-item-label">{{ menuItemLabel(entry.item) }}</span>
                    </BreadcrumbLink>
                </BreadcrumbItem>
            </template>
        </BreadcrumbList>
    </Breadcrumb>
</template>
