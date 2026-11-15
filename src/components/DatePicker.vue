<script setup lang="ts">
    import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
    import { Button } from '@/components/ui/button';
    import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
    import { IconCalendar } from '@/components/icons';
    import DatePickerPanel from '@/components/date-picker/DatePickerPanel.vue';
    import { viewDateFor, type DatePickerView } from '@/components/date-picker/datePickerView';
    import { cn } from '@/lib/utils';
    import { formatDate } from '@/utils/dateFormat';

    const props = withDefaults(
        defineProps<{
            showIcon?: boolean;
            showButtonBar?: boolean;
            dateFormat?: string;
            placeholder?: string;
            inline?: boolean;
            disabled?: boolean;
            class?: string;
        }>(),
        { showIcon: false, showButtonBar: false, dateFormat: 'mm/dd/yy', placeholder: '', inline: false, disabled: false, class: undefined }
    );

    const model = defineModel<Date | null>({ default: null });
    const open = ref(false);
    const view = ref<DatePickerView>('date');
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    // PrimeVue's updateCurrentMetaData: every model change brings the view to the chosen month, or today's.
    function viewDateOf(value: Date | null) {
        const shown = value ?? new Date();
        return viewDateFor(shown.getFullYear(), shown.getMonth() + 1, value);
    }
    // Shallow: CalendarDate has private fields that a deep ref's unwrapped type drops.
    const viewDate = shallowRef(viewDateOf(model.value));
    watch(model, (value) => {
        viewDate.value = viewDateOf(value);
    });

    // PrimeVue's onOverlayLeave puts the view back to the day grid for the next opening.
    watch(open, (isOpen) => {
        if (!isOpen) view.value = 'date';
    });

    // PrimeVue's onDateSelect: a single pick sets the model (again, for the chosen day) and hides the overlay
    // 150 ms later, so the new selection shows before it goes.
    function onSelect(date: Date): void {
        if (props.disabled) return;
        model.value = date;
        if (props.inline) return;
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            open.value = false;
        }, 150);
    }

    function clear(): void {
        model.value = null;
        open.value = false;
    }

    onBeforeUnmount(() => clearTimeout(hideTimer));

    const label = computed(() => (model.value ? formatDate(model.value, props.dateFormat) : props.placeholder));
</script>

<template>
    <div v-if="props.inline" :class="cn('inline-flex flex-col gap-2 rounded-lg border border-border bg-card p-2', props.class)" data-slot="date-picker" data-inline="true">
        <DatePickerPanel v-model:view-date="viewDate" v-model:view="view" :model-value="model" :disabled="props.disabled" :show-button-bar="props.showButtonBar" @select="onSelect" @clear="clear" />
    </div>
    <Popover v-else v-model:open="open">
        <PopoverTrigger as-child>
            <Button variant="outline" :disabled="props.disabled" :class="cn('w-full justify-between font-normal', !model && 'text-muted-foreground', props.class)" data-slot="date-picker-trigger">
                <span>{{ label }}</span>
                <IconCalendar v-if="props.showIcon" class="size-4 opacity-60" />
            </Button>
        </PopoverTrigger>
        <PopoverContent align="start" class="w-auto p-2" data-slot="date-picker-content">
            <DatePickerPanel v-model:view-date="viewDate" v-model:view="view" :model-value="model" :disabled="props.disabled" :show-button-bar="props.showButtonBar" @select="onSelect" @clear="clear" />
        </PopoverContent>
    </Popover>
</template>
