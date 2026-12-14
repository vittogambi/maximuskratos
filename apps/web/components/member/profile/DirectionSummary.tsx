'use client';

import Link from 'next/link';
import { ChevronRight, Compass } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import styles from './DirectionSummary.module.css';

export type DirectionSummaryProps = {
  direction: NonNullable<MemberIntelligenceView['life']>['direction'] | null;
  shownInHero?: boolean;
  purposeSheet?: MemberIntelligenceView['purposeSheet'];
  depth: MemberIntelligenceView['depth'];
};

export function DirectionSummary({ direction, shownInHero = false, purposeSheet, depth }: DirectionSummaryProps) {
  const workedComponents = (purposeSheet ?? []).filter(
    (row) =>
      row.stage !== 'Sin trabajo documentado' ||
      row.meaning ||
      row.matters ||
      row.change ||
      row.link ||
      row.evidence,
  );
  const workedCount = workedComponents.length || depth.components.filter((c) => (c.level ?? 0) > 0).length;
  const totalComponents = depth.components.length || 9;
  const hasDirection = Boolean(direction?.statement || direction?.desiredChange);

  return (
    <section className={styles.section} aria-labelledby="mk-direction-heading">
      <h3 id="mk-direction-heading" className={styles.heading}>
        {shownInHero ? 'Herramientas de orientación' : 'Tu dirección'}
      </h3>

      <div className={styles.card}>
        <span className={styles.iconBadge} aria-hidden="true">
          <Compass size={20} />
        </span>

        {shownInHero ? (
          <>
            <p className={styles.subtitle}>
              {workedCount > 0
                ? `Hoja de propósito: ${workedCount} de ${totalComponents} componentes trabajados.`
                : 'Herramientas independientes para profundizar tu dirección cuando lo desees.'}
            </p>
            <div className={styles.links}>
              <Link href="/proposito" className={styles.goldLink}>
                <span>Revisar mi dirección</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/proposito/hoja" className={styles.subtleLink}>
                <span>Hoja de propósito</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/ikigai/empezar" className={styles.subtleLink}>
                <span>Explorar mi IKIGAI</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : hasDirection ? (
          <>
            {direction?.statement ? (
              <p className={styles.statement}>{direction.statement}</p>
            ) : null}
            {direction?.desiredChange ? (
              <p className={styles.desiredChange}>{direction.desiredChange}</p>
            ) : null}
            {workedCount > 0 ? (
              <p className={styles.meta}>
                Hoja de propósito: {workedCount} de {totalComponents} componentes trabajados
              </p>
            ) : null}
            <div className={styles.links}>
              <Link href="/proposito" className={styles.goldLink}>
                <span>Ver mi dirección</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/proposito/hoja" className={styles.subtleLink}>
                <span>Hoja de propósito</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/ikigai/empezar" className={styles.subtleLink}>
                <span>Explorar mi IKIGAI</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : (
          <>
            <h4 className={styles.title}>Explora lo que quieres construir</h4>
            <p className={styles.subtitle}>
              {workedCount > 0
                ? `Tienes ${workedCount} de ${totalComponents} componentes trabajados en tu hoja de propósito.`
                : 'Define tu dirección personal cuando estés preparado.'}
            </p>
            <div className={styles.links}>
              <Link href={workedCount > 0 ? '/proposito/hoja' : '/proposito'} className={styles.goldLink}>
                <span>{workedCount > 0 ? 'Seguir en mi hoja de propósito' : 'Explorar mi propósito'}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/ikigai/empezar" className={styles.subtleLink}>
                <span>Explorar mi IKIGAI</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
