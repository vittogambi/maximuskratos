'use client';

import styles from './WeekSteps.module.css';

type Props = {
  paso: 1 | 2 | 3 | 4;
};

const TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Tu semana',
  2: 'Lo que quieres cuidar o mejorar',
  3: 'Qué vas a hacer',
  4: 'Revisar y confirmar',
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
