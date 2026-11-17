<script setup lang="ts">
    import { computed, onBeforeUnmount, ref } from 'vue';
    import { Badge } from '@/components/ui/badge';
    import { Button } from '@/components/ui/button';
    import Message from '@/components/Message.vue';
    import ProgressBar from '@/components/ProgressBar.vue';
    import { IconFile, IconPlus, IconTimes, IconUpload } from '@/components/icons';
    import { cn } from '@/lib/utils';
    import { formatSize, validateFiles, type RejectedFile } from './validate';

    // The upload itself is always the consumer's (PrimeVue's customUpload path): this component only
    // gathers, validates and emits, which is what every demo in the template does.
    const props = withDefaults(
        defineProps<{
            mode?: 'basic' | 'advanced';
            name?: string;
            multiple?: boolean;
            accept?: string;
            maxFileSize?: number;
            auto?: boolean;
            disabled?: boolean;
            chooseLabel?: string;
            uploadLabel?: string;
            cancelLabel?: string;
            customUpload?: boolean;
            class?: string;
        }>(),
        { mode: 'advanced', name: undefined, multiple: false, accept: undefined, maxFileSize: undefined, auto: false, disabled: false, chooseLabel: 'Choose', uploadLabel: 'Upload', cancelLabel: 'Cancel', customUpload: true, class: undefined }
    );

    const emit = defineEmits<{
        select: [payload: { originalEvent: Event; files: File[] }];
        uploader: [payload: { files: File[] }];
        clear: [];
        remove: [payload: { file: File; files: File[] }];
        error: [payload: { messages: string[] }];
    }>();

    defineSlots<{ empty?: () => unknown }>();

    const input = ref<HTMLInputElement | null>(null);
    const files = ref<File[]>([]);
    const rejected = ref<RejectedFile[]>([]);
    const highlight = ref(false);
    const previews = new Map<File, string>();

    const canPreview = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

    function previewOf(file: File): string | undefined {
        if (!canPreview || !file.type.startsWith('image/')) return undefined;
        let url = previews.get(file);
        if (!url) {
            url = URL.createObjectURL(file);
            previews.set(file, url);
        }
        return url;
    }

    function revoke(file: File): void {
        const url = previews.get(file);
        if (url && canPreview) URL.revokeObjectURL(url);
        previews.delete(file);
    }

    function dropAll(): void {
        files.value.forEach(revoke);
        files.value = [];
    }

    const isBasic = computed(() => props.mode === 'basic');
    const hasFiles = computed(() => files.value.length > 0);

    // PrimeVue's isFileSelected key: the same name, type and size is the same file.
    function isSameFile(a: File, b: File): boolean {
        return a.name + a.type + a.size === b.name + b.type + b.size;
    }

    function onFileSelect(event: Event, incoming: File[]): void {
        if (props.disabled) return;
        // PrimeVue's basic mode starts every selection empty, so a rejected file still clears the earlier one.
        if (isBasic.value) dropAll();
        const added: File[] = [];
        const errors: RejectedFile[] = [];
        for (const file of incoming) {
            // A duplicate is skipped before validation, so it adds no message either.
            if ([...files.value, ...added].some((chosen) => isSameFile(chosen, file))) continue;
            const result = validateFiles([file], { accept: props.accept, maxFileSize: props.maxFileSize });
            if (result.rejected.length > 0) errors.push(...result.rejected);
            else added.push(file);
        }
        rejected.value = errors;
        if (errors.length > 0) emit('error', { messages: errors.map((r) => r.message) });
        if (added.length > 0) {
            // Advanced single mode swaps the file. PrimeVue appends here, so its single mode can end up
            // holding several files; the swap is kept and reported rather than copying that.
            if (!props.multiple) dropAll();
            files.value = props.multiple ? [...files.value, ...added] : added.slice(0, 1);
        }
        // PrimeVue emits select on every selection, even one whose files were all rejected or duplicates.
        emit('select', { originalEvent: event, files: files.value });
        if (props.auto && hasFiles.value) upload();
    }

    function onChange(event: Event): void {
        const target = event.target as HTMLInputElement;
        onFileSelect(event, Array.from(target.files ?? []));
        // Reset so choosing the same file again fires change.
        target.value = '';
    }

    function choose(): void {
        input.value?.click();
    }

    // PrimeVue's basic button opens the picker on a primary-button mouseup, so a press that starts
    // elsewhere and ends on the button opens it too; the click that follows a mouse press is ignored.
    function onBasicMouseup(event: MouseEvent): void {
        if (event.button === 0) choose();
    }

    // A keyboard activation is a click with detail 0. PrimeVue only listens for Enter keydown, so Space
    // does nothing there: that keyboard defect is not copied (reported), and both keys open the picker.
    function onBasicClick(event: MouseEvent): void {
        if (event.detail === 0) choose();
    }

    // PrimeVue's customUpload path emits uploader and leaves the selection in place.
    function upload(): void {
        if (!hasFiles.value) return;
        emit('uploader', { files: files.value });
    }

    function clear(): void {
        dropAll();
        rejected.value = [];
        emit('clear');
    }

    function remove(index: number): void {
        if (props.disabled) return;
        const file = files.value[index];
        if (!file) return;
        revoke(file);
        files.value = files.value.filter((_, i) => i !== index);
        emit('remove', { file, files: files.value });
    }

    // PrimeVue's drop zone rules: a drag is taken (and highlighted) only while no file is chosen or in
    // multiple mode, and single mode ignores a drop of anything but one file.
    const acceptsDrag = computed(() => !props.disabled && (!hasFiles.value || props.multiple));

    function onDragEnter(event: DragEvent): void {
        if (!acceptsDrag.value) return;
        event.stopPropagation();
        event.preventDefault();
    }

    function onDragOver(event: DragEvent): void {
        if (!acceptsDrag.value) return;
        highlight.value = true;
        event.stopPropagation();
        event.preventDefault();
    }

    function onDragLeave(): void {
        if (!props.disabled) highlight.value = false;
    }

    function onDrop(event: DragEvent): void {
        if (props.disabled) return;
        highlight.value = false;
        event.stopPropagation();
        event.preventDefault();
        const dropped = Array.from(event.dataTransfer?.files ?? []);
        if (props.multiple || dropped.length === 1) onFileSelect(event, dropped);
    }

    // PrimeVue's basicFileChosenLabel with its locale strings (fileChosenMessage, noFileChosenMessage).
    const fileChosenLabel = computed(() => {
        if (files.value.length === 1) return files.value[0]!.name;
        if (files.value.length > 1) return `${files.value.length} files`;
        return 'No file chosen';
    });

    // One previewOf call per file per change, rather than one each in the row's v-if and :src on every render.
    const fileRows = computed(() => files.value.map((file) => ({ file, preview: previewOf(file) })));

    onBeforeUnmount(() => {
        files.value.forEach(revoke);
    });

    defineExpose({ upload, clear, files });
