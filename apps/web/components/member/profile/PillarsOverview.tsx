'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MkIcon, pillarIconConcept } from '@/components/ui/MkIcon';
import styles from './PillarsOverview.module.css';

export type PillarsOverviewProps = {
  pillars: MemberIntelligenceView['pillars'];
  alignment: MemberIntelligenceView['alignment'];
};

const PILLAR_META: Record<
  string,
  {
    name: string;
    verb: string;
    description: string;
    toneClass: 'espiritu' | 'mente' | 'cuerpo';
  }
> = {
  ESPIRITU: {
    name: 'Espíritu',
    verb: 'Orienta',
    description: 'Sentido, propósito y coherencia con lo que consideras valioso.',
    toneClass: 'espiritu',
  },
  MENTE: {
    name: 'Mente',
    verb: 'Diseña',
    description: 'Claridad, criterio y forma de tomar decisiones en tu vida diaria.',
    toneClass: 'mente',
  },
  CUERPO: {
    name: 'Cuerpo',
    verb: 'Materializa',
    description: 'Energía, descanso, bienestar y constancia física.',
    toneClass: 'cuerpo',
  },
};

export function PillarsOverview({ pillars, alignment }: PillarsOverviewProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [selectedPillar, setSelectedPillar] = useState<string | null>(null);

  if (pillars.length === 0) return null;

  const activeMeta = selectedPillar ? PILLAR_META[selectedPillar] : null;
  const activeData = selectedPillar ? pillars.find((p) => p.pillar === selectedPillar) : null;

  return (
    <section className={styles.section} aria-labelledby="mk-pillars-heading">
      <div className={styles.header}>
        <h3 id="mk-pillars-heading" className={styles.heading}>
          Tus pilares
        </h3>
        <button
          type="button"
          className={styles.infoBtn}
          aria-label="Cómo se leen tus pilares"
          onClick={() => {
            setSelectedPillar(null);
            setInfoOpen(true);
          }}
        >
          <Info size={18} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.grid}>
        {pillars.map((p) => {
          const meta = PILLAR_META[p.pillar] ?? PILLAR_META.ESPIRITU;
          const hasValue = p.value != null && Number.isFinite(p.value);
          const rounded = hasValue ? Math.round(p.value!) : null;

          return (
            <button
              key={p.pillar}
              type="button"
              className={`${styles.card} ${styles[meta.toneClass]}`}
              onClick={() => {
                setSelectedPillar(p.pillar);
                setInfoOpen(true);
              }}
            >
              <span className={styles.iconBadge} aria-hidden="true">
                <MkIcon concept={pillarIconConcept(p.pillar)} size={18} />
              </span>
              <span className={styles.name}>{p.label}</span>
              <span className={styles.verb}>{meta.verb}</span>
              {hasValue ? (
                <>
                  <strong className={styles.metric}>
                    {rounded}
                    <span className={styles.metricDenom}>/100</span>
                  </strong>
                  <span className={styles.track} aria-hidden="true">
                    <span
                      className={styles.fill}
                      style={{ width: `${Math.max(0, Math.min(100, rounded!))}%` }}
                    />
                  </span>
                </>
              ) : (
                <span className={styles.status}>En exploración</span>
              )}
            </button>
          );
        })}
      </div>

      <BottomSheet
        open={infoOpen}
        onOpenChange={setInfoOpen}
        title={activeMeta ? activeMeta.name : 'Tus pilares'}
      >
        <div className={styles.sheetBody}>
          {activeMeta && activeData ? (
            <>
              <p className={styles.sheetText}>{activeMeta.description}</p>
              <p className={styles.sheetMeta}>
                {activeData.value != null
                  ? `Lectura actual: ${Math.round(activeData.value)} de 100.`
                  : 'Todavía en exploración. El valor aparece cuando existen suficientes señales elegibles en este pilar.'}
              </p>
            </>
          ) : (
            <p className={styles.sheetText}>
              Espíritu, Mente y Cuerpo organizan tu lectura personal sin resumirte en una sola nota.
            </p>
          )}
          <div className={styles.signalBox}>
            <span className={styles.signalLabel}>Señales de alineación</span>
            <strong className={styles.signalValue}>
              {alignment.coverage.eligible} de {alignment.coverage.required}
            </strong>
            <p className={styles.sheetMeta}>
              {alignment.general != null
                ? `Alineación integral actual: ${Math.round(alignment.general)} de 100.`
                : 'Una señal sin respuesta no entra como cero. La lectura global aparece cuando se completan las señales requeridas.'}
            </p>
          </div>
        </div>
      </BottomSheet>
    </section>
  );
}
