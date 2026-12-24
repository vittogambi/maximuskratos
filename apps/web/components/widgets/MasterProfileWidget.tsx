'use client';

import Link from 'next/link';
import { Brain, ChevronDown, ChevronRight, Compass, Flame } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { SHOW_GENERAL_ALIGNMENT } from '@/lib/product-phase';
import styles from './MasterProfileWidget.module.css';

export type MasterProfileWidgetProps = {
  intelligence: MemberIntelligenceView;
};

const PILLAR_META: Record<string, { subtitle: string; Icon: typeof Compass }> = {
  ESPIRITU: { subtitle: 'Sentido, propósito y dirección vital.', Icon: Compass },
  MENTE: { subtitle: 'Claridad, criterio y toma de decisiones.', Icon: Brain },
  CUERPO: { subtitle: 'Energía, bienestar y constancia física.', Icon: Flame },
};

function formatPillarScore(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'En exploración';
  return `${Math.round(value)} / 100`;
}

function formatIndexScore(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'En exploración';
  return `${Math.round(value)} / 100`;
}

function purposeComponentStageLabel(level: number | null, stage: string): string {
  if ((level ?? 0) === 0 || stage === 'Sin trabajo documentado') return 'Por explorar';
  if (stage === 'En curso') return 'En exploración';
  return stage;
}

/**
 * Progressive Master Profile (Human Mastery — Reflection + Performance).
 * - Never hides a valid zero and never shows a misleading 0/100 when depth components have not started.
 * - Keeps technical version IDs inside collapsible methodological details.
 */
