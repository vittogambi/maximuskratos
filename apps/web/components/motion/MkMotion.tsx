'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { formatMinutes } from '@/lib/life/time';
import { MK_DURATION, MK_EASE_OUT, MK_SPRING_TACTILE, MK_TRANSITION } from './tokens';
import { useMemberRouteMotion } from './member-route-motion';

export function MkMotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: MK_EASE_OUT, duration: MK_DURATION.scene }}>
      {children}
    </MotionConfig>
  );
}

/**
 * Smoothly interpolates an integer/minute value without blocking interaction.
 * Snaps immediately when `prefers-reduced-motion` is active.
 */
export function useAnimatedNumber(target: number, durationMs = 420): number {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (reduced || durationMs <= 0) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }
    const from = currentRef.current;
    if (from === target) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, reduced]);

  return display;
}

export function AnimatedNumber({
  value,
  durationMs = 360,
  className,
}: {
  value: number;
  durationMs?: number;
  className?: string;
}) {
  const shown = useAnimatedNumber(value, durationMs);
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {shown}
    </span>
  );
}

export function AnimatedMinutes({
  minutes,
  className,
}: {
  minutes: number;
  durationMs?: number;
  className?: string;
}) {
  // Always display exact discrete domain minutes — never interpolate fake intermediate hours/minutes.
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatMinutes(minutes)}
    </span>
  );
}

/**
 * Directional transition between sequential scenes (Foundation steps, view modes).
 * Respects `prefers-reduced-motion` automatically.
 */
export function DirectionalStage({
  stageKey,
  direction = 1,
  className,
  onSceneEnter,
  children,
}: {
  stageKey: string;
  direction?: 1 | -1;
  className?: string;
  onSceneEnter?: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const offset = reduced ? 0 : direction * 18;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={stageKey}
        className={className}
        initial={reduced ? false : { opacity: 1, x: offset }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduced ? undefined : { opacity: 1, x: -offset * 0.6 }}
        transition={{ duration: reduced ? 0 : MK_DURATION.scene, ease: MK_EASE_OUT }}
        transformTemplate={(_latest, generated) =>
          generated === 'translateX(0px)' || generated === 'translate3d(0px, 0px, 0px)' || generated === 'none'
            ? 'none'
            : generated
        }
        onAnimationStart={(definition) => {
          if (definition && typeof definition === 'object' && 'opacity' in definition && definition.opacity === 1) {
            onSceneEnter?.();
          }
        }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Editorial reveal container for cards, widgets and finalization scenes.
 */
export function RevealBlock({
  delay = 0,
  y = 10,
  className,
  children,
}: {
  delay?: number;
  y?: number;
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const shellEnter = useMemberRouteMotion();
  if (reduced || shellEnter) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay, ease: MK_EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth height expand/collapse container for optional panels and earlier blocks.
 */
export function CollapseMotion({
  open,
  className,
  children,
}: {
  open: boolean;
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          key="collapse-body"
          className={className}
          initial={reduced ? { opacity: 1 } : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={reduced ? { duration: 0.01 } : MK_TRANSITION.sheet}
          style={{ overflow: 'hidden' }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function TactileButton({
  className,
  disabled,
  children,
  ...rest
}: React.ComponentPropsWithoutRef<typeof motion.button>) {
  const reduced = useReducedMotion();
  return (
    <motion.button
      className={className}
      disabled={disabled}
      whileTap={reduced || disabled ? undefined : { scale: 0.985 }}
      transition={MK_SPRING_TACTILE}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
