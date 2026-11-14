<script setup lang="ts">
    import { h, onMounted, ref } from 'vue';
    import { createColumns, DataTable } from '@/components/data-table';
    import { Button } from '@/components/ui/button';
    import { IconSearch } from '@/components/icons';
    import { ProductService } from '@/service/ProductService';
    import type { Product } from '@/service/types';
    import { formatCurrency } from '@/utils/currency';

    type Row = Product & Record<string, unknown>;

    const products = ref<Row[]>([]);

    // The original's Column widths, on the header and body cells as PrimeVue puts a Column style.
    const width = (value: string) => ({ class: value, headerClass: value });

    const helper = createColumns<Row>();
    const columns = helper.columns([
        helper.display({
            id: 'image',
            header: 'Image',
            meta: width('w-[15%]'),
            cell: ({ row }) => h('img', { src: `https://primefaces.org/cdn/primevue/images/product/${row.original.image}`, alt: row.original.image, width: 50, class: 'shadow' })
        }),
        helper.accessor('name', { header: 'Name', meta: width('w-[35%]') }),
        helper.accessor('price', { header: 'Price', cell: (ctx) => formatCurrency(ctx.getValue()), meta: width('w-[35%]') }),
        helper.display({
            id: 'view',
            header: 'View',
            meta: width('w-[15%]'),
            cell: () => h(Button, { variant: 'ghost', size: 'icon-sm', 'aria-label': 'View' }, () => h(IconSearch, { class: 'size-4' }))
        })
    ]);

    onMounted(() => {
        ProductService.getProductsSmall().then((data) => (products.value = data as Row[]));
    });
</script>

<template>
    <div class="card">
        <div class="font-semibold text-xl mb-4">Recent Sales</div>
        <DataTable :columns="columns" :data="products" row-key="id" paginator :page-size="5" />
    </div>
</template>
