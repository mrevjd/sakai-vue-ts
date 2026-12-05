<script setup lang="ts">
    import { PopoverContent } from '@/components/ui/popover';

    // The panel of PrimeVue 4.5.5's Popover (popover/Popover.vue) on the vendored PopoverContent, whose props, attributes
    // and listeners pass straight through. Two focus rules differ from Reka's: opening focuses only an [autofocus]
    // element inside (PrimeVue's focus()), where Reka moves focus to the first tabbable, so a Tab from the trigger walks
    // on through the page as on the original; and focus moving out does not hide the panel, as PrimeVue hides only on an
    // outside click, scroll, resize or Escape. Once focus is inside, FocusScope's loop wraps Tab at the first and last
    // control, as PrimeVue's FocusTrap directive on the panel does.
    function onOpenAutoFocus(event: Event): void {
        event.preventDefault();
        (event.target as HTMLElement).querySelector<HTMLElement>('[autofocus]')?.focus();
    }

    function preventDismiss(event: Event): void {
        event.preventDefault();
    }
</script>

<template>
    <PopoverContent @open-auto-focus="onOpenAutoFocus" @focus-outside="preventDismiss"><slot /></PopoverContent>
</template>
