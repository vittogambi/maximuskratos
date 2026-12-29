'use client';

import { scrollRouteTop } from '@/lib/scroll-route-top';
import { isMiVidaTabPath } from '@/lib/member-nav';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';

const STORAGE_PREFIX = 'mk_scroll:';
const THROTTLE_MS = 200;
const RESTORE_MAX_MS = 2000;

function routeKey(pathname: string, search: string) {
  return `${pathname}${search}`;
}

function readScroll(key: string): number | null {
  if (typeof sessionStorage === 'undefined') return null;
  const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function writeScroll(key: string, y: number) {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(STORAGE_PREFIX + key, String(Math.max(0, Math.round(y))));
}

export function ScrollMemory() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const key = routeKey(pathname, search ? `?${search}` : '');

  const lastKeyRef = useRef(key);
  const throttleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreActiveRef = useRef(false);
  const userScrolledRef = useRef(false);

  useEffect(() => {
    const prevKey = lastKeyRef.current;
    if (prevKey !== key) {
      writeScroll(prevKey, window.scrollY);
      lastKeyRef.current = key;
      userScrolledRef.current = false;
      const prevPath = prevKey.split('?')[0] ?? prevKey;
      if (isMiVidaTabPath(prevPath) && isMiVidaTabPath(pathname)) {
        const saved = readScroll(key);
        window.scrollTo({ top: saved ?? 0, left: 0, behavior: 'auto' });
      } else if (!document.querySelector('[data-route-hold]')) {
        scrollRouteTop();
      }
    }
  }, [key]);

  useEffect(() => {
    function onScroll() {
      if (restoreActiveRef.current) {
        userScrolledRef.current = true;
      }
      if (throttleRef.current) return;
      throttleRef.current = setTimeout(() => {
        throttleRef.current = null;
        writeScroll(key, window.scrollY);
      }, THROTTLE_MS);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (throttleRef.current) clearTimeout(throttleRef.current);
    };
  }, [key]);

  useEffect(() => {
    function tryRestore(targetY: number, started: number) {
      if (userScrolledRef.current) {
        restoreActiveRef.current = false;
        return;
      }
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.min(targetY, Math.max(0, maxY));
      window.scrollTo({ top: y, left: 0, behavior: 'auto' });
      if (Date.now() - started > RESTORE_MAX_MS || Math.abs(window.scrollY - y) < 4) {
        restoreActiveRef.current = false;
        return;
      }
      requestAnimationFrame(() => tryRestore(targetY, started));
    }

    function onPopState() {
      const popKey = routeKey(window.location.pathname, window.location.search);
      const saved = readScroll(popKey);
      if (saved == null) return;
      userScrolledRef.current = false;
      restoreActiveRef.current = true;
      const started = Date.now();
      const main = document.querySelector('.mk-app-content');
      let ro: ResizeObserver | null = null;
      if (main) {
        ro = new ResizeObserver(() => tryRestore(saved, started));
        ro.observe(main);
      }
      tryRestore(saved, started);
      window.setTimeout(() => {
        ro?.disconnect();
        restoreActiveRef.current = false;
      }, RESTORE_MAX_MS + 50);
    }

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return null;
}
