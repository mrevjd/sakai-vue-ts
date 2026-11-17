import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick } from 'vue';
import { tracked, unmountTracked } from '@/test/tracked';
import FileUpload from './FileUpload.vue';

// PrimeVue 4.5.5 FileUpload behaviour (primevue/fileupload/index.mjs), each case checked against main's
// /uikit/file in Chromium where the page reaches it.

function file(name: string, type: string, size: number): File {
    return new File([new Uint8Array(size)], name, { type });
}

beforeEach(() => {
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() });
});

afterEach(() => {
    unmountTracked();
    vi.unstubAllGlobals();
});

type Wrapper = ReturnType<typeof mount>;
type Exposed = { upload: () => void };

async function choose(wrapper: Wrapper, files: File[]): Promise<void> {
    const input = wrapper.get('input[type=file]').element as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    await wrapper.get('input[type=file]').trigger('change');
    await nextTick();
}

function rowNames(wrapper: Wrapper): string[] {
    return wrapper.findAll('[data-slot=file-upload-file]').map((row) => row.get('[data-slot=file-upload-file-name]').text());
}

// A raw dispatch, so the test can read defaultPrevented the way the browser decides whether the zone is a drop target.
function drag(wrapper: Wrapper, type: string, files: File[]): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files, types: ['Files'], items: [] } });
    wrapper.get('[data-slot=file-upload-content]').element.dispatchEvent(event);
    return event;
}

describe('FileUpload upload keeps the selection (B95)', () => {
    it('advanced: the file list survives Upload and Upload stays enabled', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 10), file('b.png', 'image/png', 20)]);
        await wrapper.get('[data-slot=file-upload-upload]').trigger('click');
        expect((wrapper.emitted('uploader')![0]![0] as { files: File[] }).files.map((f) => f.name)).toEqual(['a.png', 'b.png']);
        expect(rowNames(wrapper)).toEqual(['a.png', 'b.png']);
        expect(wrapper.get('[data-slot=file-upload-upload]').attributes('disabled')).toBeUndefined();
        await wrapper.get('[data-slot=file-upload-upload]').trigger('click');
        expect(wrapper.emitted('uploader')).toHaveLength(2);
    });

    it('basic: the file label keeps the name after the exposed upload()', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic' } }));
        await choose(wrapper, [file('one.png', 'image/png', 10)]);
        (wrapper.vm as unknown as Exposed).upload();
        await nextTick();
        expect(wrapper.emitted('uploader')).toHaveLength(1);
        expect(wrapper.get('[data-slot=file-upload-file-label]').text()).toBe('one.png');
    });
});

describe('FileUpload de-duplication (B96)', () => {
    it('lists a file chosen twice once, keyed on name, type and size', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 10)]);
        await choose(wrapper, [file('a.png', 'image/png', 10), file('b.png', 'image/png', 20), file('a.png', 'image/png', 11)]);
        expect(rowNames(wrapper)).toEqual(['a.png', 'b.png', 'a.png']);
        expect((wrapper.emitted('select')![1]![0] as { files: File[] }).files.map((f) => `${f.name}:${f.size}`)).toEqual(['a.png:10', 'b.png:20', 'a.png:11']);
    });

    it('drops a duplicate inside one batch and does not validate it again', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true, maxFileSize: 5 } }));
        await choose(wrapper, [file('ok.txt', 'text/plain', 1), file('ok.txt', 'text/plain', 1)]);
        expect(rowNames(wrapper)).toEqual(['ok.txt']);
        expect(wrapper.findAll('[data-slot=file-upload-message]')).toHaveLength(0);
    });
});

describe('FileUpload pending badge (B97)', () => {
    it('marks every selected file row Pending with the warn severity', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 10), file('b.png', 'image/png', 20)]);
        const badges = wrapper.findAll('[data-slot=file-upload-file] [data-slot=badge]');
        expect(badges.map((badge) => badge.text())).toEqual(['Pending', 'Pending']);
        expect(badges.map((badge) => badge.attributes('data-variant'))).toEqual(['warning', 'warning']);
    });
});

