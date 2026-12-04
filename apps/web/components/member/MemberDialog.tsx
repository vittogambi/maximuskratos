'use client';

import {
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';

export type MemberDialogHandle = {
  showModal: () => void;
  close: () => void;
};

type Props = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
};

export const MemberDialog = forwardRef<MemberDialogHandle, Props>(function MemberDialog(
  { open, onClose, children, initialFocusRef, returnFocusRef, ...aria },
  ref,
) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  const close = useCallback(() => {
    const el = dialogRef.current;
    if (el?.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
    onClose();
    const target = returnFocusRef?.current ?? lastFocusRef.current;
    target?.focus({ preventScroll: true });
  }, [onClose, returnFocusRef]);

  useImperativeHandle(ref, () => ({
    showModal: () => dialogRef.current?.showModal?.(),
    close,
  }));

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      lastFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (typeof el.showModal === 'function') {
        if (!el.open) el.showModal();
      } else {
        el.setAttribute('open', '');
      }
      const focusTarget = initialFocusRef?.current ?? el.querySelector<HTMLElement>('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])');
      focusTarget?.focus({ preventScroll: true });
    } else if (el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open, initialFocusRef]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    function onCancel(e: Event) {
      e.preventDefault();
      close();
    }
    el.addEventListener('cancel', onCancel);
    return () => el.removeEventListener('cancel', onCancel);
  }, [close]);

  return (
    <dialog
      ref={dialogRef}
      className="mk-member-dialog"
      aria-labelledby={aria['aria-labelledby'] ?? titleId}
      aria-describedby={aria['aria-describedby']}
    >
      <div className="mk-m-modal__panel">{children}</div>
    </dialog>
  );
});
