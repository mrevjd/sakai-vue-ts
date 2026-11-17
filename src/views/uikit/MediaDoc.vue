<script setup lang="ts">
    import { onMounted, ref } from 'vue';
    import Carousel, { type CarouselResponsiveOption } from '@/components/Carousel.vue';
    import Galleria, { type GalleriaItem } from '@/components/Galleria.vue';
    import ImagePreview from '@/components/ImagePreview.vue';
    import { Badge, type BadgeVariants } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { IconHeart, IconShoppingCart } from '@/components/icons';
    import { PhotoService } from '@/service/PhotoService';
    import { ProductService } from '@/service/ProductService';
    import type { Photo, Product } from '@/service/types';

    const products = ref<Product[]>([]);
    const images = ref<GalleriaItem[]>([]);
    const galleriaResponsiveOptions = ref<{ breakpoint: string; numVisible: number }[]>([
        {
            breakpoint: '1024px',
            numVisible: 5
        },
        {
            breakpoint: '960px',
            numVisible: 4
        },
        {
            breakpoint: '768px',
            numVisible: 3
        },
        {
            breakpoint: '560px',
            numVisible: 1
        }
    ]);
    const carouselResponsiveOptions = ref<CarouselResponsiveOption[]>([
        {
            breakpoint: '1024px',
            numVisible: 3,
            numScroll: 3
        },
        {
            breakpoint: '768px',
            numVisible: 2,
            numScroll: 2
        },
        {
            breakpoint: '560px',
            numVisible: 1,
            numScroll: 1
        }
    ]);

    onMounted(() => {
        ProductService.getProductsSmall().then((data: Product[]) => (products.value = data));
        PhotoService.getImages().then((data: Photo[]) => (images.value = data));
    });

    function getSeverity(status: string): BadgeVariants['variant'] {
        switch (status) {
            case 'INSTOCK':
                return 'success';

            case 'LOWSTOCK':
                return 'warning';

            case 'OUTOFSTOCK':
                return 'destructive';

            default:
                return 'default';
        }
    }
</script>

<template>
    <div class="card">
        <div class="font-semibold text-xl mb-4">Carousel</div>
        <Carousel :value="products" :num-visible="3" :num-scroll="3" :responsive-options="carouselResponsiveOptions">
            <template #item="slotProps">
                <div class="border border-border rounded-lg m-2 p-4">
                    <div class="mb-4">
                        <div class="relative mx-auto">
                            <img :src="'https://primefaces.org/cdn/primevue/images/product/' + slotProps.data.image" :alt="slotProps.data.name" class="w-full rounded" />
                            <div class="absolute left-1 top-1">
                                <Badge :variant="getSeverity(slotProps.data.inventoryStatus)">{{ slotProps.data.inventoryStatus }}</Badge>
                            </div>
                        </div>
                    </div>
                    <div class="mb-4 font-medium">{{ slotProps.data.name }}</div>
                    <div class="flex justify-between items-center">
                        <div class="mt-0 font-semibold text-xl">${{ slotProps.data.price }}</div>
                        <span class="flex gap-2">
                            <Button variant="outline" size="icon" aria-label="Add to favourites"><IconHeart /></Button>
                            <Button size="icon" aria-label="Add to cart"><IconShoppingCart /></Button>
                        </span>
                    </div>
                </div>
            </template>
        </Carousel>
    </div>

    <div class="card">
        <div class="font-semibold text-xl mb-4">Image</div>
        <ImagePreview src="https://primefaces.org/cdn/primevue/images/galleria/galleria10.jpg" alt="Image" width="250" />
    </div>

    <div class="card">
        <div class="font-semibold text-xl mb-4">Galleria</div>
        <Galleria :value="images" :responsive-options="galleriaResponsiveOptions" :num-visible="5" container-style="max-width: 640px">
            <template #item="slotProps">
                <img :src="slotProps.item.itemImageSrc" :alt="slotProps.item.alt" style="width: 100%" />
            </template>
            <template #thumbnail="slotProps">
                <img :src="slotProps.item.thumbnailImageSrc" :alt="slotProps.item.alt" />
            </template>
        </Galleria>
    </div>
</template>
