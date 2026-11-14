import type { PrimitiveProps } from 'reka-ui';
import type { ButtonHTMLAttributes, HTMLAttributes } from 'vue';
import type { ButtonVariants } from '@/components/ui/button';

/**
 * What a `*ButtonProps` option of a ported component binds on the shadcn Button: its own props (variant, size, class,
 * as, asChild) and native button attributes. PrimeVue Button props such as severity, outlined, text, rounded or raised
 * are not part of it, so passing one fails type-check instead of landing on the element as a stray attribute.
 */
export type ShadcnButtonProps = PrimitiveProps & {
    variant?: ButtonVariants['variant'];
    size?: ButtonVariants['size'];
    class?: HTMLAttributes['class'];
} & Omit<ButtonHTMLAttributes, 'class'>;
