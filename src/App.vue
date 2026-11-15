<script setup lang="ts">
    import { TooltipProvider } from '@/components/ui/tooltip';
    import ConfirmDialogHost from '@/components/ConfirmDialogHost.vue';
</script>

<template>
    <!-- One provider for the whole app: a bare Tooltip has no ancestor provider and throws. Its default delay is 0, as
         PrimeVue's tooltips show at once; the pages' own tooltips are the v-tooltip directive. -->
    <TooltipProvider>
        <router-view />
    </TooltipProvider>
    <ConfirmDialogHost />
</template>
