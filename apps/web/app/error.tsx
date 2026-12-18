'use client';

import { Button, ButtonLink } from '@/components/ui';
import styles from './not-found.module.css';

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="mk-error-title" role="alert">
        <p className={styles.kicker}>Algo salió mal</p>
        <h1 id="mk-error-title" className={styles.title}>
          No pudimos mostrar esta pantalla
        </h1>
        <p className={styles.body}>
          Ocurrió un problema inesperado al cargar la vista. Tus datos guardados no se perdieron.
        </p>
        <div className={styles.actions}>
          <Button type="button" variant="primary" size="lg" block onClick={() => reset()}>
            Reintentar
          </Button>
          <ButtonLink href="/panel" variant="ghost" block>
            Ir a mi inicio
          </ButtonLink>
        </div>
      </section>
    </main>
  );
}
