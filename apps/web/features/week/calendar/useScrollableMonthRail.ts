'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { monthListAround, monthStartIso } from './scrollable-month';

export function useScrollableMonthRail(
  active: boolean,
  seedMonthIso: string,
  onVisibleMonth: (monthStartIso: string) => void,
) {
  const [epoch, setEpoch] = useState(() => monthStartIso(seedMonthIso));
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef(new Map<string, HTMLElement>());
  const programScrollRef = useRef(false);
  const pendingScrollRef = useRef<string | null>(null);
  const visibleMonthRef = useRef(monthStartIso(seedMonthIso));

  useEffect(() => {
    if (!active) return;
    const anchor = monthStartIso(seedMonthIso);
    visibleMonthRef.current = anchor;
    pendingScrollRef.current = anchor;
    setEpoch(anchor);
  }, [active, seedMonthIso]);

  const months = useMemo(() => monthListAround(epoch), [epoch]);

  const registerPanel = useCallback((monthIso: string, node: HTMLElement | null) => {
    if (node) panelRefs.current.set(monthIso, node);
    else panelRefs.current.delete(monthIso);
  }, []);

  const scrollToMonth = useCallback((monthIso: string, behavior: ScrollBehavior = 'auto') => {
    const anchor = monthStartIso(monthIso);
    const panel = panelRefs.current.get(anchor);
    const root = scrollRef.current;
    if (!panel || !root) return false;
    programScrollRef.current = true;
    root.scrollTo({ top: panel.offsetTop, behavior });
    window.setTimeout(() => {
      programScrollRef.current = false;
    }, behavior === 'smooth' ? 360 : 48);
    return true;
  }, []);

  const focusMonth = useCallback(
    (monthIso: string, behavior: ScrollBehavior = 'smooth') => {
      const anchor = monthStartIso(monthIso);
      visibleMonthRef.current = anchor;
      onVisibleMonth(anchor);
      if (!months.includes(anchor)) {
        pendingScrollRef.current = anchor;
        setEpoch(anchor);
        return;
      }
      scrollToMonth(anchor, behavior);
    },
    [months, onVisibleMonth, scrollToMonth],
  );

  useLayoutEffect(() => {
    if (!active) return;
    const target = pendingScrollRef.current;
    if (!target) return;
    pendingScrollRef.current = null;
    scrollToMonth(target, 'auto');
  }, [active, months, scrollToMonth]);

  useEffect(() => {
    if (!active) return;
    const root = scrollRef.current;
    if (!root) return;

    let observer: IntersectionObserver | null = null;
    const frame = window.requestAnimationFrame(() => {
      observer = new IntersectionObserver(
        (entries) => {
          if (programScrollRef.current) return;
          let best: { iso: string; ratio: number } | null = null;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const iso = (entry.target as HTMLElement).dataset.monthAnchor;
            if (!iso) continue;
            if (!best || entry.intersectionRatio > best.ratio) {
              best = { iso, ratio: entry.intersectionRatio };
            }
          }
          if (!best || best.iso === visibleMonthRef.current) return;
          visibleMonthRef.current = best.iso;
          onVisibleMonth(best.iso);
        },
        {
          root,
          threshold: [0.45, 0.65, 0.85],
          rootMargin: '-8% 0px -8% 0px',
        },
      );

      for (const node of panelRefs.current.values()) observer.observe(node);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [active, months, onVisibleMonth]);

  return { scrollRef, months, registerPanel, focusMonth };
}