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

  const activeMeta = selectedPillar ? PILLAR_META[selectedPillar] : null;
  const activeData = selectedPillar ? pillars.find((p) => p.pillar === selectedPillar) : null;

  return (
    <section className={styles.section} aria-labelledby="mk-pillars-heading">
      <div className={styles.header}>
        <h3 id="mk-pillars-heading" className={styles.heading}>
          Los pilares de Human Mastery
        </h3>
        <button
          type="button"
          className={styles.infoBtn}
          aria-label="Cómo se leen los pilares"
          onClick={() => {
            setSelectedPillar(null);
            setInfoOpen(true);
          }}
        >
          <Info size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Conceptual triangle diagram (never a radar or score visualization) */}
      <div
        style={{
          display: 'grid',
          justifyItems: 'center',
          gap: 8,
          padding: '18px 14px 14px',
          marginBottom: pillars.length > 0 ? 12 : 0,
          borderRadius: 16,
          border: '1px solid rgba(255, 255, 255, 0.08)',
          background: '#14161a',
        }}
      >
        <svg
          viewBox="0 0 320 185"
          width="320"
          height="185"
          style={{ width: '100%', maxWidth: 320, height: 'auto', display: 'block' }}
          role="img"
          aria-label="Espíritu orienta, Mente diseña, Cuerpo materializa, en torno a ti. Representación conceptual, no una medición."
        >
          {/* Triangle & center connecting hairlines */}
          <line x1="160" y1="32" x2="64" y2="128" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          <line x1="160" y1="32" x2="256" y2="128" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          <line x1="64" y1="128" x2="256" y2="128" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          <line x1="160" y1="32" x2="160" y2="128" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />

          {/* Espíritu (top, gold) */}
          <circle cx="160" cy="32" r="21" fill="rgba(221,184,120,0.08)" stroke="#ddb878" strokeWidth="1.2" />
          <circle cx="160" cy="32" r="5" fill="#ddb878" />
          <text x="160" y="69" textAnchor="middle" fill="#ddb878" fontSize="13" fontWeight="650">
            Espíritu
          </text>
          <text x="160" y="84" textAnchor="middle" fill="#a6a9b2" fontSize="11.5">
            Orienta
          </text>

          {/* Tú (center) */}
          <circle cx="160" cy="128" r="24" fill="#1c1f25" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          <text x="160" y="133" textAnchor="middle" fill="#f4f1ea" fontSize="13.5" fontWeight="650">
            Tú
          </text>

          {/* Mente (bottom-left, violet) */}
          <circle cx="64" cy="128" r="21" fill="rgba(156,158,230,0.08)" stroke="#9c9ee6" strokeWidth="1.2" />
          <circle cx="64" cy="128" r="5" fill="#9c9ee6" />
          <text x="64" y="164" textAnchor="middle" fill="#9c9ee6" fontSize="13" fontWeight="650">
            Mente
          </text>
          <text x="64" y="179" textAnchor="middle" fill="#a6a9b2" fontSize="11.5">
            Diseña
          </text>

          {/* Cuerpo (bottom-right, green) */}
          <circle cx="256" cy="128" r="21" fill="rgba(122,201,156,0.08)" stroke="#7ac99c" strokeWidth="1.2" />
          <circle cx="256" cy="128" r="5" fill="#7ac99c" />
          <text x="256" y="164" textAnchor="middle" fill="#7ac99c" fontSize="13" fontWeight="650">
            Cuerpo
          </text>
          <text x="256" y="179" textAnchor="middle" fill="#a6a9b2" fontSize="11.5">
            Materializa
          </text>
        </svg>
        <p style={{ margin: 0, fontSize: 12, color: '#9b9fa9', textAlign: 'center' }}>
          Representación conceptual, no una medición.
        </p>
      </div>

      {pillars.length > 0 ? (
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
      ) : null}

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
