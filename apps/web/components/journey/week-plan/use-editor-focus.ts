'use client';

import { useCallback, useEffect, useRef } from 'react';

/** Focus the editor title on open (no keyboard pops up) and give focus back to the control that opened it. */
export function useEditorFocus(open: boolean) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) headingRef.current?.focus({ preventScroll: true });
  }, [open]);

  const rememberTrigger = useCallback(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  const restoreFocus = useCallback((fallback: () => HTMLElement | null) => {
    requestAnimationFrame(() => {
      const trigger = triggerRef.current;
      const target = trigger && trigger.isConnected && !trigger.hasAttribute('disabled') ? trigger : fallback();
      target?.focus();
      triggerRef.current = null;
    });
  }, []);

  return { headingRef, rememberTrigger, restoreFocus };
}