export function MasterProfileWidget({ intelligence }: MasterProfileWidgetProps) {
  const { alignment, depth, pillars, territories } = intelligence;
  const totalSettled = territories.reduce((acc, t) => acc + t.coverage.settled, 0);
  const totalRequired = territories.reduce((acc, t) => acc + t.coverage.required, 0);
  const hasAnyAnswers = alignment.coverage.eligible > 0 || totalSettled > 0;
  const workedDepth = depth.components.filter((c) => (c.level ?? 0) > 0).length;
  const explorationPct = totalRequired > 0 ? Math.round((totalSettled / totalRequired) * 100) : 0;

  return (
    <section className={styles.surface} aria-labelledby="mk-master-profile-title">
      <div className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.eyebrow}>Lo que conoces</p>
          <h2 id="mk-master-profile-title" className={styles.title}>
            Pilares, exploración y profundidad
          </h2>
          <p className={styles.lead}>
            El progreso de exploración cuenta preguntas respondidas. La alineación y la profundidad solo aparecen cuando el instrumento puede calcularlas.
          </p>
        </div>
        {hasAnyAnswers && totalRequired > 0 ? (
          <div className={styles.heroRing}>
            <ProgressRing
              value={totalSettled}
              max={totalRequired}
              size={72}
              strokeWidth={5}
              label={`Preguntas con registro: ${totalSettled} de ${totalRequired}. No es una valoración personal.`}
            />
            <span className={styles.ringCaption}>
              Preguntas con registro
              <strong>
                {totalSettled} de {totalRequired}
              </strong>
            </span>
          </div>
        ) : null}
      </div>

      {!hasAnyAnswers ? (
        <Link href="/diagnostico" className={styles.startLink}>
          <span>Explorar a tu ritmo</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <>
          <div className={styles.pillars} aria-label="Pilares">
            {pillars.map((p) => {
              const meta = PILLAR_META[p.pillar] ?? { subtitle: '', Icon: Compass };
              const Icon = meta.Icon;
              const isReady = p.value != null;
              const tone = p.pillar === 'ESPIRITU'
                ? styles.pillarEspiritu
                : p.pillar === 'MENTE'
                  ? styles.pillarMente
                  : p.pillar === 'CUERPO'
                    ? styles.pillarCuerpo
                    : '';
              return (
                <div key={p.pillar} className={`${styles.pillarItem} ${tone}`}>
                  <div className={styles.pillarHead}>
                    <Icon size={16} className={styles.pillarIcon} aria-hidden="true" />
                    <span className={styles.pillarName}>{p.label}</span>
                  </div>
                  <strong className={isReady ? `${styles.pillarVal} ${styles.pillarValReady}` : styles.pillarValPlain}>
                    {formatPillarScore(p.value)}
                  </strong>
                  {isReady ? (
                    <span className={styles.pillarTrack} aria-hidden="true">
                      <span className={styles.pillarFill} style={{ width: `${Math.max(0, Math.min(100, Math.round(p.value!)))}%` }} />
                    </span>
                  ) : null}
                  <span className={styles.pillarSub}>{meta.subtitle}</span>
                </div>
              );
            })}
          </div>

          <div className={styles.indexStrip}>
            {SHOW_GENERAL_ALIGNMENT ? (
              <div className={styles.indexCell}>
                <span className={styles.indexLabel}>Alineación integral</span>
                <strong className={styles.indexValue}>{formatIndexScore(alignment.general)}</strong>
                <span className={styles.indexSub}>
                  {alignment.coverage.eligible === 0
                    ? `Sin señales elegibles todavía, de ${alignment.coverage.required} posibles.`
                    : `${alignment.coverage.eligible} de ${alignment.coverage.required} señales elegibles`}
                </span>
              </div>
            ) : (
              <div className={styles.indexCell}>
                <span className={styles.indexLabel}>Señales elegibles</span>
                <strong className={styles.indexValue}>
                  {alignment.coverage.eligible} de {alignment.coverage.required}
                </strong>
                <span className={styles.indexSub}>
                  {alignment.coverage.eligible === 0
                    ? 'Sin señales elegibles todavía.'
                    : 'Cobertura de señales, no una nota personal.'}
                </span>
              </div>
            )}
            <div className={styles.indexCell}>
              <span className={styles.indexLabel}>Exploración del propósito</span>
              <strong className={styles.indexValue}>
                {workedDepth === 0
                  ? 'Por explorar'
                  : workedDepth === depth.components.length && depth.general != null
                    ? formatIndexScore(depth.general)
                    : `${workedDepth} de ${depth.components.length} explorados`}
              </strong>
              <span className={styles.indexSub}>
                {workedDepth === 0
                  ? `Ninguno de los ${depth.components.length} componentes tiene elaboración.`
                  : `${workedDepth} de ${depth.components.length} componentes con elaboración`}
              </span>
            </div>
          </div>

          <div className={styles.block}>
            <h3 className={styles.blockTitle}>Cuatro ámbitos</h3>
            <p className={styles.blockLead}>
              La cifra es progreso de exploración del instrumento, no un índice del ámbito.
            </p>
            <div className={styles.territories} aria-label="Progreso por ámbito">
              {territories.map((t) => {
                const pct = t.coverage.required > 0 ? Math.round((t.coverage.settled / t.coverage.required) * 100) : null;
                const coverageLabel = t.coverage.required === 0
                  ? 'Sin preguntas'
                  : t.coverage.settled === 0
                    ? `Sin respuestas, de ${t.coverage.required}`
                    : `${t.coverage.settled} de ${t.coverage.required}`;
                const planLabel = [
                  t.activePlans > 0 ? `${t.activePlans} en marcha` : '',
                  t.closedPlans > 0 ? `${t.closedPlans} cerrado${t.closedPlans > 1 ? 's' : ''}` : '',
                ].filter(Boolean).join(', ');
                return (
                  <Link key={t.territory} href={`/ambito/${t.territory}`} className={styles.territoryRow}>
                    <div className={styles.territoryMain}>
                      <div className={styles.territoryTop}>
                        <span className={styles.territoryName}>{t.label}</span>
                        <span className={styles.territoryMeta}>
                          {coverageLabel}
                          {planLabel ? `, ${planLabel}` : ''}
                        </span>
                      </div>
                      {pct !== null && t.coverage.settled > 0 ? (
                        <span className={styles.covBar} aria-hidden="true">
                          <span
                            className={`${styles.covFill} ${pct === 100 ? styles.covFillDone : ''}`}
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                      ) : null}
                    </div>
                    <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>

          <details className={styles.fold}>
            <summary className={styles.foldSummary}>
              <span>
                {workedDepth === 0
                  ? `Componentes de propósito, ninguno de los ${depth.components.length} elaborado`
                  : `Componentes de propósito, ${workedDepth} de ${depth.components.length} con elaboración`}
              </span>
              <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
            </summary>
            <ul className={styles.depthList}>
              {depth.components.map((c) => (
                <li key={c.component} className={styles.depthRow}>
                  <span className={styles.depthName}>{c.label}</span>
                  <span className={styles.depthStage}>{purposeComponentStageLabel(c.level, c.stage)}</span>
                </li>
              ))}
            </ul>
          </details>

          <details className={styles.fold}>
            <summary className={styles.foldSummary}>
              <span>Cómo se construye tu perfil</span>
              <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
            </summary>
            <p className={styles.methodNote}>
              La alineación ({alignment.methodVersion}) usa señales elegibles según la metodología. Una señal sin respuesta no entra como cero. La profundidad ({depth.methodVersion}) describe el trabajo documentado en cada componente. El número general aparece solo cuando los nueve tienen trabajo. No elige tu prioridad.
            </p>
          </details>
        </>
      )}
    </section>
  );
}