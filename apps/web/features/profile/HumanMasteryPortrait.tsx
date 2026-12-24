'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Info } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MkIcon, pillarIconConcept } from '@/components/ui/MkIcon';
import { MK_EASE_OUT } from '@/components/motion/tokens';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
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
    strokeColor: '#d9b87b',
  },
  {
    key: 'MENTE',
    name: 'Mente',
    verb: 'Diseña',
    meaning: 'Mente diseña: comprende y da forma a tus decisiones.',
    sheetDescription: 'Claridad, criterio y forma de tomar decisiones en tu vida diaria.',
    href: '/explorar',
    hrefLabel: 'Explorar mis ámbitos',
    toneClass: 'mente',
    strokeColor: '#aba5e4',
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
    strokeColor: '#80c5a5',
  },
];

export function HumanMasteryPortrait({ pillars, alignment }: HumanMasteryPortraitProps) {
  const [selected, setSelected] = useState<PillarKey>('ESPIRITU');
  const [infoOpen, setInfoOpen] = useState(false);
  const reduced = useReducedMotion();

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
          <Info size={16} aria-hidden="true" />
          <span className={styles.infoLabel}>Cómo se lee</span>
        </button>
      </div>

      <div className={styles.stage} data-selected-pillar={selected}>
        <svg
          className={styles.geometry}
          viewBox="0 0 560 340"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          {/* Static sacred geometry framing: outer circle, dotted orbit, square and Human Mastery triangle */}
          <circle cx="280" cy="170" r="140" fill="none" stroke="rgba(217, 184, 123, 0.14)" strokeWidth="1" />
          <circle
            cx="280"
            cy="170"
            r="116"
            fill="none"
            stroke="rgba(217, 184, 123, 0.2)"
            strokeWidth="1"
            strokeDasharray="2 7"
          />
          <rect
            x="166"
            y="56"
            width="228"
            height="228"
            fill="none"
            stroke="rgba(243, 240, 234, 0.075)"
            strokeWidth="0.9"
          />
          <polygon
            points="280,32 134,264 426,264"
            fill="none"
            stroke="rgba(217, 184, 123, 0.22)"
            strokeWidth="1"
          />

          {/* Reactive leader lines toward the selected pillar vertex */}
          <line
            x1="280"
            y1="158"
            x2="280"
            y2="42"
            stroke="#d9b87b"
            strokeOpacity={selected === 'ESPIRITU' ? 0.58 : 0.11}
            strokeWidth={selected === 'ESPIRITU' ? 1.5 : 0.8}
            className={styles.geoTransition}
          />
          <line
            x1="264"
            y1="178"
            x2="143"
            y2="259"
            stroke="#aba5e4"
            strokeOpacity={selected === 'MENTE' ? 0.58 : 0.11}
            strokeWidth={selected === 'MENTE' ? 1.5 : 0.8}
            className={styles.geoTransition}
          />
          <line
            x1="296"
            y1="178"
            x2="417"
            y2="259"
            stroke="#80c5a5"
            strokeOpacity={selected === 'CUERPO' ? 0.58 : 0.11}
            strokeWidth={selected === 'CUERPO' ? 1.5 : 0.8}
            className={styles.geoTransition}
          />

          {/* Espíritu vertex */}
          <circle
            cx="280"
            cy="32"
            r={selected === 'ESPIRITU' ? 12 : 7}
            fill={selected === 'ESPIRITU' ? 'rgba(217, 184, 123, 0.24)' : '#14161a'}
            stroke="#d9b87b"
            strokeWidth={selected === 'ESPIRITU' ? 1.8 : 1.1}
            className={styles.geoTransition}
          />
          <circle cx="280" cy="32" r="3.2" fill="#d9b87b" />

          {/* Mente vertex */}
          <circle
            cx="134"
            cy="264"
            r={selected === 'MENTE' ? 12 : 7}
            fill={selected === 'MENTE' ? 'rgba(171, 165, 228, 0.24)' : '#14161a'}
            stroke="#aba5e4"
            strokeWidth={selected === 'MENTE' ? 1.8 : 1.1}
            className={styles.geoTransition}
          />
          <circle cx="134" cy="264" r="3.2" fill="#aba5e4" />

          {/* Cuerpo vertex */}
          <circle
            cx="426"
            cy="264"
            r={selected === 'CUERPO' ? 12 : 7}
            fill={selected === 'CUERPO' ? 'rgba(128, 197, 165, 0.24)' : '#14161a'}
            stroke="#80c5a5"
            strokeWidth={selected === 'CUERPO' ? 1.8 : 1.1}
            className={styles.geoTransition}
          />
          <circle cx="426" cy="264" r="3.2" fill="#80c5a5" />

          {/* Geometric vertex labels positioned cleanly outside the sculpture silhouette */}
          <text
            x="280"
            y="15"
            textAnchor="middle"
            fill="#d9b87b"
            fillOpacity={selected === 'ESPIRITU' ? 1 : 0.68}
            fontSize="10.5"
            fontWeight="680"
            letterSpacing="1.8"
            className={styles.vertexLabel}
          >
            ESPÍRITU
          </text>
          <text
            x="98"
            y="268"
            textAnchor="end"
            fill="#aba5e4"
            fillOpacity={selected === 'MENTE' ? 1 : 0.68}
            fontSize="10.5"
            fontWeight="680"
            letterSpacing="1.8"
            className={styles.vertexLabel}
          >
            MENTE
          </text>
          <text
            x="462"
            y="268"
            textAnchor="start"
            fill="#80c5a5"
            fillOpacity={selected === 'CUERPO' ? 1 : 0.68}
            fontSize="10.5"
            fontWeight="680"
            letterSpacing="1.8"
            className={styles.vertexLabel}
          >
            CUERPO
          </text>
        </svg>

        {/* Direct interactive node hotspots synchronized with pillar tabs */}
        <button
          type="button"
          className={`${styles.nodeHit} ${styles.nodeEspiritu}`}
          aria-label="Seleccionar pilar Espíritu"
          aria-pressed={selected === 'ESPIRITU'}
          onClick={() => setSelected('ESPIRITU')}
        />
        <button
          type="button"
          className={`${styles.nodeHit} ${styles.nodeMente}`}
          aria-label="Seleccionar pilar Mente"
          aria-pressed={selected === 'MENTE'}
          onClick={() => setSelected('MENTE')}
        />
        <button
          type="button"
          className={`${styles.nodeHit} ${styles.nodeCuerpo}`}
          aria-label="Seleccionar pilar Cuerpo"
          aria-pressed={selected === 'CUERPO'}
          onClick={() => setSelected('CUERPO')}
        />

        {/* Original classical standing sculpture from Maximus Kratos repository assets — preserved untouched */}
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
              {isSelected ? (
                <motion.span
                  layoutId="hm-pillar-active-bg"
                  className={styles.pillarActiveBg}
                  transition={reduced ? { duration: 0.01 } : { duration: 0.22, ease: MK_EASE_OUT }}
                  aria-hidden="true"
                />
              ) : null}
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

      <div className={styles.meaningBand} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeDef.key}
            className={styles.meaningInner}
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
            transition={{ duration: reduced ? 0.01 : 0.18, ease: MK_EASE_OUT }}
          >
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
          </motion.div>
        </AnimatePresence>
      </div>

      <p className={styles.caption}>
        Espíritu, Mente y Cuerpo. No son los cuatro ámbitos de Autoconocimiento.
      </p>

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
              {SHOW_GENERAL_ALIGNMENT && alignment.general != null
                ? `Alineación integral actual: ${Math.round(alignment.general)} de 100.`
                : 'Una señal sin respuesta no entra como cero.'}
            </p>
          </div>
        </div>
      </BottomSheet>
    </section>
  );
}
