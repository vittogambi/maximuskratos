'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { scrollRouteTop } from '@/lib/scroll-route-top';
import styles from './route-content-frame.module.css';

const FADE_MS = 240;
const HOLD_MS = 900;

let freezeRouteFrameImpl: (() => void) | null = null;

type FrozenRoute = {
  html: string;
  scrolls: Array<{ top: number; left: number }>;
};

/** Capture the current section DOM before the next route replaces it. */
export function freezeRouteFrame(): void {
  freezeRouteFrameImpl?.();
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readScrolls(root: HTMLElement): Array<{ top: number; left: number }> {
  return [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))].map((el) => ({
    top: el.scrollTop,
    left: el.scrollLeft,
  }));
}

function applyScrolls(root: HTMLElement, scrolls: Array<{ top: number; left: number }>): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  nodes.forEach((el, index) => {
    const pos = scrolls[index];
    if (!pos) return;
    el.scrollTop = pos.top;
    el.scrollLeft = pos.left;
  });
}

function routeBusy(root: HTMLElement | null): boolean {
  if (!root) return true;
  const text = root.textContent?.trim() ?? '';
  if (!text) return true;
  if (/^Cargando\b/i.test(text) && text.length < 48) return true;
  return Boolean(
    root.querySelector('[data-route-loading], [data-ready="0"], [data-gate="loading"], .admin-loading'),
  );
}

/**
 * First paint stays hidden until the section is ready, then fades in once.
 * Later navigations keep a DOM snapshot of the previous section until the next is ready.
 */
export function SettledRouteFrame({
  children,
  locationKey,
  pending,
  className,
}: {
  children: ReactNode;
  locationKey: string;
  pending: boolean;
  className?: string;
}) {
  const liveRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const holdStartedRef = useRef(0);
  const frozenFromKeyRef = useRef(locationKey);
  const locationKeyRef = useRef(locationKey);
  const [snapshot, setSnapshot] = useState<FrozenRoute | null>(null);
  const [phase, setPhase] = useState<'boot' | 'idle' | 'hold' | 'fade' | 'settle'>('boot');
  const [routeKey, setRouteKey] = useState(locationKey);
  locationKeyRef.current = locationKey;

  useLayoutEffect(() => {
    freezeRouteFrameImpl = () => {
      const live = liveRef.current;
      if (!live || prefersReducedMotion()) return;
      frozenFromKeyRef.current = locationKeyRef.current;
      holdStartedRef.current = Date.now();
      setSnapshot({ html: live.innerHTML, scrolls: readScrolls(live) });
      setPhase('hold');
    };
    return () => {
      freezeRouteFrameImpl = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!snapshot || !overlayRef.current) return;
    applyScrolls(overlayRef.current, snapshot.scrolls);
  }, [snapshot, phase]);

  useLayoutEffect(() => {
    if (phase !== 'boot') return;
    if (prefersReducedMotion()) {
      setPhase('idle');
      return;
    }
    if (!routeBusy(liveRef.current)) setPhase('settle');
  }, [phase, children]);

  if (!pending && locationKey !== routeKey) {
    setRouteKey(locationKey);
  }

  useEffect(() => {
    if (pending || !snapshot) return;
    if (locationKey !== routeKey) return;
    if (phase === 'idle') setPhase(prefersReducedMotion() ? 'idle' : 'hold');
  }, [pending, snapshot, locationKey, routeKey, phase]);

  useEffect(() => {
    if (phase !== 'boot' && phase !== 'hold') return;
    const incoming = liveRef.current;
    let cancelled = false;

    const release = () => {
      if (cancelled) return;
      if (prefersReducedMotion() || phase === 'hold') {
        if (phase === 'hold') scrollRouteTop();
        setSnapshot(null);
        setPhase('idle');
        return;
      }
      setPhase('settle');
    };

    const tick = () => {
      if (cancelled) return;
      if (phase === 'hold' && locationKeyRef.current === frozenFromKeyRef.current) return;
      const waited = Date.now() - (phase === 'boot' ? 0 : holdStartedRef.current);
      if (phase === 'boot') {
        if (!routeBusy(incoming)) release();
        return;
      }
      if (!routeBusy(incoming) || waited >= HOLD_MS) release();
    };

    tick();
    const observer = new MutationObserver(tick);
    if (incoming) {
      observer.observe(incoming, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-busy', 'data-ready', 'data-gate', 'data-route-loading'],
      });
    }
    const timeout = phase === 'hold' ? window.setTimeout(release, HOLD_MS) : 0;
    return () => {
      cancelled = true;
      observer.disconnect();
      if (timeout) window.clearTimeout(timeout);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'settle') return;
    const id = window.setTimeout(() => {
      setSnapshot(null);
      setPhase('idle');
    }, FADE_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const hideLive = phase === 'boot' || Boolean(snapshot);
  const liveClass = [
    hideLive ? styles.incomingHold : '',
    phase === 'settle' ? styles.incomingFade : '',
  ]
    .filter(Boolean)
    .join(' ');
  const holding = phase === 'boot' || phase === 'hold';

  return (
    <div
      className={[styles.frame, className].filter(Boolean).join(' ')}
      data-route-hold={holding ? '1' : undefined}
      suppressHydrationWarning
    >
      <div ref={liveRef} data-route-live="" className={liveClass || undefined}>
        {children}
      </div>
      {snapshot ? (
        <div
          ref={overlayRef}
          data-route-overlay=""
          className={styles.overlay}
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: snapshot.html }}
        />
      ) : null}
    </div>
  );
}
