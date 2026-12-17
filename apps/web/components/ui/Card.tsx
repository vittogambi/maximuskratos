import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/utils/cn';
import styles from './Card.module.css';

type CardLook = {
  /** `raised` is the main task or an overlay. `surface` groups quiet content. */
  tone?: 'surface' | 'raised';
  padded?: boolean;
  /** Press and hover feedback. Only for a card that is itself the link or button. */
  interactive?: boolean;
};

/** For a link or button that is the whole card. */
export function cardClassName({ tone = 'surface', padded = false, interactive = false }: CardLook = {}) {
  return cn(styles.card, tone === 'raised' && styles.raised, padded && styles.padded, interactive && styles.interactive);
}

export type CardProps = ComponentPropsWithRef<'div'> & CardLook;

/**
 * Surface over the member canvas. A card can hold a link and a sibling options button.
 * Do not nest a button inside a link.
 */
export function Card({ tone, padded, interactive, className, ...rest }: CardProps) {
  return <div {...rest} className={cn(cardClassName({ tone, padded, interactive }), className)} />;
}
