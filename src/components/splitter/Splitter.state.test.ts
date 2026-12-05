import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { spyListeners } from '@/test/listeners';
import { layout, type MountedSplitter, mountSplitter, mouse } from '@/test/splitter';
import { unmountTracked } from '@/test/tracked';

let warn: ReturnType<typeof vi.spyOn>;
const realSession = Object.getOwnPropertyDescriptor(window, 'sessionStorage')!;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    unmountTracked();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'sessionStorage', realSession);
    sessionStorage.clear();
    localStorage.clear();
    document.body.innerHTML = '';
});

// A browser with storage blocked throws a SecurityError as soon as window.sessionStorage is read.
function blockSessionStorage(): void {
    Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        get() {
            throw new DOMException('The operation is insecure.', 'SecurityError');
        }
    });
}

function drag(handles: MountedSplitter) {
    layout(handles.root(), handles.panelEls(), [300, 696], 1000);
    mouse(handles.gutters()[0]!, 'mousedown', 300);
    mouse(document, 'mousemove', 400);
    mouse(document, 'mouseup', 400);
}

describe('Splitter state', () => {
    it('saves the sizes under stateKey at the end of a resize and restores them on mount', () => {
        const first = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
        drag(first);
        const saved = JSON.parse(sessionStorage.getItem('split')!) as number[];
        expect(saved[0]).toBe(40);
        expect(saved[1]).toBeCloseTo(59.6);
        first.wrapper.unmount();
        const second = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
        expect(second.panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(40% - 4px)', 'calc(59.6% - 4px)']);
        expect(warn).not.toHaveBeenCalled();
    });

    it('uses localStorage when stateStorage is local, and resetState goes back to the declared sizes', () => {
        localStorage.setItem('split', JSON.stringify([20, 80]));
        const { panelEls, splitter } = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split', stateStorage: 'local' });
        expect(panelEls()[0]!.style.flexBasis).toBe('calc(20% - 4px)');
        localStorage.clear();
        (splitter.vm as unknown as { resetState(): void }).resetState();
        expect(panelEls()[0]!.style.flexBasis).toBe('calc(30% - 4px)');
    });

    describe('restoring falls back to the declared sizes', () => {
        it.each([
            ['is not JSON', '{not json'],
            ['is not an array', JSON.stringify({ 0: 20, 1: 80 })],
            ['has fewer sizes than panels', JSON.stringify([20])],
            ['has more sizes than panels', JSON.stringify([20, 30, 50])],
            ['holds a size that is not a number', JSON.stringify([20, 'eighty'])]
        ])('when the stored value %s', async (_case, stored) => {
            sessionStorage.setItem('split', stored);
            const { panelEls, handles } = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
            await nextTick();
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(30% - 4px)', 'calc(70% - 4px)']);
            expect(handles()[0]!.getAttribute('aria-valuenow')).toBe('30.0000');
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it('when reading storage throws', () => {
            blockSessionStorage();
            const { panelEls } = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
            expect(panelEls().map((p) => p.style.flexBasis)).toEqual(['calc(30% - 4px)', 'calc(70% - 4px)']);
            expect(warn).toHaveBeenCalledTimes(1);
        });
    });

    describe('a failed save still ends the resize', () => {
        it.each([
            [
                'setItem throws a quota error',
                () => {
                    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
                        throw new DOMException('Quota exceeded', 'QuotaExceededError');
                    });
                }
            ],
            ['storage access throws', blockSessionStorage]
        ])('when %s', async (_case, breakStorage) => {
            const listeners = spyListeners();
            const handles = mountSplitter([{ size: 30 }, { size: 70 }], { stateKey: 'split' });
            breakStorage();
            drag(handles);
            await nextTick();
            expect(handles.splitter.emitted('resizeend')).toHaveLength(1);
            expect(handles.root().getAttribute('data-resizing')).toBeNull();
            expect(handles.root().classList).not.toContain('select-none');
            expect(listeners.leaked(['mousemove', 'mouseup'], [document])).toEqual([]);
            // The drag itself stands.
            expect(handles.panelEls()[0]!.style.flexBasis).toBe('calc(40% - 4px)');
            expect(warn).toHaveBeenCalledTimes(1);
            listeners.restore();
        });
    });
});
