'use client';

import { motion, useReducedMotion } from 'motion/react';
import { formatMinutes, WEEK_MINUTES } from '@/app/prototipos/vida/v4/time';
import { AnimatedMinutes } from './MkMotion';
import { MK_DURATION, MK_EASE_OUT } from './tokens';
import styles from './SegmentedDonut.module.css';

export type DonutSegment = {
  id: string;
  label: string;
  minutes: number;
  color: string;
};

/**
 * Interactive 168-hour segmented SVG donut with 520 ms smooth segment interpolation.
 * Preserves the canonical 168h denominator and shows contextual focus on hover/selection.
 */
export function SegmentedDonut({
  segments,
  totalDescribedMinutes,
  denomMinutes = WEEK_MINUTES,
  activeId = null,
  onSelect,
  size = 224,
  strokeWidth = 22,
  eyebrow = 'TIEMPO DESCRITO',
  subtitle,
}: {
  segments: DonutSegment[];
  totalDescribedMinutes: number;
  denomMinutes?: number;
  activeId?: string | null;
  onSelect?: (id: string | null) => void;
  size?: number;
  strokeWidth?: number;
  eyebrow?: string;
  subtitle?: string;
}) {
  const reduced = useReducedMotion();
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const safeDenom = Math.max(denomMinutes, totalDescribedMinutes, 1);

  let cursor = 0;
  const arcs = segments
    .filter((seg) => seg.minutes > 0)
    .map((seg) => {
      const length = Math.min(circumference, (seg.minutes / safeDenom) * circumference);
      const offset = -cursor;
      cursor += length;
      return { ...seg, length, offset };
    });

  const focused = activeId ? segments.find((seg) => seg.id === activeId) ?? null : null;
  const centerEyebrow = focused ? focused.label.toUpperCase() : eyebrow;
  const centerMinutes = focused ? focused.minutes : totalDescribedMinutes;
  const centerSub =
    focused
      ? `${((focused.minutes / Math.max(WEEK_MINUTES, 1)) * 100).toFixed(1).replace('.', ',')}% de 168 h`
      : (subtitle ?? 'de 168 horas');

  return (
    <div className={styles.wrap} style={{ width: size, height: size }}>
      <svg
        className={styles.svg}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${formatMinutes(totalDescribedMinutes)} descritas de 168 horas`}
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.085)"
          strokeWidth={strokeWidth}
        />
        {arcs.map((arc) => {
          const isFocused = activeId !== null && activeId === arc.id;
          const isDimmed = activeId !== null && activeId !== arc.id;
          return (
            <motion.circle
              key={arc.id}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeLinecap="butt"
              initial={false}
              animate={{
                strokeDasharray: `${Math.max(0, arc.length - (arcs.length > 1 ? 1.5 : 0))} ${circumference}`,
                strokeDashoffset: arc.offset,
                strokeWidth: isFocused ? strokeWidth + 4 : strokeWidth,
                opacity: isDimmed ? 0.35 : 1,
              }}
              transition={{
                duration: reduced ? 0.01 : MK_DURATION.chart,
                ease: MK_EASE_OUT,
              }}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
              onMouseEnter={onSelect ? () => onSelect(arc.id) : undefined}
              onMouseLeave={onSelect ? () => onSelect(null) : undefined}
              onClick={onSelect ? () => onSelect(activeId === arc.id ? null : arc.id) : undefined}
            />
          );
        })}
      </svg>

      <div className={styles.center}>
        <span
          className={styles.eyebrow}
          style={{
            color: focused ? focused.color : 'var(--color-text-secondary, #a6a9b2)',
            maxWidth: size - strokeWidth * 2 - 20,
          }}
        >
          {centerEyebrow}
        </span>
        <AnimatedMinutes minutes={centerMinutes} className={styles.value} durationMs={460} />
        <span className={styles.sub}>{centerSub}</span>
      </div>
    </div>
  );
}
