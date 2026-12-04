import { ButtonLink } from '@/components/ui';
import styles from './not-found.module.css';

export default function NotFound() {
  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="mk-404-title">
        <p className={styles.kicker}>Página no encontrada</p>
        <h1 id="mk-404-title" className={styles.title}>
          Esta dirección no existe en Maximus Kratos
        </h1>
        <p className={styles.body}>
          Es posible que el enlace haya cambiado o ya no esté activo. Puedes volver a tu panel o ir al inicio del sitio.
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/panel" variant="primary" size="lg" block>
            Ir a mi inicio
          </ButtonLink>
          <ButtonLink href="/" variant="ghost" block>
            Volver al sitio
          </ButtonLink>
        </div>
      </section>
    </main>
  );
}