</script>

<template>
    <div :class="cn('flex flex-col gap-3', props.class)" data-slot="file-upload" :data-mode="props.mode">
        <input ref="input" type="file" class="sr-only" :name="props.name" :multiple="props.multiple" :accept="props.accept" :disabled="props.disabled" tabindex="-1" @change="onChange" />
        <template v-if="isBasic">
            <Message v-for="(item, index) in rejected" :key="`${index}-${item.message}`" severity="error" data-slot="file-upload-message">{{ item.message }}</Message>
            <div class="flex flex-wrap items-center gap-3">
                <Button type="button" :disabled="props.disabled" data-slot="file-upload-choose" @mouseup="onBasicMouseup" @click="onBasicClick"><IconPlus class="size-4" />{{ props.chooseLabel }}</Button>
                <span v-if="!props.auto" data-slot="file-upload-file-label">{{ fileChosenLabel }}</span>
            </div>
        </template>
        <template v-else>
            <div class="flex flex-wrap items-center gap-2 rounded-t-lg border border-border bg-muted/40 p-3" data-slot="file-upload-toolbar">
                <Button type="button" variant="secondary" :disabled="props.disabled" data-slot="file-upload-choose" @click="choose"><IconPlus class="size-4" />{{ props.chooseLabel }}</Button>
                <Button type="button" :disabled="props.disabled || !hasFiles" data-slot="file-upload-upload" @click="upload"><IconUpload class="size-4" />{{ props.uploadLabel }}</Button>
                <Button type="button" variant="outline" :disabled="props.disabled || !hasFiles" data-slot="file-upload-cancel" @click="clear"><IconTimes class="size-4" />{{ props.cancelLabel }}</Button>
            </div>
            <div
                :class="cn('flex flex-col gap-3 rounded-b-lg border border-t-0 border-border p-4 transition-colors', highlight && 'bg-accent')"
                data-slot="file-upload-content"
                :data-highlight="highlight"
                @dragenter="onDragEnter"
                @dragover="onDragOver"
                @dragleave="onDragLeave"
                @drop="onDrop"
            >
                <!-- PrimeVue binds its progress, which the customUpload path never sets, so the bar carries no value. -->
                <ProgressBar v-if="hasFiles" :value="null" :show-value="false" class="h-1.5" />
                <Message v-for="(item, index) in rejected" :key="`${index}-${item.message}`" severity="error" data-slot="file-upload-message">{{ item.message }}</Message>
                <div v-if="hasFiles" class="flex flex-col gap-2">
                    <div v-for="({ file, preview }, index) in fileRows" :key="`${file.name}-${file.size}-${index}`" class="flex flex-wrap items-center gap-4 rounded-lg border border-border p-3" data-slot="file-upload-file">
                        <img v-if="preview" role="presentation" :src="preview" :alt="file.name" class="size-12 shrink-0 rounded object-cover" />
                        <IconFile v-else class="size-8 shrink-0 text-muted-foreground" />
                        <div class="flex min-w-0 flex-col">
                            <span class="truncate font-medium" data-slot="file-upload-file-name">{{ file.name }}</span>
                            <span class="text-sm text-muted-foreground">{{ formatSize(file.size) }}</span>
                        </div>
                        <Badge variant="warning">Pending</Badge>
                        <Button type="button" variant="ghost" size="icon-sm" class="ms-auto" :disabled="props.disabled" :aria-label="`Remove ${file.name}`" @click="remove(index)"><IconTimes class="size-4" /></Button>
                    </div>
                </div>
                <div v-if="$slots.empty && !hasFiles" data-slot="file-upload-empty"><slot name="empty" /></div>
            </div>
        </template>
    </div>
</template>
