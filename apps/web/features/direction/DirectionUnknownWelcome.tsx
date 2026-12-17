'use client';

import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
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
      <section className="mk-dir-welcome mk-dir-welcome--compact" aria-labelledby="dir-unknown-title">
        <p className="mk-dir-welcome__eyebrow">Exploración</p>
        <h2 id="dir-unknown-title" className="mk-dir-welcome__title">
          Explora lo que es importante para ti
        </h2>
        <p className="mk-dir-welcome__lead">
          No necesitas tener tu propósito definido. Empecemos por experiencias que puedan ayudarte a reconocer qué
          valoras y qué te mueve.
        </p>
        <div className="mk-dir-welcome__actions mk-dir-welcome__actions--single">{primary}</div>
      </section>
    );
  }

  return (
    <section className="mk-dir-welcome" aria-labelledby="dir-unknown-title">
      <p className="mk-dir-welcome__eyebrow">Aún no tengo claro mi propósito</p>
      <h2 id="dir-unknown-title" className="mk-dir-welcome__title">
        Explora lo que es importante para ti
      </h2>
      <p className="mk-dir-welcome__lead">
        No necesitas tener tu propósito definido para empezar. Puedes ir descubriendo qué valoras y qué dirección te
        gustaría darle a tu vida.
      </p>
      <div className="mk-dir-welcome__block">
        <h3 className="mk-dir-welcome__block-title">Empecemos por tus experiencias</h3>
        <p className="mk-dir-welcome__block-body">
          Algunas preguntas te ayudarán a reconocer qué te importa, qué te mueve y qué te gustaría construir.
        </p>
        <p className="mk-dir-welcome__reassurance">
          No hay respuestas correctas ni necesitas llegar hoy a una conclusión definitiva.
        </p>
      </div>
      <div className="mk-dir-welcome__actions">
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