describe('FileUpload basic mode label (B98)', () => {
    it('keeps a stable Choose label on a primary button and shows No file chosen, then the name', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic' } }));
        const button = wrapper.get('[data-slot=file-upload-choose]');
        expect(button.text()).toBe('Choose');
        expect(button.attributes('data-variant')).toBeUndefined();
        expect(wrapper.get('[data-slot=file-upload-file-label]').text()).toBe('No file chosen');
        await choose(wrapper, [file('a.png', 'image/png', 10)]);
        expect(wrapper.get('[data-slot=file-upload-choose]').text()).toBe('Choose');
        expect(wrapper.get('[data-slot=file-upload-file-label]').text()).toBe('a.png');
    });

    it('shows N files when multiple files are chosen', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic', multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 10), file('b.png', 'image/png', 20)]);
        expect(wrapper.get('[data-slot=file-upload-file-label]').text()).toBe('2 files');
    });

    it('renders no file label when auto is set', () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic', auto: true } }));
        expect(wrapper.find('[data-slot=file-upload-file-label]').exists()).toBe(false);
    });
});

describe('FileUpload empty state (B99)', () => {
    it('shows nothing in the empty content area without an empty slot', () => {
        const wrapper = tracked(mount(FileUpload));
        expect(wrapper.get('[data-slot=file-upload-content]').text()).toBe('');
        expect(wrapper.get('[data-slot=file-upload-content]').find('svg').exists()).toBe(false);
    });

    it('renders the empty slot only while no file is chosen', async () => {
        const wrapper = tracked(mount(FileUpload, { slots: { empty: () => h('span', 'Drop here') } }));
        expect(wrapper.get('[data-slot=file-upload-content]').text()).toBe('Drop here');
        await choose(wrapper, [file('a.png', 'image/png', 10)]);
        expect(wrapper.get('[data-slot=file-upload-content]').text()).not.toContain('Drop here');
    });
});

describe('FileUpload drag and drop (B100)', () => {
    it('single mode without a file accepts the drag, highlights on dragover and takes a one-file drop', async () => {
        const wrapper = tracked(mount(FileUpload));
        expect(drag(wrapper, 'dragenter', [file('a.png', 'image/png', 1)]).defaultPrevented).toBe(true);
        expect(drag(wrapper, 'dragover', [file('a.png', 'image/png', 1)]).defaultPrevented).toBe(true);
        await nextTick();
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('true');
        expect(drag(wrapper, 'drop', [file('a.png', 'image/png', 1)]).defaultPrevented).toBe(true);
        await nextTick();
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('false');
        expect(rowNames(wrapper)).toEqual(['a.png']);
    });

    it('single mode ignores a drop of more than one file', async () => {
        const wrapper = tracked(mount(FileUpload));
        drag(wrapper, 'dragover', [file('a.png', 'image/png', 1), file('b.png', 'image/png', 1)]);
        const drop = drag(wrapper, 'drop', [file('a.png', 'image/png', 1), file('b.png', 'image/png', 1)]);
        await nextTick();
        expect(drop.defaultPrevented).toBe(true);
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('false');
        expect(rowNames(wrapper)).toEqual([]);
        expect(wrapper.emitted('select')).toBeUndefined();
    });

    it('single mode with a file chosen leaves dragenter and dragover alone and does not highlight', async () => {
        const wrapper = tracked(mount(FileUpload));
        await choose(wrapper, [file('a.png', 'image/png', 1)]);
        expect(drag(wrapper, 'dragenter', [file('b.png', 'image/png', 1)]).defaultPrevented).toBe(false);
        expect(drag(wrapper, 'dragover', [file('b.png', 'image/png', 1)]).defaultPrevented).toBe(false);
        await nextTick();
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('false');
    });

    it('multiple mode accepts dragover with files chosen, and dragleave clears the highlight', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 1)]);
        expect(drag(wrapper, 'dragover', [file('b.png', 'image/png', 1)]).defaultPrevented).toBe(true);
        await nextTick();
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('true');
        drag(wrapper, 'dragleave', []);
        await nextTick();
        expect(wrapper.get('[data-slot=file-upload-content]').attributes('data-highlight')).toBe('false');
    });

    it('disabled ignores the whole drag', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true, disabled: true } }));
        expect(drag(wrapper, 'dragover', [file('a.png', 'image/png', 1)]).defaultPrevented).toBe(false);
        expect(drag(wrapper, 'drop', [file('a.png', 'image/png', 1)]).defaultPrevented).toBe(false);
        await nextTick();
        expect(rowNames(wrapper)).toEqual([]);
    });
});

