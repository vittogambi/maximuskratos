/**
 * Diagnostic player motion — directional transitions reusing shared MK tokens.
 */
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_STAGGER,
} from '@/components/motion/tokens';

export const DIAGNOSTIC_EASE = MOTION_EASE.enter;
export const DIAGNOSTIC_EASE_OUT = MOTION_EASE.exit;
export const OPTION_STAGGER_S = MOTION_STAGGER.tight;

export const questionScreenVariants = {
  initial: (direction: number = 1) => ({
    opacity: 0.01,
    x: direction >= 0 ? 20 : -20,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: DIAGNOSTIC_EASE },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? -16 : 16,
    transition: { duration: 0.16, ease: DIAGNOSTIC_EASE_OUT },
  }),
};

export const moduleIntroVariants = {
  initial: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? 20 : -20,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.3, ease: DIAGNOSTIC_EASE },
  },
  exit: (direction: number = 1) => ({
    opacity: 0,
    x: direction >= 0 ? -12 : 12,
    transition: { duration: 0.12, ease: DIAGNOSTIC_EASE_OUT },
  }),
};

export const introStaggerContainer = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02,
    },
  },
};

export const introStaggerItem = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: DIAGNOSTIC_EASE },
  },
};

export const introIconItem = {
  hidden: { opacity: 0, scale: 0.92 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.22, ease: MOTION_EASE.standard },
  },
};

export const optionListContainer = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.015, delayChildren: 0 },
  },
};

export const optionListItem = {
  hidden: { opacity: 0, y: 4 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.14, ease: DIAGNOSTIC_EASE },
  },
};

export const outroBodyVariants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.36, ease: DIAGNOSTIC_EASE },
  },
};

export const outroStaggerContainer = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: MOTION_STAGGER.delayChildren,
    },
  },
};

export const outroStaggerItem = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: DIAGNOSTIC_EASE },
  },
};

export const ctaRevealVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 300, damping: 30 },
  },
};

export const reasonBoxVariants = {
  hidden: { opacity: 0, height: 0, marginTop: 0 },
  visible: {
    opacity: 1,
    height: 'auto',
    marginTop: '1.25rem',
    transition: { duration: MOTION_DURATION.interaction, ease: DIAGNOSTIC_EASE },
  },
};
