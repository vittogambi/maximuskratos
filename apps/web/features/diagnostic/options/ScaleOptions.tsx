'use client';

import { useRef, type KeyboardEvent } from 'react';
import type { AnswerOptionDto } from '@/lib/api';
import { isBareScaleLabel, resolveScaleLabel } from '@/features/diagnostic/scale-labels';
import type { ScalePrompt } from '@/lib/scale-prompts';
import { cn } from '@/lib/utils/cn';
import styles from './options.module.css';

type Props = {
  options: AnswerOptionDto[];
  selected: string | null;
  onSelect: (id: string) => void;
  scaleType?: 'BEHAVIORAL' | 'FREQUENCY' | null;
  prompt?: ScalePrompt | null;
};

/** The printed label of the point, else its catalog label, else the printed anchor for 1 and 5. Points 2 to 4 without a label get none. */
function captionFor(opt: AnswerOptionDto, prompt: ScalePrompt | null | undefined, ends: { low: string; high: string }): string | null {
  const printed = prompt?.points?.[opt.order];
  if (printed) return printed;
  if (!isBareScaleLabel(opt.textEs, opt.order)) return resolveScaleLabel(opt, null, ends);
  if (opt.order === 1 && prompt?.low) return prompt.low;
  if (opt.order === 5 && prompt?.high) return prompt.high;
  return null;
}

function radioName(order: number, caption: string | null, detail: string | null): string {
  if (!caption) return String(order);
  return detail ? `${order}. ${caption}. ${detail}` : `${order}. ${caption}`;
}

export function ScaleOptions({ options, selected, onSelect, prompt }: Props) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const sorted = [...options].sort((a, b) => a.order - b.order);
  const last = sorted.length - 1;
  const ends = { low: sorted[0]?.textEs ?? '', high: sorted[last]?.textEs ?? '' };
  const captions = sorted.map((opt) => captionFor(opt, prompt, ends));
  const tabStop = Math.max(0, sorted.findIndex((opt) => opt.id === selected));

  function choose(index: number) {
    const opt = sorted[index];
    if (!opt) return;
    onSelect(opt.id);
    refs.current[index]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      choose((index + 1) % sorted.length);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      choose((index - 1 + sorted.length) % sorted.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      choose(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      choose(last);
    }
  }

  return (
    <div
      className={styles.scale}
      role="radiogroup"
      aria-labelledby="dk-question-title"
    >
      {sorted.map((opt, index) => {
        const isSelected = selected === opt.id;
        const caption = captions[index];
        const detail = prompt?.details?.[opt.order] ?? null;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={radioName(opt.order, caption, detail)}
            tabIndex={index === tabStop ? 0 : -1}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => onSelect(opt.id)}
            className={cn('dk-scale-option', styles.scaleRow, detail && styles.defined)}
          >
            <span className={styles.scaleNumber}>{opt.order}</span>
            <span className={styles.scaleCaption}>
              {caption}
              {detail ? <span className={styles.scaleDetail}>{detail}</span> : null}
            </span>
            <span className={styles.scaleRadio} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
