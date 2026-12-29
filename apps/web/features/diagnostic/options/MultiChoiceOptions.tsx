'use client';

import { motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import type { AnswerOptionDto } from '@/lib/api';
import { optionListContainer, optionListItem } from '../diagnostic-motion';
import styles from './options.module.css';

type Props = {
  options: AnswerOptionDto[];
  selected: string[];
  maxSelections: number | null;
  onToggle: (id: string) => void;
};

export function MultiChoiceOptions({ options, selected, maxSelections, onToggle }: Props) {
  const reduced = useReducedMotion();
  const max = maxSelections ?? options.length;

  return (
    <motion.div
      role="listbox"
      aria-multiselectable
      aria-labelledby="dk-question-title"
      className={styles.list}
      variants={reduced ? undefined : optionListContainer}
      initial={reduced ? false : 'hidden'}
      animate={reduced ? undefined : 'show'}
    >
      {options.map((opt) => {
        const isSelected = selected.includes(opt.id);
        const isDisabled = !isSelected && selected.length >= max;
        return (
          <motion.button
            key={opt.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            disabled={isDisabled}
            onClick={() => onToggle(opt.id)}
            className={`dk-choice-option ${styles.option}`}
            variants={reduced ? undefined : optionListItem}
          >
            <span className={styles.mark} aria-hidden="true">
              <Check size={14} strokeWidth={3} />
            </span>
            <span className={styles.label}>{opt.textEs}</span>
          </motion.button>
        );
      })}
    </motion.div>
  );
}
