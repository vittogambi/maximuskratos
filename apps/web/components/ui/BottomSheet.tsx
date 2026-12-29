'use client';

import { Dialog } from '@base-ui/react/dialog';
import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { BottomSheetPortalContext } from './bottom-sheet-portal';
import { useSurfaceContainer } from './surface';
import styles from './BottomSheet.module.css';

function BottomSheetPortalHost({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <BottomSheetPortalContext.Provider value={host}>
      <div ref={setHost} className={styles.portalHost}>
        {children}
      </div>
    </BottomSheetPortalContext.Provider>
  );
}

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
  /** Wider centered dialog on desktop (capture flows). `catalog`: fixed chrome + child scroll (AddActivitySheet). `confirm`: compact leave or confirm, editorial. */
  layout?: 'default' | 'wide' | 'catalog' | 'help' | 'confirm';
  /** `panel`: child owns vertical scroll; content area does not scroll. */
  contentInset?: 'default' | 'panel';
  /** Raised layer for a sheet above another open sheet. */
  elevation?: 'default' | 'raised';
  /** Returns to the previous step inside the same sheet. */
  onBack?: () => void;
  /** Lets the caller keep or restore the content scroll position. */
  contentRef?: RefObject<HTMLDivElement | null>;
};

/** Modal task on mobile: a sheet anchored to the bottom edge. On 768 px and up, a centered dialog. */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  finalFocus,
  size = 'default',
  layout = 'default',
  contentInset = 'default',
  elevation = 'default',
  onBack,
  contentRef: contentRefProp,
}: Props) {
  const container = useSurfaceContainer();
  const localContentRef = useRef<HTMLDivElement>(null);
  const contentRef = contentRefProp ?? localContentRef;

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => {
      if (contentRef.current) contentRef.current.scrollTop = 0;
    });
  }, [open, contentRef]);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={styles.backdrop} data-elevation={elevation} />
        <Dialog.Popup
          className={styles.popup}
          data-size={size}
          data-layout={layout}
          data-content-inset={contentInset}
          data-elevation={elevation}
          finalFocus={finalFocus}
        >
          <BottomSheetPortalHost>
          <div className={styles.header}>
            <span className={styles.handle} aria-hidden="true" />
            <div className={styles.headerRow}>
              {onBack ? (
                <button type="button" className={styles.backBtn} aria-label="Volver" onClick={onBack}>
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
              ) : null}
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
              data-inset={contentInset}
              onFocusCapture={(event) => {
                const target = event.target;
                if (
                  target instanceof HTMLInputElement ||
                  target instanceof HTMLTextAreaElement ||
                  target instanceof HTMLSelectElement
                ) {
                  window.requestAnimationFrame(() => {
                    if (typeof target.scrollIntoView === 'function') {
                      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                    }
                  });
                }
              }}
            >
              {children}
            </div>
          ) : null}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
          </BottomSheetPortalHost>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
