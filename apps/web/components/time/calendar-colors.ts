import { TYPE_COLOR, typeColor } from '@/components/time/TypeMark';
import type { ActivityType } from '@/lib/life/model';

export const STATUS_COLOR = {
  planned: 'var(--mk-blue, #83abc9)',
  done: 'var(--color-success, #80c5a5)',
  partial: 'var(--mk-gold, #d9b87b)',
  unrecorded: 'var(--color-text-muted, #92959d)',
  skipped: 'var(--mk-status-skipped, #d46565)',
  na: 'var(--mk-status-na, #8aa4b8)',
  reflect: 'var(--mk-editorial-ink, #f1eadf)',
} as const;

export function markAccent(
  mark: 'DONE' | 'SKIPPED' | 'PARTIAL' | undefined,
  fallback: string,
): string {
  if (mark === 'DONE') return STATUS_COLOR.done;
  if (mark === 'SKIPPED') return STATUS_COLOR.skipped;
  if (mark === 'PARTIAL') return STATUS_COLOR.partial;
  return fallback;
}

export function categoryColor(category: string): string {
  if (category in TYPE_COLOR) return typeColor(category as ActivityType);
  switch (category) {
    case 'mentalidad':
      return 'var(--mk-lavender, #aba5e4)';
    case 'relaciones':
      return 'var(--mk-rose, #d6a0b4)';
    case 'finanzas':
    case 'plan':
      return 'var(--mk-gold, #d9b87b)';
    case 'salud_fisica':
      return 'var(--mk-health, #3d9a88)';
    default:
      return STATUS_COLOR.planned;
  }
}
