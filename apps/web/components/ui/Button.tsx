import Link from 'next/link';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon' | 'danger';

type Look = {
  size?: 'md' | 'lg';
  /** Full width of the parent. */
  block?: boolean;
  /** Take ink and border from the parent text color, for cards with their own surface. */
  tone?: 'default' | 'inherit';
};

/** An icon-only control has no visible text, so its name is required. */
type VariantProp =
  | { variant: 'icon'; 'aria-label': string }
  | { variant?: Exclude<ButtonVariant, 'icon'> };

export function buttonClassName({
  variant = 'secondary',
  size = 'md',
  block = false,
  tone = 'default',
  className,
}: Look & { variant?: ButtonVariant; className?: string }) {
  return cn(
    styles.button,
    styles[variant],
    size === 'lg' && styles.lg,
    block && styles.block,
    tone === 'inherit' && styles.inherit,
    className,
  );
}

export type ButtonProps = Omit<ComponentPropsWithRef<'button'>, 'type'> &
  Look &
  VariantProp & {
    type?: 'button' | 'submit' | 'reset';
    /** Disables the control and shows progress. Prevents a double submit. */
    loading?: boolean;
    loadingLabel?: ReactNode;
  };

/** Runs an action. Use `ButtonLink` to navigate. */
export function Button({
  variant,
  size,
  block,
  tone,
  loading = false,
  loadingLabel,
  disabled,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={buttonClassName({ variant, size, block, tone, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : null}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
}

export type ButtonLinkProps = ComponentPropsWithRef<typeof Link> & Look & VariantProp;

/** Navigates with the look of a button. */
export function ButtonLink({ variant, size, block, tone, className, ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={buttonClassName({ variant, size, block, tone, className })} />;
}
