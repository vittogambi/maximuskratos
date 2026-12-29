'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { MkIcon } from '@/components/ui/MkIcon';
import styles from './PersonalExplore.module.css';

export function PersonalExploreSection() {
  return (
    <section className={styles.section} aria-labelledby="mk-personal-explore-title">
      <h2 id="mk-personal-explore-title" className={styles.title}>
        Cuestionario completo
      </h2>
      <p className={styles.lead}>Incluye otras preguntas además de las de los cuatro ámbitos.</p>
      <Link href="/explorar/profundizar" className={styles.row}>
        <span className={styles.icon} aria-hidden="true">
          <MkIcon concept="tool.exploracion" size={22} />
        </span>
        <span className={styles.copy}>
          <span className={styles.rowTitle}>Exploración personal</span>
          <span className={styles.rowHint}>Origen, identidad, visión, dificultades, personalidad, Ikigai y huella.</span>
        </span>
        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
      </Link>
      <Link href="/diagnostico/resultado?vista=respuestas" className={styles.row}>
        <span className={styles.icon} aria-hidden="true">
          <MkIcon concept="tool.proposito" size={22} />
        </span>
        <span className={styles.copy}>
          <span className={styles.rowTitle}>Lo que respondiste</span>
          <span className={styles.rowHint}>Tal como lo escribiste, para consultarlo cuando quieras.</span>
        </span>
        <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
      </Link>
    </section>
  );
}
