'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useSurfaceContainer } from './surface';
import styles from './BottomSheet.module.css';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons. On mobile they stack at full width; on desktop they sit in a row, primary first from the right. */
  actions?: ReactNode;
  /** Where focus goes on close when the sheet was not opened by its own trigger, for example a menu item. */
  finalFocus?: RefObject<HTMLElement | null>;
  /** Full-height editor on mobile. Default remains a compact sheet. */
  size?: 'default' | 'full';
};

/** Modal task on mobile: a sheet anchored to the bottom edge. On 768 px and up, a centered dialog. */
export function BottomSheet({ open, onOpenChange, title, description, children, actions, finalFocus, size = 'default' }: Props) {
  const container = useSurfaceContainer();
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => {
      if (contentRef.current) contentRef.current.scrollTop = 0;
    });
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup} data-size={size} finalFocus={finalFocus}>
          <div className={styles.header}>
            <span className={styles.handle} aria-hidden="true" />
            <div className={styles.headerRow}>
              <div className={styles.headerCopy}>
                <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                {description ? <Dialog.Description className={styles.description}>{description}</Dialog.Description> : null}
              </div>
              <Dialog.Close className={styles.closeBtn} aria-label="Cerrar">
                <X size={20} aria-hidden="true" />
              </Dialog.Close>
            </div>
          </div>
          {children ? (
            <div
              ref={contentRef}
              className={styles.content}
              onFocusCapture={(event) => {
                const target = event.target;
                if (
                  target instanceof HTMLInputElement ||
                  target instanceof HTMLTextAreaElement ||
                  target instanceof HTMLSelectElement
                ) {
                  window.requestAnimationFrame(() => {
                    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                  });
                }
              }}
            >
              {children}
            </div>
          ) : null}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
