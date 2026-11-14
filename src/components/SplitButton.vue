<script setup lang="ts">
    import { computed, ref, useSlots, watch, type Component, type StyleValue } from 'vue';
    import { Button, type ButtonVariants } from '@/components/ui/button';
    import { ButtonGroup } from '@/components/ui/button-group';
    import { IconAngleDown } from '@/components/icons';
    import TieredMenu from '@/components/menu/TieredMenu.vue';
    import type { MenuModelItem } from '@/components/menu/model';
    import { useMenuId } from '@/components/menu/useMenuId';
    import { cn } from '@/lib/utils';

    // PrimeVue 4.5.5's SplitButton (splitbutton/SplitButton.vue): a main button and a dropdown button whose menu is a
    // popup TieredMenu, so nested items open as submenus. The menu opens under the whole split button, left edges
    // aligned and at least as wide as it, and gives focus back to the dropdown button when it closes. ArrowDown and
    // ArrowUp on the dropdown button open it as well as a click does.
    defineOptions({ inheritAttrs: false });
    type Severity = 'secondary' | 'success' | 'info' | 'warn' | 'help' | 'danger' | 'contrast';
    const props = withDefaults(
        defineProps<{
            label?: string;
            icon?: Component;
            model: MenuModelItem[];
            autoZIndex?: boolean;
            baseZIndex?: number;
            appendTo?: string | HTMLElement;
            disabled?: boolean;
            fluid?: boolean;
            class?: string;
            style?: StyleValue;
            buttonProps?: Record<string, unknown>;
            menuButtonProps?: Record<string, unknown>;
            menuButtonIcon?: Component;
            dropdownIcon?: Component;
            severity?: Severity | string;
            raised?: boolean;
            rounded?: boolean;
            text?: boolean;
            outlined?: boolean;
            // PrimeVue's 'small' and 'large', or a shadcn Button size.
            size?: 'small' | 'large' | ButtonVariants['size'];
            // Declared by PrimeVue and passed to neither button there, so it changes nothing here either.
            plain?: boolean;
        }>(),
        {
            label: undefined,
            icon: undefined,
            autoZIndex: true,
            baseZIndex: 0,
            appendTo: 'body',
            disabled: false,
            fluid: false,
            class: undefined,
            style: undefined,
            buttonProps: undefined,
            menuButtonProps: undefined,
            menuButtonIcon: undefined,
            dropdownIcon: undefined,
            severity: undefined,
            raised: false,
            rounded: false,
            text: false,
            outlined: false,
            size: undefined,
            plain: false
        }
    );
    const emit = defineEmits<{ click: [event: MouseEvent] }>();
    const slots = useSlots();

    const id = useMenuId();
    const root = ref<InstanceType<typeof ButtonGroup> | null>(null);
    const dropdownButton = ref<InstanceType<typeof Button> | null>(null);
    const menu = ref<InstanceType<typeof TieredMenu> | null>(null);
    const isExpanded = ref(false);
    // PrimeVue watches `$refs.menu.visible`, so every way the menu closes (outside click, Escape, a leaf) shows here.
    watch(
        () => menu.value?.visible ?? false,
        (visible) => {
            isExpanded.value = visible;
        }
    );

    const filled: Record<string, NonNullable<ButtonVariants['variant']>> = { secondary: 'secondary', success: 'success', info: 'info', warn: 'warning', help: 'help', danger: 'destructive', contrast: 'contrast' };
    // Text and outlined buttons tint their label (and outlined their border) with the severity colour, as ButtonDoc's do.
    const textTint: Record<string, string> = {
        primary: 'text-primary',
        secondary: 'text-secondary-foreground',
        success: 'text-green-600',
        info: 'text-sky-500',
        warn: 'text-amber-500',
        help: 'text-purple-500',
        danger: 'text-destructive',
        contrast: 'text-foreground'
    };
    const borderTint: Record<string, string> = {
        primary: 'border-primary',
        secondary: 'border-border',
        success: 'border-green-600',
        info: 'border-sky-500',
        warn: 'border-amber-500',
        help: 'border-purple-500',
        danger: 'border-destructive',
        contrast: 'border-foreground'
    };

    const variant = computed<NonNullable<ButtonVariants['variant']>>(() => {
        if (props.text) return 'ghost';
        if (props.outlined) return 'outline';
        return props.severity ? (filled[props.severity] ?? 'default') : 'default';
    });
    const tint = computed(() => {
        const severity = props.severity ?? 'primary';
        if (props.text) return textTint[severity];
        if (props.outlined) return cn(borderTint[severity], textTint[severity]);
        return undefined;
    });
    const mainSize = computed<ButtonVariants['size']>(() => (props.size === 'small' ? 'sm' : props.size === 'large' ? 'lg' : (props.size ?? 'default')));
    const iconSizes: Record<string, ButtonVariants['size']> = { xs: 'icon-xs', sm: 'icon-sm', lg: 'icon-lg' };
    const dropdownSize = computed<ButtonVariants['size']>(() => iconSizes[mainSize.value ?? 'default'] ?? 'icon');
    const roundedClass = computed(() => props.rounded && 'first:rounded-l-full last:rounded-r-full');

    function onDropdownButtonClick(event?: Event): void {
        event?.preventDefault();
        const button = (dropdownButton.value?.$el as HTMLElement | undefined) ?? null;
        menu.value?.toggle({ currentTarget: (root.value?.$el as HTMLElement | undefined) ?? null, relatedTarget: button });
        isExpanded.value = menu.value?.visible ?? false;
    }

    function onDropdownKeydown(event: KeyboardEvent): void {
        if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
            onDropdownButtonClick();
            event.preventDefault();
        }
    }

    function onDefaultButtonClick(event: MouseEvent): void {
        if (isExpanded.value) menu.value?.hide(event);
        emit('click', event);
    }
