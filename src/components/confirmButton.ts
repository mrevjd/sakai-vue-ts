import type { Component } from 'vue';
import type { ButtonVariants } from '@/components/ui/button';
import type { ConfirmOptions } from '@/composables/useConfirm';
import { cn } from '@/lib/utils';

export interface ConfirmButtonBinding {
    label: string;
    icon: Component | undefined;
    variant: ButtonVariants['variant'];
    size: ButtonVariants['size'];
    class: string;
    attrs: Record<string, unknown>;
}

const fallbackLabel = { accept: 'Yes', reject: 'No' } as const;
const fallbackVariant = { accept: 'default', reject: 'outline' } as const;

// The accept or reject button of PrimeVue's ConfirmDialog and ConfirmPopup: acceptLabel, else acceptProps.label, else the
// locale's Yes or No; acceptIcon, else acceptProps.icon; acceptClass beside acceptProps.class; the rest of acceptProps
// bound on the Button.
export function confirmButton(options: ConfirmOptions | null | undefined, kind: 'accept' | 'reject', size: ButtonVariants['size']): ConfirmButtonBinding {
    const props = (kind === 'accept' ? options?.acceptProps : options?.rejectProps) ?? {};
    const { label: propsLabel, icon: propsIcon, variant: propsVariant, size: propsSize, class: propsClass, ...attrs } = props;
    const label = (kind === 'accept' ? options?.acceptLabel : options?.rejectLabel) || propsLabel || fallbackLabel[kind];
    const icon = (kind === 'accept' ? options?.acceptIcon : options?.rejectIcon) ?? propsIcon;
    const variant = propsVariant ?? (kind === 'accept' ? options?.acceptVariant : options?.rejectVariant) ?? fallbackVariant[kind];
    const extraClass = kind === 'accept' ? options?.acceptClass : options?.rejectClass;
    return { label, icon, variant, size: propsSize ?? size, class: cn(extraClass, propsClass), attrs };
}

// PrimeVue's autoFocusAccept and autoFocusReject: accept unless defaultFocus is 'reject'.
export function autofocusesAccept(options: ConfirmOptions | null | undefined): boolean {
    return options?.defaultFocus === undefined || options.defaultFocus === 'accept';
}