describe('FileUpload basic mode rejection (B101) and messages', () => {
    it('a rejected new file clears the earlier one and shows its message above the button', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic', accept: 'image/*', maxFileSize: 1000 } }));
        await choose(wrapper, [file('ok.png', 'image/png', 10)]);
        await choose(wrapper, [file('big.png', 'image/png', 5000)]);
        expect(wrapper.get('[data-slot=file-upload-file-label]').text()).toBe('No file chosen');
        const message = wrapper.get('[data-slot=file-upload-message]');
        expect(message.text()).toBe('big.png: Invalid file size, file size should be smaller than 1000 B.');
        expect(message.attributes('role')).toBe('alert');
        expect(message.attributes('aria-live')).toBe('assertive');
        // PrimeVue draws the messages before the choose button.
        const order = [...wrapper.get('[data-slot=file-upload]').element.querySelectorAll('[data-slot=file-upload-message], [data-slot=file-upload-choose]')].map((el) => el.getAttribute('data-slot'));
        expect(order).toEqual(['file-upload-message', 'file-upload-choose']);
        await choose(wrapper, [file('ok.png', 'image/png', 10)]);
        expect(wrapper.findAll('[data-slot=file-upload-message]')).toHaveLength(0);
    });
});

describe('FileUpload maxFileSize 0 (B102)', () => {
    it('treats a zero limit as no limit', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { maxFileSize: 0 } }));
        await choose(wrapper, [file('a.bin', 'application/octet-stream', 5000)]);
        expect(rowNames(wrapper)).toEqual(['a.bin']);
        expect(wrapper.findAll('[data-slot=file-upload-message]')).toHaveLength(0);
    });
});

describe('FileUpload select and markup parity', () => {
    it('emits select even when every file is rejected, with the current list', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true, accept: 'image/*' } }));
        await choose(wrapper, [file('a.pdf', 'application/pdf', 1)]);
        expect(wrapper.emitted('select')).toHaveLength(1);
        expect((wrapper.emitted('select')![0]![0] as { files: File[]; originalEvent: Event }).files).toEqual([]);
        expect((wrapper.emitted('select')![0]![0] as { originalEvent: Event }).originalEvent).toBeInstanceOf(Event);
    });

    it('draws the thumbnail as a presentational image and the progress bar without a value', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { multiple: true } }));
        await choose(wrapper, [file('a.png', 'image/png', 10)]);
        const thumbnail = wrapper.get('[data-slot=file-upload-file] img');
        expect(thumbnail.attributes('role')).toBe('presentation');
        expect(thumbnail.attributes('alt')).toBe('a.png');
        expect(wrapper.get('[data-slot=file-upload-content] [role=progressbar]').attributes('aria-valuenow')).toBeUndefined();
    });
});

describe('FileUpload basic choose button activation', () => {
    function inputClicks(wrapper: Wrapper): ReturnType<typeof vi.fn> {
        const spy = vi.fn();
        (wrapper.get('input[type=file]').element as HTMLInputElement).click = spy;
        return spy;
    }

    it('opens the picker on a primary-button mouseup, as PrimeVue does, and not again on the click that follows', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic' } }));
        const clicks = inputClicks(wrapper);
        const button = wrapper.get('[data-slot=file-upload-choose]');
        await button.trigger('mouseup', { button: 2 });
        expect(clicks).not.toHaveBeenCalled();
        await button.trigger('mouseup', { button: 0 });
        expect(clicks).toHaveBeenCalledTimes(1);
        // VTU cannot set detail, which the browser fills with the click count (0 for a keyboard activation).
        button.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
        await nextTick();
        expect(clicks).toHaveBeenCalledTimes(1);
    });

    it('opens the picker on a keyboard activation (click with detail 0), which covers Enter and Space', async () => {
        const wrapper = tracked(mount(FileUpload, { props: { mode: 'basic' } }));
        const clicks = inputClicks(wrapper);
        wrapper.get('[data-slot=file-upload-choose]').element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
        await nextTick();
        expect(clicks).toHaveBeenCalledTimes(1);
    });
});