</script>

<template>
    <ButtonGroup
        ref="root"
        v-bind="$attrs"
        :class="cn(props.fluid && 'flex w-full', props.raised && 'rounded-lg shadow-md', props.rounded && 'rounded-full', props.class)"
        :style="props.style"
        data-slot="split-button"
        :data-variant="variant"
        :data-severity="props.severity"
        :data-raised="props.raised || undefined"
        :data-rounded="props.rounded || undefined"
        :data-fluid="props.fluid || undefined"
    >
        <Button
            type="button"
            :variant="variant"
            :size="mainSize"
            :disabled="props.disabled"
            :aria-label="props.label"
            :class="cn(tint, roundedClass, props.fluid && 'flex-1')"
            data-slot="split-button-main"
            :data-fluid="props.fluid || undefined"
            v-bind="props.buttonProps"
            @click="onDefaultButtonClick"
        >
            <slot>
                <slot v-if="slots.icon" name="icon" class="size-4" />
                <component :is="props.icon" v-else-if="props.icon" class="size-4" data-slot="split-button-icon" />
                {{ props.label }}
            </slot>
        </Button>
        <Button
            ref="dropdownButton"
            type="button"
            :variant="variant"
            :size="dropdownSize"
            :disabled="props.disabled"
            aria-haspopup="true"
            :aria-expanded="isExpanded"
            :aria-controls="isExpanded ? `${id}_overlay` : undefined"
            aria-label="More options"
            :class="cn(tint, roundedClass)"
            data-slot="split-button-dropdown"
            v-bind="props.menuButtonProps"
            @click="onDropdownButtonClick"
            @keydown="onDropdownKeydown"
        >
            <slot :name="slots.dropdownicon ? 'dropdownicon' : 'menubuttonicon'" class="size-4">
                <component :is="props.dropdownIcon || props.menuButtonIcon" v-if="props.dropdownIcon || props.menuButtonIcon" class="size-4" />
                <IconAngleDown v-else class="size-4" />
            </slot>
        </Button>
        <TieredMenu :id="`${id}_overlay`" ref="menu" :model="props.model" popup :auto-z-index="props.autoZIndex" :base-z-index="props.baseZIndex" :append-to="props.appendTo">
            <template v-if="slots.menuitemicon" #itemicon="slotProps">
                <slot name="menuitemicon" :item="slotProps.item" :class="slotProps.class" />
            </template>
            <template v-if="slots.item" #item="slotProps">
                <slot name="item" :item="slotProps.item" :hasSubmenu="slotProps.hasSubmenu" :label="slotProps.label" :props="slotProps.props" />
            </template>
        </TieredMenu>
    </ButtonGroup>
</template>
