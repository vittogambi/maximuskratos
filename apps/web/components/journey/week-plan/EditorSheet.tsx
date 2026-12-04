'use client';

import type { ReactNode, RefObject } from 'react';
import { MemberDialog } from '@/components/member/MemberDialog';
import { Button } from '@/components/ui/Button';
import styles from './EditorSheet.module.css';

type Props = {
  title: string;
  titleId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  children: ReactNode;
  primaryLabel: string;
  onPrimary: () => void;
  removeLabel?: string;
  onRemove?: () => void;
};

export function EditorSheet({
  title,
  titleId,
  headingRef,
  onClose,
  children,
  primaryLabel,
  onPrimary,
  removeLabel,
  onRemove,
}: Props) {
  return (
    <MemberDialog open onClose={onClose} aria-labelledby={titleId} initialFocusRef={headingRef}>
      {/* `mk-wp-sheet` positions the native dialog as a bottom sheet (global :has rule). */}
      <div className="mk-wp-sheet">
        <div className={styles.handle} aria-hidden />
        <div className={styles.bar}>
          <h3 id={titleId} ref={headingRef} tabIndex={-1} className={styles.title}>
            {title}
          </h3>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
        <div className={styles.body} data-editor-body="">{children}</div>
        <div className={styles.foot}>
          <Button variant="primary" size="lg" block onClick={onPrimary}>
            {primaryLabel}
          </Button>
          {onRemove && removeLabel ? (
            <Button variant="danger" block onClick={onRemove}>
              {removeLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </MemberDialog>
  );
}
