'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';

type LeaveGuardContextValue = {
  setDirty: (dirty: boolean) => void;
  requestLeave: (proceed: () => void) => void;
};

const LeaveGuardContext = createContext<LeaveGuardContextValue | null>(null);

export function useLeaveGuard(dirty: boolean) {
  const ctx = useContext(LeaveGuardContext);
  useEffect(() => {
    if (!ctx) return;
    ctx.setDirty(dirty);
    return () => ctx.setDirty(false);
  }, [ctx, dirty]);
}

export function useLeaveConfirm() {
  const ctx = useContext(LeaveGuardContext);
  return ctx?.requestLeave ?? ((proceed: () => void) => proceed());
}

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const dirtyRef = useRef(false);
  const pendingHrefRef = useRef<string | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const requestLeave = useCallback((proceed: () => void) => {
    if (!dirtyRef.current) {
      proceed();
      return;
    }
    pendingHrefRef.current = null;
    pendingActionRef.current = proceed;
    setConfirmOpen(true);
  }, []);

  const value = useMemo(() => ({ setDirty, requestLeave }), [setDirty, requestLeave]);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a');
      if (!anchor || anchor.getAttribute('target') === '_blank') return;
      let path = '';
      try {
        path = new URL(anchor.href, window.location.origin).pathname;
      } catch {
        return;
      }
      if (path === window.location.pathname) return;
      if (!path.startsWith('/')) return;
      event.preventDefault();
      event.stopPropagation();
      pendingActionRef.current = null;
      pendingHrefRef.current = anchor.href;
      setConfirmOpen(true);
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  function dismissConfirm() {
    setConfirmOpen(false);
    pendingHrefRef.current = null;
    pendingActionRef.current = null;
  }

  function leaveWithoutSaving() {
    dirtyRef.current = false;
    setConfirmOpen(false);
    const action = pendingActionRef.current;
    const href = pendingHrefRef.current;
    pendingActionRef.current = null;
    pendingHrefRef.current = null;
    if (action) {
      action();
      return;
    }
    if (href) window.location.href = href;
  }

  return (
    <LeaveGuardContext.Provider value={value}>
      {children}
      <BottomSheet
        open={confirmOpen}
        onOpenChange={(next) => {
          if (!next) dismissConfirm();
        }}
        title="Tienes cambios sin guardar"
        description="Si sales ahora, se pierde lo que no guardaste."
        actions={(
          <>
            <Button variant="primary" block onClick={dismissConfirm}>
              Seguir editando
            </Button>
            <Button variant="ghost" block onClick={leaveWithoutSaving}>
              Salir sin guardar
            </Button>
          </>
        )}
      />
    </LeaveGuardContext.Provider>
  );
}
