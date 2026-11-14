import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptConfirm, closeConfirm, confirmState, hideConfirm, rejectConfirm, useConfirm, type ConfirmOptions } from './useConfirm';

beforeEach(() => {
    closeConfirm();
});

describe('useConfirm', () => {
    it('opens with the given options', () => {
        useConfirm().require({ header: 'Delete?', message: 'Sure?' });
        expect(confirmState.visible).toBe(true);
        expect(confirmState.options?.header).toBe('Delete?');
    });

    it('accept runs the accept callback once and closes', () => {
        const accept = vi.fn();
        const reject = vi.fn();
        useConfirm().require({ message: 'Sure?', accept, reject });
        acceptConfirm();
        expect(accept).toHaveBeenCalledTimes(1);
        expect(reject).not.toHaveBeenCalled();
        expect(confirmState.visible).toBe(false);
        expect(confirmState.options).toBeNull();
    });

    it('reject runs the reject callback and closes', () => {
        const accept = vi.fn();
        const reject = vi.fn();
        useConfirm().require({ message: 'Sure?', accept, reject });
        rejectConfirm();
        expect(reject).toHaveBeenCalledTimes(1);
        expect(accept).not.toHaveBeenCalled();
        expect(confirmState.visible).toBe(false);
    });

    it('close runs neither callback', () => {
        const accept = vi.fn();
        const reject = vi.fn();
        useConfirm().require({ message: 'Sure?', accept, reject });
        useConfirm().close();
        expect(accept).not.toHaveBeenCalled();
        expect(reject).not.toHaveBeenCalled();
        expect(confirmState.visible).toBe(false);
    });

    // Checked by `bun run type-check`: each @ts-expect-error fails the check if the line it covers stops being an error.
    it('types the button props as shadcn Button props, so PrimeVue Button props are rejected', () => {
        const shadcn: ConfirmOptions = { acceptProps: { label: 'Delete', variant: 'destructive', size: 'sm', class: 'w-full', disabled: false }, rejectProps: { variant: 'ghost' } };
        // @ts-expect-error severity is a PrimeVue Button prop
        const severity: ConfirmOptions = { acceptProps: { severity: 'danger' } };
        // @ts-expect-error outlined is a PrimeVue Button prop
        const outlined: ConfirmOptions = { rejectProps: { outlined: true } };
        expect([shadcn, severity, outlined]).toHaveLength(3);
    });

    it('hide runs only onHide and closes, and close skips onHide', () => {
        const accept = vi.fn();
        const reject = vi.fn();
        const onHide = vi.fn();
        useConfirm().require({ message: 'Sure?', accept, reject, onHide });
        hideConfirm();
        expect(onHide).toHaveBeenCalledTimes(1);
        expect(accept).not.toHaveBeenCalled();
        expect(reject).not.toHaveBeenCalled();
        expect(confirmState.visible).toBe(false);
        expect(confirmState.options).toBeNull();
        useConfirm().require({ message: 'Sure?', onHide });
        useConfirm().close();
        expect(onHide).toHaveBeenCalledTimes(1);
    });
});
