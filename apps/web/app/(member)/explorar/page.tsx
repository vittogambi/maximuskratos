import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, BookOpen, Brain, ChevronRight, Compass, Eye, HeartPulse, Users, Wallet } from 'lucide-react';
import { TERRITORIES, territoryHref } from '@/lib/welcome';
import styles from './Explorar.module.css';

export const metadata: Metadata = {
  title: 'Mi vida · Explorar ámbitos',
  robots: { index: false, follow: false },
};

const TERRITORY_META: Record<
  string,
  {
    color: string;
    cardClass: string;
    icon: typeof Brain;
  }
> = {
  MENTALIDAD: { color: '#9c9ee6', cardClass: styles.territoryMentalidad, icon: Brain },
  FINANZAS: { color: '#d7b26d', cardClass: styles.territoryFinanzas, icon: Wallet },
  RELACIONES: { color: '#d686a8', cardClass: styles.territoryRelaciones, icon: Users },
  SALUD_FISICA: { color: '#7ac99c', cardClass: styles.territorySalud, icon: HeartPulse },
};

export default function ExplorarPage() {
  return (
    <div className={`mk-mx-wrap ${styles.page}`}>
      <header className={styles.header}>
        <p className={styles.kicker}>Mi vida</p>
        <h1 className={styles.title}>Compréndete mejor.</h1>
        <p className={styles.lead}>
          Explora las dimensiones que forman parte de tu vida y descubre qué quieres transformar.
        </p>
      </header>

      <ul className={styles.territoryGrid} aria-label="Los cuatro ámbitos">
        {TERRITORIES.map((area) => {
          const meta = TERRITORY_META[area.slug] ?? TERRITORY_META.mentalidad;
          const Icon = meta.icon;
          return (
            <li key={area.slug}>
              <Link href={territoryHref(area.slug)} className={`${styles.territoryCard} ${meta.cardClass}`}>
                <div className={styles.cardTop}>
                  <span className={styles.cardIcon} style={{ color: meta.color }} aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <ArrowUpRight size={16} style={{ color: meta.color }} aria-hidden="true" />
                </div>
                <div className={styles.cardBody}>
                  <span className={styles.cardTitle}>{area.label}</span>
                  <span className={styles.cardLine}>{area.line}</span>
                </div>
                <span className={styles.cardAction} style={{ color: meta.color }}>
                  Explorar ámbito →
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <section className={styles.section} aria-labelledby="recorrido-personal-title">
        <h2 id="recorrido-personal-title" className={styles.sectionTitle}>
          Tu recorrido personal
        </h2>
        <ul className={styles.journeyList}>
          <li>
            <Link href="/perfil" className={styles.journeyLink}>
              <span className={styles.journeyIcon} style={{ background: 'rgba(156, 158, 230, 0.14)', color: '#9c9ee6' }}>
                <Eye size={18} aria-hidden="true" />
              </span>
              <span>
                <span className={styles.journeyTitle}>Perfil Maestro</span>
                <span className={styles.journeyHint}>Lo que has descubierto sobre ti.</span>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link href="/memoria" className={styles.journeyLink}>
              <span className={styles.journeyIcon} style={{ background: 'rgba(215, 178, 109, 0.14)', color: '#d7b26d' }}>
                <BookOpen size={18} aria-hidden="true" />
              </span>
              <span>
                <span className={styles.journeyTitle}>Mi recorrido</span>
                <span className={styles.journeyHint}>Revisa tu historia y tus reflexiones.</span>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link href="/proposito" className={styles.journeyLink}>
              <span className={styles.journeyIcon} style={{ background: 'rgba(215, 178, 109, 0.14)', color: '#d7b26d' }}>
                <Compass size={18} aria-hidden="true" />
              </span>
              <span>
                <span className={styles.journeyTitle}>Mi dirección</span>
                <span className={styles.journeyHint}>Explora aquello que realmente importa.</span>
              </span>
              <ChevronRight size={16} color="var(--color-text-secondary, #a6a9b2)" aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>

      <p className={styles.honestNote}>
        Sin puntuaciones inventadas: cada ámbito se nutre de tus respuestas reales.
      </p>
    </div>
  );
}
