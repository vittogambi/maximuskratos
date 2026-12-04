import type { Metadata } from 'next';
import Link from 'next/link';
import { AppIcon } from '@/components/app-icon';
import { MkIcon, type MkIconConcept } from '@/components/ui/MkIcon';
import { TERRITORIES, territoryHref } from '@/lib/welcome';
import styles from './Explorar.module.css';

export const metadata: Metadata = {
  title: 'Elegir un ámbito',
  robots: { index: false, follow: false },
};

export default function ExplorarPage() {
  return (
    <div className={`mk-mx-wrap ${styles.page}`}>
      <header className={styles.header}>
        <h1 className={styles.title}>Elige un ámbito</h1>
        <p className={styles.lead}>
          Explora el aspecto de tu vida que te interesa conocer hoy y avanza a tu ritmo.
        </p>
      </header>
      <ul className={styles.list}>
        {TERRITORIES.map((area) => (
          <li key={area.slug}>
            <Link href={territoryHref(area.slug)} className={styles.link}>
              <span className={styles.icon} aria-hidden="true">
                <MkIcon concept={area.concept as MkIconConcept} size={24} />
              </span>
              <span className={styles.body}>
                <span className={styles.name}>{area.label}</span>
                <span className={styles.line}>{area.line}</span>
              </span>
              <AppIcon name="arrow-right" size={14} className={styles.arrow} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
