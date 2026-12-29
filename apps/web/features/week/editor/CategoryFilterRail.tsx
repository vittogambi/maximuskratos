'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './CategoryFilterRail.module.css';

export type CategoryChip = { id: string; label: string };

export function CategoryFilterRail({
  items,
  value,
  onChange,
  'aria-label': ariaLabel,
}: {
  items: CategoryChip[];
  value: string;
  onChange: (id: string) => void;
  'aria-label': string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const syncScrollHints = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(max > 4 && el.scrollLeft < max - 4);
  }, []);

  useEffect(() => {
    syncScrollHints();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener('scroll', syncScrollHints, { passive: true });
    const ro = new ResizeObserver(syncScrollHints);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', syncScrollHints);
      ro.disconnect();
    };
  }, [syncScrollHints, items]);

  useEffect(() => {
    const el = scrollerRef.current?.querySelector<HTMLButtonElement>(`[data-chip-id="${CSS.escape(value)}"]`);
    el?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [value]);

  const nudge = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: dir * 140, behavior: 'smooth' });
  };

  return (
    <div className={styles.wrap}>
      {canScrollLeft ? (
        <button type="button" className={styles.edgeBtn} aria-label="Ver categorías anteriores" onClick={() => nudge(-1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      ) : null}
      <div ref={scrollerRef} className={styles.scroller} role="group" aria-label={ariaLabel}>
        {items.map((chip) => {
          const active = chip.id === value;
          return (
            <button
              key={chip.id}
              type="button"
              data-chip-id={chip.id}
              className={`${styles.chip} ${active ? styles.chipActive : ''}`}
              aria-pressed={active}
              onClick={() => onChange(chip.id)}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
      {canScrollRight ? (
        <button type="button" className={styles.edgeBtn} aria-label="Ver más categorías" onClick={() => nudge(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}