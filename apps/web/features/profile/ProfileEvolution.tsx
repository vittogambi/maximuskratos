'use client';

import Link from 'next/link';
import { ChevronRight, History } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { Button } from '@/components/ui/Button';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import styles from './ProfileEvolution.module.css';

export type ProfileEvolutionProps = {
  intelligence: MemberIntelligenceView;
  canWrite: boolean;
  hideSaveButton: boolean;
  savingCut: boolean;
  onSaveCut: () => void;
};

function formatNaturalDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function ProfileEvolution({
  intelligence,
  canWrite,
  hideSaveButton,
  savingCut,
  onSaveCut,
}: ProfileEvolutionProps) {
  const snapshots = intelligence.reevaluation.snapshots ?? [];
  const territoryCutCount = intelligence.territoryCuts?.length ?? 0;
  const totalRecords = (intelligence.reevaluation.snapshotCount || snapshots.length) + territoryCutCount;

  const compatible = snapshots.filter(
    (s) =>
      s.alignmentVersion === intelligence.alignment.methodVersion &&
      s.definitionSha === intelligence.reevaluation.definitionSha &&
      s.catalogVersion != null &&
      s.catalogVersion === intelligence.reevaluation.catalogVersion &&
      s.territoryScope === 'ALL' &&
      s.eligible != null &&
      s.required != null &&
      s.eligible === s.required &&
      s.general != null,
  );

  const hasAnyAnswers =
    intelligence.alignment.coverage.eligible > 0 ||
    intelligence.territories.some((t) => t.coverage.settled > 0);
  const showSaveAction =
    canWrite && hasAnyAnswers && intelligence.alignment.general != null && !hideSaveButton;

  const countLabel =
    totalRecords === 0
      ? 'Aún sin lecturas guardadas'
      : totalRecords === 1
        ? '1 registro'
        : `${totalRecords} registros`;

  return (
    <section className={styles.section} aria-labelledby="mk-evolution-heading">
      <h3 id="mk-evolution-heading" className={styles.heading}>
        Tu recorrido
      </h3>

      <div className={styles.card}>
        <Link href="/memoria" className={styles.summaryRow}>
          <span className={styles.iconBadge} aria-hidden="true">
            <History size={20} />
          </span>
          <div className={styles.summaryText}>
            <strong className={styles.count}>{countLabel}</strong>
            <span className={styles.sub}>Lecturas guardadas</span>
          </div>
          <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
        </Link>

        {compatible.length >= 2 ? (
          <div className={styles.compareBox} aria-label="Diferencia entre dos lecturas compatibles">
            {(() => {
              const [newer, older] = compatible;
              const fromVal = Math.round(older.general ?? 0);
              const toVal = Math.round(newer.general ?? 0);
              const delta = toVal - fromVal;
              if (!SHOW_GENERAL_ALIGNMENT) {
                return (
                  <p className={styles.delta}>
                    Lecturas del {formatNaturalDate(older.createdAt)} y del {formatNaturalDate(newer.createdAt)}
                    {newer.eligible != null && newer.required != null
                      ? ` (${newer.eligible}/${newer.required} señales)`
                      : ''}
                    .
                  </p>
                );
              }
              return (
                <>
                  <div className={styles.compareRow}>
                    <span className={styles.snapDate}>{formatNaturalDate(older.createdAt)}</span>
                    <div className={styles.track} aria-hidden="true">
                      <span className={styles.fillMuted} style={{ width: `${fromVal}%` }} />
                    </div>
                    <span className={styles.snapVal}>{fromVal}/100</span>
                  </div>
                  <div className={styles.compareRow}>
                    <span className={styles.snapDate}>{formatNaturalDate(newer.createdAt)}</span>
                    <div className={styles.track} aria-hidden="true">
                      <span className={styles.fillGold} style={{ width: `${toVal}%` }} />
                    </div>
                    <span className={styles.snapVal}>{toVal}/100</span>
                  </div>
                  <p className={styles.delta}>
                    Diferencia puntual: {delta === 0 ? 'sin cambio numérico' : `${delta > 0 ? '+' : ''}${delta} puntos`}
                    {newer.eligible != null && newer.required != null
                      ? ` (${newer.eligible}/${newer.required} señales)`
                      : ''}
                    .
                  </p>
                </>
              );
            })()}
          </div>
        ) : null}

        {showSaveAction ? (
          <div className={styles.saveWrap}>
            <Button variant="secondary" block loading={savingCut} onClick={onSaveCut}>
              Guardar mi lectura actual
            </Button>
          </div>
        ) : null}

        <p className={styles.footer}>Consulta tus lecturas anteriores en Mi recorrido.</p>
      </div>
    </section>
  );
}
