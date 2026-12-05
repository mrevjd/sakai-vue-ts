<script setup lang="ts">
    // A country flag from the flag-icons 7.2.3 SVGs copied to public/demo/images/flag (spec 11.6), in place of main's
    // PrimeFaces-hosted sprite and flags.css.
    import { computed } from 'vue';

    const props = withDefaults(defineProps<{ code: string; alt?: string }>(), { alt: 'flag' });

    const src = computed(() => `/demo/images/flag/${props.code.toLowerCase()}.svg`);
</script>

<template>
    <!-- The sprite drew each flag in a 44 by 30 cell: the ratio keeps main's height from a width alone, and cover fills
         the cell with the 4:3 artwork rather than letterboxing it. -->
    <img :src="src" :alt="alt" style="aspect-ratio: 44 / 30; object-fit: cover; vertical-align: middle" />
</template>
