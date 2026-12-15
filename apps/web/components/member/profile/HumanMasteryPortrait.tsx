'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Info } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MkIcon, pillarIconConcept } from '@/components/ui/MkIcon';
import styles from './HumanMasteryPortrait.module.css';

export type HumanMasteryPortraitProps = {
  pillars: MemberIntelligenceView['pillars'];
  alignment: MemberIntelligenceView['alignment'];
};

type PillarKey = 'ESPIRITU' | 'MENTE' | 'CUERPO';

type PillarDefinition = {
  key: PillarKey;
  name: string;
  verb: string;
  meaning: string;
  sheetDescription: string;
  href: string;
  hrefLabel: string;
  toneClass: 'espiritu' | 'mente' | 'cuerpo';
  strokeColor: string;
};

const PILLARS: readonly PillarDefinition[] = [
  {
    key: 'ESPIRITU',
    name: 'Espíritu',
    verb: 'Orienta',
    meaning: 'Espíritu orienta: reconoce aquello que guía tus decisiones.',
    sheetDescription: 'Sentido, propósito y coherencia con lo que consideras valioso.',
    href: '/proposito',
    hrefLabel: 'Consultar mi dirección',
    toneClass: 'espiritu',
    strokeColor: '#ddb878',
  },
  {
    key: 'MENTE',
    name: 'Mente',
    verb: 'Diseña',
    meaning: 'Mente diseña: comprende y da forma a tus decisiones.',
    sheetDescription: 'Claridad, criterio y forma de tomar decisiones en tu vida diaria.',
    href: '/vida',
    hrefLabel: 'Explorar mis ámbitos',
    toneClass: 'mente',
    strokeColor: '#aaa0df',
  },
  {
    key: 'CUERPO',
    name: 'Cuerpo',
    verb: 'Materializa',
    meaning: 'Cuerpo materializa: lleva tus decisiones a la vida cotidiana.',
    sheetDescription: 'Energía, descanso, bienestar y constancia física.',
    href: '/semana',
    hrefLabel: 'Consultar mi semana',
    toneClass: 'cuerpo',
    strokeColor: '#82c7a7',
  },
];

