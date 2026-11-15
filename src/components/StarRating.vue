<script lang="ts">
    // Counts ratings across the module, for the group names below.
    const ratings = { count: 0 };
</script>

<script setup lang="ts">
    import { computed, type HTMLAttributes } from 'vue';
    import { IconStar } from '@/components/icons';
    import { cn } from '@/lib/utils';

    // PrimeVue's Rating (primevue/rating 4.5.5): a native radio per star, visually hidden inside the clickable star,
    // all sharing one name, so Tab enters on the checked star (the first, or the last going backwards, when none is).
    const props = withDefaults(
        defineProps<{
            stars?: number;
            readonly?: boolean;
            disabled?: boolean;
            name?: string;
            onIcon?: string;
            offIcon?: string;
            class?: HTMLAttributes['class'];
        }>(),
        { stars: 5, readonly: false, disabled: false, name: undefined, onIcon: undefined, offIcon: undefined, class: undefined }
    );

    const emit = defineEmits<{
        change: [event: { originalEvent: Event; value: number | null }];
        'value-change': [value: number | null];
        focus: [event: FocusEvent];
        blur: [event: FocusEvent];
    }>();

    const model = defineModel<number | null>({ default: null });

    const inert = computed(() => props.readonly || props.disabled);
    // A non-finite stars count (NaN from a bad template expression, say) would otherwise render an empty group; fall back to the default.
    const values = computed(() => Array.from({ length: Number.isFinite(props.stars) ? Math.max(1, Math.floor(props.stars)) : 5 }, (_, index) => index + 1));
    // PrimeVue's namex: the name prop, or one unique to this rating across every app on the page (useId restarts per
    // app), so two ratings never join one radio group.
    const ownName = `star-rating-${++ratings.count}_name`;
    const groupName = computed(() => props.name || ownName);

    function update(event: Event, value: number | null): void {
        model.value = value;
        emit('value-change', value);
        emit('change', { originalEvent: event, value });
    }

    // PrimeVue's onOptionSelect: choosing the current value again clears the rating. The icon slots' toggleCallback
    // runs it too; PrimeVue's has no readonly or disabled check there, which this keeps as for a click.
    function toggle(event: Event, value: number): void {
        if (inert.value) return;
        update(event, model.value === value ? null : value);
    }

    // Then focus goes to the star's radio, as PrimeVue's onOptionClick does.
    function onOptionClick(event: MouseEvent, value: number): void {
        if (inert.value) return;
        toggle(event, value);
        (event.currentTarget as HTMLElement).querySelector('input')?.focus();
    }

    // A readonly rating's radios stay focusable, but a click (a Space press is one) must not check one natively.
    function onRadioClick(event: MouseEvent): void {
        if (inert.value) event.preventDefault();
    }

    const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

    // The browser's own radio-group arrows, as PrimeVue leaves them to it: from the focused star (checked or not) to
    // the next or previous one, wrapping, checking it and moving focus with it. They are done here so a readonly
    // rating can refuse them: in PrimeVue the browser checks the next radio of a readonly rating and its change
    // handler then clears the shown rating.
    function onKeydown(event: KeyboardEvent): void {
        const step = ARROWS[event.key];
        if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        if (inert.value) return;
        const radios = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLInputElement>('input[type=radio]')];
        const from = radios.indexOf(event.target as HTMLInputElement);
        if (from === -1) return;
        const next = (from + step + radios.length) % radios.length;
        radios[next]!.focus();
        update(event, next + 1);
    }
</script>

<template>
    <div role="radiogroup" :aria-disabled="props.disabled || undefined" :aria-readonly="props.readonly || undefined" :class="cn('inline-flex items-center gap-1', inert && 'cursor-default', props.class)" data-slot="star-rating" @keydown="onKeydown">
        <div
            v-for="value in values"
            :key="value"
            :data-filled="model !== null && value <= model"
            :class="cn('relative rounded-sm has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring', inert ? 'cursor-default' : 'cursor-pointer')"
            data-slot="star-rating-option"
            @click="onOptionClick($event, value)"
        >
            <span class="sr-only">
                <input
                    type="radio"
                    :value="value"
                    :name="groupName"
                    :checked="model === value"
                    :disabled="props.disabled"
                    :readonly="props.readonly"
                    :aria-label="value === 1 ? '1 star' : `${value} stars`"
                    @click="onRadioClick"
                    @focus="emit('focus', $event)"
                    @blur="emit('blur', $event)"
                />
            </span>
            <slot v-if="model !== null && value <= model" name="onicon" :value="value" :toggleCallback="(event: Event) => toggle(event, value)">
                <span v-if="props.onIcon" :class="props.onIcon" />
                <IconStar v-else class="size-5 fill-primary text-primary transition-colors" />
            </slot>
            <slot v-else name="officon" :value="value" :toggleCallback="(event: Event) => toggle(event, value)">
                <span v-if="props.offIcon" :class="props.offIcon" />
                <IconStar v-else class="size-5 text-muted-foreground transition-colors" />
            </slot>
        </div>
    </div>
</template>
