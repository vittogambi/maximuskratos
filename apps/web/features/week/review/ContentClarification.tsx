'use client';

import { Button } from '@/components/ui/Button';
import styles from './WeekReview.module.css';

/** The server asked for one dated answer. The buttons resubmit the same draft. */
export function ContentClarification({
  scope,
  onChoose,
}: {
  scope: 'HEALTH' | 'CONVERSATION';
  onChoose: (value: string) => void;
}) {
  const choices = scope === 'HEALTH'
    ? [
        { value: 'NO_CURRENT_LIMIT', label: 'No limita lo que voy a hacer' },
        { value: 'CURRENT_LIMIT', label: 'Hay un límite vigente' },
      ]
    : [
        { value: 'VIABLE', label: 'Puedo tener esta conversación de forma segura' },
        { value: 'UNSAFE', label: 'No es seguro tener esta conversación' },
      ];
  return (
    <div className={styles.actions}>
      {choices.map((choice) => (
        <Button key={choice.value} onClick={() => onChoose(choice.value)}>
          {choice.label}
        </Button>
      ))}
    </div>
  );
}