export function HumanMasteryPortrait({ pillars, alignment }: HumanMasteryPortraitProps) {
  const [selected, setSelected] = useState<PillarKey>('ESPIRITU');
  const [infoOpen, setInfoOpen] = useState(false);

  const activeDef = PILLARS.find((p) => p.key === selected) ?? PILLARS[0];
  const activeData = pillars.find((p) => p.pillar === selected) ?? null;
  const activeValue = activeData?.value != null && Number.isFinite(activeData.value) ? Math.round(activeData.value) : null;

  return (
    <section className={styles.section} aria-labelledby="mk-portrait-heading">
      <div className={styles.head}>
        <h3 id="mk-portrait-heading" className={styles.heading}>
          Human Mastery
        </h3>
        <button
          type="button"
          className={styles.infoBtn}
          aria-label="Cómo se leen los pilares"
          onClick={() => setInfoOpen(true)}
        >
          <Info size={17} aria-hidden="true" />
          <span className={styles.infoLabel}>Cómo se lee</span>
        </button>
      </div>

      <div className={styles.stage} data-selected-pillar={selected}>
        <svg
          className={styles.geometry}
          viewBox="0 0 560 320"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          {/* Sacred geometry framing: circle, dashed orbit, square and Human Mastery triangle */}
          <circle cx="280" cy="160" r="134" fill="none" stroke="rgba(221, 184, 120, 0.16)" strokeWidth="1" />
          <circle
            cx="280"
            cy="160"
            r="112"
            fill="none"
            stroke="rgba(221, 184, 120, 0.22)"
            strokeWidth="1"
            strokeDasharray="2 7"
          />
          <rect
            x="170"
            y="50"
            width="220"
            height="220"
            fill="none"
            stroke="rgba(244, 240, 232, 0.08)"
            strokeWidth="0.9"
          />
          <polygon
            points="280,28 138,248 422,248"
            fill="none"
            stroke="rgba(221, 184, 120, 0.24)"
            strokeWidth="1"
          />

          {/* Subtle leader lines from statue center to the active pillar vertex */}
          <line
            x1="280"
            y1="148"
            x2="280"
            y2="38"
            stroke="#ddb878"
            strokeOpacity={selected === 'ESPIRITU' ? 0.5 : 0.12}
            strokeWidth={selected === 'ESPIRITU' ? 1.4 : 0.8}
          />
          <line
            x1="264"
            y1="168"
            x2="147"
            y2="243"
            stroke="#aaa0df"
            strokeOpacity={selected === 'MENTE' ? 0.5 : 0.12}
            strokeWidth={selected === 'MENTE' ? 1.4 : 0.8}
          />
          <line
            x1="296"
            y1="168"
            x2="413"
            y2="243"
            stroke="#82c7a7"
            strokeOpacity={selected === 'CUERPO' ? 0.5 : 0.12}
            strokeWidth={selected === 'CUERPO' ? 1.4 : 0.8}
          />

          {/* Espíritu vertex */}
          <circle
            cx="280"
            cy="28"
            r={selected === 'ESPIRITU' ? 11 : 7}
            fill={selected === 'ESPIRITU' ? 'rgba(221, 184, 120, 0.22)' : '#14161a'}
            stroke="#ddb878"
            strokeWidth={selected === 'ESPIRITU' ? 1.8 : 1.1}
          />
          <circle cx="280" cy="28" r="3" fill="#ddb878" />

          {/* Mente vertex */}
          <circle
            cx="138"
            cy="248"
            r={selected === 'MENTE' ? 11 : 7}
            fill={selected === 'MENTE' ? 'rgba(170, 160, 223, 0.22)' : '#14161a'}
            stroke="#aaa0df"
            strokeWidth={selected === 'MENTE' ? 1.8 : 1.1}
          />
          <circle cx="138" cy="248" r="3" fill="#aaa0df" />

          {/* Cuerpo vertex */}
          <circle
            cx="422"
            cy="248"
            r={selected === 'CUERPO' ? 11 : 7}
            fill={selected === 'CUERPO' ? 'rgba(130, 199, 167, 0.22)' : '#14161a'}
            stroke="#82c7a7"
            strokeWidth={selected === 'CUERPO' ? 1.8 : 1.1}
          />
          <circle cx="422" cy="248" r="3" fill="#82c7a7" />

          {/* Desktop geometric labels positioned outside the silhouette */}
          <text
            x="280"
            y="14"
            textAnchor="middle"
            fill="#ddb878"
            fillOpacity={selected === 'ESPIRITU' ? 1 : 0.72}
            fontSize="10.5"
            fontWeight="650"
            letterSpacing="1.6"
            className={styles.vertexLabel}
          >
            ESPÍRITU
          </text>
          <text
            x="104"
            y="252"
            textAnchor="end"
            fill="#aaa0df"
            fillOpacity={selected === 'MENTE' ? 1 : 0.72}
            fontSize="10.5"
            fontWeight="650"
            letterSpacing="1.6"
            className={styles.vertexLabel}
          >
            MENTE
          </text>
          <text
            x="456"
            y="252"
            textAnchor="start"
            fill="#82c7a7"
            fillOpacity={selected === 'CUERPO' ? 1 : 0.72}
            fontSize="10.5"
            fontWeight="650"
            letterSpacing="1.6"
            className={styles.vertexLabel}
          >
            CUERPO
          </text>
        </svg>

        {/* Original classical standing sculpture from Maximus Kratos repository assets */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/landing/statue-standing.png"
          alt=""
          aria-hidden="true"
          className={styles.statue}
          width={864}
          height={1152}
        />
      </div>

      <div className={styles.pillarTabs} role="group" aria-label="Pilares de Human Mastery">
        {PILLARS.map((item) => {
          const isSelected = item.key === selected;
          const row = pillars.find((p) => p.pillar === item.key);
          const val = row?.value != null && Number.isFinite(row.value) ? Math.round(row.value) : null;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={isSelected}
              className={`${styles.pillarBtn} ${styles[item.toneClass]} ${isSelected ? styles.pillarBtnActive : ''}`}
              onClick={() => setSelected(item.key)}
            >
              <span className={styles.pillarIcon} aria-hidden="true">
                <MkIcon concept={pillarIconConcept(item.key)} size={16} />
              </span>
              <span className={styles.pillarName}>{item.name}</span>
              <span className={styles.pillarVerb}>{item.verb}</span>
              {val != null ? <span className={styles.pillarReading}>{val} de 100</span> : null}
            </button>
          );
        })}
      </div>

      <div className={styles.meaningCard} aria-live="polite">
        <div className={styles.meaningMain}>
          <p className={styles.meaningText}>{activeDef.meaning}</p>
          {activeValue != null ? (
            <p className={styles.meaningReading}>
              Lectura metodológica disponible para {activeDef.name}: {activeValue} de 100.
            </p>
          ) : null}
        </div>
        <Link href={activeDef.href} className={styles.meaningLink}>
          <span>{activeDef.hrefLabel}</span>
          <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <p className={styles.caption}>Representación conceptual, no una medición.</p>

      <BottomSheet open={infoOpen} onOpenChange={setInfoOpen} title="Pilares de Human Mastery">
        <div className={styles.sheetBody}>
          <p className={styles.sheetText}>
            Espíritu orienta, Mente diseña y Cuerpo materializa. Organizan tu retrato personal sin resumirte en una nota.
          </p>
          <ul className={styles.sheetList}>
            {PILLARS.map((item) => {
              const row = pillars.find((p) => p.pillar === item.key);
              const val = row?.value != null && Number.isFinite(row.value) ? Math.round(row.value) : null;
              return (
                <li key={item.key} className={styles.sheetItem}>
                  <strong className={styles.sheetItemName}>
                    {item.name} ({item.verb})
                  </strong>
                  <p className={styles.sheetMeta}>
                    {item.sheetDescription}{' '}
                    {val != null
                      ? `Lectura actual: ${val} de 100.`
                      : 'Sin lectura calculada todavía.'}
                  </p>
                </li>
              );
            })}
          </ul>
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
