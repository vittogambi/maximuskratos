'use client';

import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import styles from './Direction.module.css';

type Props = {
  onPrimary: () => void;
  onSecondary?: () => void;
  primaryLabel?: string;
  busy?: boolean;
  /** compact = pantalla Propósito; wizard = intro del wizard si hace falta */
  variant?: 'compact' | 'wizard';
};

export function DirectionUnknownWelcome({
  onPrimary,
  onSecondary,
  primaryLabel = 'Empezar a explorar',
  busy = false,
  variant = 'compact',
}: Props) {
  const primary = (
    <Button variant="primary" size="lg" className={styles.cta} loading={busy} onClick={onPrimary}>
      {primaryLabel}
      <ArrowUpRight size={16} aria-hidden="true" />
    </Button>
  );

  if (variant === 'compact') {
    return (
      <section
        className={cn(styles.welcome, styles.welcomeCompact)}
        aria-labelledby="dir-unknown-title"
      >
        <p className={styles.developEyebrow}>Exploración</p>
        <h2 id="dir-unknown-title" className={styles.welcomeTitle}>
          Explora lo que es importante para ti
        </h2>
        <p className={styles.developLead}>
          No necesitas tener tu propósito definido. Empecemos por experiencias que puedan ayudarte a reconocer qué
          valoras y qué te mueve.
        </p>
        <div className={styles.welcomeActions}>{primary}</div>
      </section>
    );
  }

  return (
    <section className={styles.welcome} aria-labelledby="dir-unknown-title">
      <p className={styles.developEyebrow}>Aún no tengo claro mi propósito</p>
      <h2 id="dir-unknown-title" className={styles.welcomeTitle}>
        Explora lo que es importante para ti
      </h2>
      <p className={styles.developLead}>
        No necesitas tener tu propósito definido para empezar. Puedes ir descubriendo qué valoras y qué dirección te
        gustaría darle a tu vida.
      </p>
      <div className={styles.welcomeBlock}>
        <h3 className={styles.welcomeBlockTitle}>Empecemos por tus experiencias</h3>
        <p className={styles.welcomeBlockBody}>
          Algunas preguntas te ayudarán a reconocer qué te importa, qué te mueve y qué te gustaría construir.
        </p>
        <p className={styles.welcomeReassurance}>
          No hay respuestas correctas ni necesitas llegar hoy a una conclusión definitiva.
        </p>
      </div>
      <div className={styles.welcomeActions}>
        {primary}
        {onSecondary ? (
          <Button variant="ghost" className={styles.textAction} onClick={onSecondary}>
            Elegir otra forma de empezar
          </Button>
        ) : null}
      </div>
    </section>
  );
}