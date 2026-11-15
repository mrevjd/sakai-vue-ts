<script setup lang="ts">
    import { computed, h, onMounted, ref } from 'vue';
    import AppToolbar from '@/components/Toolbar.vue';
    import StarRating from '@/components/StarRating.vue';
    import { createColumns, DataTable } from '@/components/data-table';
    import Dialog from '@/components/Dialog.vue';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import { Input } from '@/components/ui/input';
    import { Label } from '@/components/ui/label';
    import { NumberField, NumberFieldContent, NumberFieldInput } from '@/components/ui/number-field';
    import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
    import SelectContent from '@/components/SelectContent.vue';
    import { Select, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
    import Textarea from '@/components/Textarea.vue';
    import { IconCheck, IconExclamationTriangle, IconPencil, IconPlus, IconSearch, IconTimes, IconTrash, IconUpload } from '@/components/icons';
    import { useToast } from '@/composables/useToast';
    import { ProductService } from '@/service/ProductService';
    import type { Product } from '@/service/types';
    import { formatCurrency } from '@/utils/currency';

    // A created product holds what the dialog set plus the four fields the original assigns, so the rest may be unset.
    type Row = Partial<Product> & Pick<Product, 'id' | 'code' | 'image' | 'inventoryStatus'> & Record<string, unknown>;
    type Draft = Partial<Product>;

    const toast = useToast();
    // Generic SFCs compile to a function type, so InstanceType cannot name the exposed surface; this is the part of it used here.
    const table = ref<{ exportCSV: () => void } | null>(null);

    const products = ref<Row[]>([]);
    const selectedProducts = ref<Row[]>([]);
    const globalFilter = ref('');
    const productDialog = ref(false);
    const deleteProductDialog = ref(false);
    const deleteProductsDialog = ref(false);
    const product = ref<Draft>({});
    const submitted = ref(false);

    const statuses = [
        { label: 'INSTOCK', value: 'INSTOCK' },
        { label: 'LOWSTOCK', value: 'LOWSTOCK' },
        { label: 'OUTOFSTOCK', value: 'OUTOFSTOCK' }
    ] as const;
    const categories = ['Accessories', 'Clothing', 'Electronics', 'Fitness'];

    onMounted(() => {
        ProductService.getProducts().then((data) => (products.value = data as Row[]));
    });

    function statusVariant(status: Product['inventoryStatus']): 'success' | 'warning' | 'destructive' {
        if (status === 'INSTOCK') return 'success';
        if (status === 'LOWSTOCK') return 'warning';
        return 'destructive';
    }

    // The original's Column min-widths, on the header and body cells as PrimeVue puts a Column style, so a narrow
    // viewport scrolls the table sideways instead of squeezing it.
    const minWidth = (width: string) => ({ class: width, headerClass: width });

    const helper = createColumns<Row>();
    const columns = helper.columns([
        helper.accessor('code', { header: 'Code', meta: minWidth('min-w-48') }),
        helper.accessor('name', { header: 'Name', meta: minWidth('min-w-64') }),
        helper.display({
            id: 'image',
            header: 'Image',
            cell: ({ row }) => h('img', { src: `https://primefaces.org/cdn/primevue/images/product/${row.original.image}`, alt: row.original.image, class: 'rounded', style: 'width: 64px' })
        }),
        // The original's formatCurrency returns nothing for any falsy price, so 0 shows a blank cell, not $0.00.
        helper.accessor('price', { header: 'Price', cell: (ctx) => (ctx.getValue() ? formatCurrency(ctx.getValue()) : ''), meta: minWidth('min-w-32') }),
        helper.accessor('category', { header: 'Category', meta: minWidth('min-w-40') }),
        helper.accessor('rating', { header: 'Reviews', cell: (ctx) => h(StarRating, { modelValue: ctx.getValue(), readonly: true }), meta: minWidth('min-w-48') }),
        helper.accessor('inventoryStatus', { header: 'Status', cell: (ctx) => h(Badge, { variant: statusVariant(ctx.getValue()) }, () => ctx.getValue()), meta: minWidth('min-w-48') }),
        helper.display({
            id: 'actions',
            header: '',
            meta: minWidth('min-w-48'),
            cell: ({ row }) =>
                h('div', { class: 'flex gap-2' }, [
                    h(Button, { variant: 'outline', size: 'icon', class: 'rounded-full', 'aria-label': 'Edit', onClick: () => editProduct(row.original) }, () => h(IconPencil, { class: 'size-4' })),
                    h(Button, { variant: 'outline', size: 'icon', class: 'rounded-full text-destructive', 'aria-label': 'Delete', onClick: () => confirmDeleteProduct(row.original) }, () => h(IconTrash, { class: 'size-4' }))
                ])
        })
    ]);

    const hasSelection = computed(() => selectedProducts.value.length > 0);

    function openNew(): void {
        product.value = {};
        submitted.value = false;
        productDialog.value = true;
    }

    function hideDialog(): void {
        productDialog.value = false;
        submitted.value = false;
    }

    function createId(): string {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        return Array.from({ length: 5 }, () => chars.charAt(Math.floor(Math.random() * chars.length))).join('');
    }

    function saveProduct(): void {
        submitted.value = true;
        if (!product.value.name?.trim()) return;

        if (product.value.id) {
            products.value = products.value.map((item) => (item.id === product.value.id ? ({ ...item, ...product.value } as Row) : item));
            toast.add({ severity: 'success', summary: 'Successful', detail: 'Product Updated', life: 3000 });
        } else {
            // The original adds the draft as it stands with only id, code, image and status set, so a category, price
            // or quantity nobody chose stays unset.
            const created: Row = { ...product.value, id: createId(), code: createId(), image: 'product-placeholder.svg', inventoryStatus: product.value.inventoryStatus ?? 'INSTOCK' };
            products.value = [...products.value, created];
            toast.add({ severity: 'success', summary: 'Successful', detail: 'Product Created', life: 3000 });
        }
        productDialog.value = false;
        product.value = {};
    }

    function editProduct(item: Row): void {
        product.value = { ...item };
        productDialog.value = true;
    }

    // The original confirms deletes with two plain Dialogs rather than the confirmation service, which is what lets
    // the message bold the product name and gives each its own buttons.
    function confirmDeleteProduct(item: Row): void {
        product.value = item;
        deleteProductDialog.value = true;
    }

    function deleteProduct(): void {
        products.value = products.value.filter((row) => row.id !== product.value.id);
        deleteProductDialog.value = false;
        product.value = {};
        toast.add({ severity: 'success', summary: 'Successful', detail: 'Product Deleted', life: 3000 });
    }

    function confirmDeleteSelected(): void {
        deleteProductsDialog.value = true;
    }

    function deleteSelectedProducts(): void {
        const ids = new Set(selectedProducts.value.map((row) => row.id));
        products.value = products.value.filter((row) => !ids.has(row.id));
        deleteProductsDialog.value = false;
        selectedProducts.value = [];
        toast.add({ severity: 'success', summary: 'Successful', detail: 'Products Deleted', life: 3000 });
    }

    function exportCSV(): void {
        table.value?.exportCSV();
    }
</script>

<template>
    <div>
        <div class="card">
            <AppToolbar class="mb-6">
                <template #start>
                    <Button variant="secondary" @click="openNew"><IconPlus class="size-4" />New</Button>
                    <Button variant="secondary" :disabled="!hasSelection" @click="confirmDeleteSelected"><IconTrash class="size-4" />Delete</Button>
                </template>
                <template #end>
                    <Button variant="secondary" @click="exportCSV"><IconUpload class="size-4" />Export</Button>
                </template>
            </AppToolbar>

            <DataTable
                ref="table"
                v-model:selection="selectedProducts"
                v-model:global-filter="globalFilter"
                :columns="columns"
                :data="products"
                row-key="id"
                selectable
                selection-column-class="w-12"
                paginator
                :page-size="10"
                :page-size-options="[5, 10, 25]"
                report-template="Showing {first} to {last} of {totalRecords} products"
            >
                <template #header>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="m-0">Manage Products</h4>
                        <div class="relative">
                            <IconSearch class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input v-model="globalFilter" placeholder="Search..." class="pl-8" />
                        </div>
                    </div>
                </template>
            </DataTable>
        </div>

        <!-- sm:max-w-none lets the original's 450px width apply above the phone breakpoint. -->
        <Dialog v-model:visible="productDialog" :style="{ width: '450px' }" class="sm:max-w-none" header="Product Details" :modal="true">
            <div class="flex flex-col gap-6">
                <img v-if="product.image" :src="`https://primefaces.org/cdn/primevue/images/product/${product.image}`" :alt="product.image" class="m-auto block pb-4" />
                <div>
                    <Label for="name" class="mb-3 block font-bold">Name</Label>
                    <Input id="name" v-model.trim="product.name" required autofocus :aria-invalid="submitted && !product.name" />
                    <small v-if="submitted && !product.name" class="text-destructive">Name is required.</small>
                </div>
                <div>
                    <Label for="description" class="mb-3 block font-bold">Description</Label>
                    <Textarea id="description" v-model="product.description" rows="3" />
                </div>
                <div>
                    <Label for="inventoryStatus" class="mb-3 block font-bold">Inventory Status</Label>
                    <Select v-model="product.inventoryStatus">
                        <SelectTrigger id="inventoryStatus" class="w-full"><SelectValue placeholder="Select a Status" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem v-for="status in statuses" :key="status.value" :value="status.value">{{ status.label }}</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div>
                    <span class="mb-4 block font-bold">Category</span>
                    <RadioGroup v-model="product.category" class="grid grid-cols-2 gap-4">
                        <div v-for="category in categories" :key="category" class="flex items-center gap-2">
                            <RadioGroupItem :id="`category-${category}`" :value="category" />
                            <Label :for="`category-${category}`">{{ category }}</Label>
                        </div>
                    </RadioGroup>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <Label for="price" class="mb-3 block font-bold">Price</Label>
                        <!-- InputNumber as the original uses it: no buttons (showButtons is off), no min, the value left-aligned. -->
                        <NumberField id="price" v-model="product.price" :format-options="{ style: 'currency', currency: 'USD', currencyDisplay: 'symbol' }">
                            <NumberFieldContent>
                                <NumberFieldInput class="text-left" />
                            </NumberFieldContent>
                        </NumberField>
                    </div>
                    <div>
                        <Label for="quantity" class="mb-3 block font-bold">Quantity</Label>
                        <NumberField id="quantity" v-model="product.quantity" :step="1" :format-options="{ maximumFractionDigits: 0 }">
                            <NumberFieldContent>
                                <NumberFieldInput class="text-left" />
                            </NumberFieldContent>
                        </NumberField>
                    </div>
                </div>
            </div>
            <template #footer>
                <Button variant="ghost" @click="hideDialog"><IconTimes />Cancel</Button>
                <Button @click="saveProduct"><IconCheck />Save</Button>
            </template>
        </Dialog>

        <Dialog v-model:visible="deleteProductDialog" :style="{ width: '450px' }" class="sm:max-w-none" header="Confirm" :modal="true">
            <div class="flex items-center gap-4">
                <IconExclamationTriangle class="size-8 shrink-0" />
                <span v-if="product"
                    >Are you sure you want to delete <b>{{ product.name }}</b
                    >?</span
                >
            </div>
            <template #footer>
                <Button variant="ghost" @click="deleteProductDialog = false"><IconTimes />No</Button>
                <Button @click="deleteProduct"><IconCheck />Yes</Button>
            </template>
        </Dialog>

        <Dialog v-model:visible="deleteProductsDialog" :style="{ width: '450px' }" class="sm:max-w-none" header="Confirm" :modal="true">
            <div class="flex items-center gap-4">
                <IconExclamationTriangle class="size-8 shrink-0" />
                <span v-if="product">Are you sure you want to delete the selected products?</span>
            </div>
            <template #footer>
                <Button variant="ghost" @click="deleteProductsDialog = false"><IconTimes />No</Button>
                <Button variant="ghost" @click="deleteSelectedProducts"><IconCheck />Yes</Button>
            </template>
        </Dialog>
    </div>
</template>
