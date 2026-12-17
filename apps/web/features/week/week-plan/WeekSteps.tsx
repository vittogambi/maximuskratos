'use client';

import styles from './WeekSteps.module.css';

type Props = {
  paso: 1 | 2 | 3 | 4;
};

const TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Tu tiempo',
  2: 'Tu prioridad',
  3: 'Tus acciones',
  4: 'Tu semana',
};

export function weekStepTitle(paso: 1 | 2 | 3 | 4) {
  return TITLES[paso];
}

export function WeekSteps({ paso }: Props) {
  return (
    <div
      className={styles.steps}
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={4}
      aria-valuenow={paso}
      aria-label={`Paso ${paso} de 4: ${TITLES[paso]}`}
    >
      <span style={{ width: `${paso * 25}%` }} />
    </div>
  );
}
