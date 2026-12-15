'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Compass } from 'lucide-react';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import { ikigaiApi, type IkigaiResult } from '@/lib/ikigai-api';
import { readStoredSession } from '@/lib/ikigai-ui/storage';
import styles from './DirectionSummary.module.css';

export type DirectionSummaryProps = {
  direction: NonNullable<MemberIntelligenceView['life']>['direction'] | null;
  shownInHero?: boolean;
  purposeSheet?: MemberIntelligenceView['purposeSheet'];
  depth: MemberIntelligenceView['depth'];
};

export function DirectionSummary({ direction, shownInHero = false, purposeSheet, depth }: DirectionSummaryProps) {
  const [ikigaiInfo, setIkigaiInfo] = useState<{
    sessionId: string;
    completed: boolean;
    synthesis: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ikigaiApi
      .listMine(5)
      .then((res) => {
        if (cancelled) return;
        const completed = res.sessions.find((s) => s.status === 'COMPLETED' || s.status === 'FOLLOW_UP');
        const active = res.sessions.find((s) => s.status === 'NEW' || s.status === 'IN_PROGRESS');
        const chosen = completed ?? active ?? null;
        if (chosen) {
          setIkigaiInfo({
            sessionId: chosen.id,
            completed: chosen.status === 'COMPLETED' || chosen.status === 'FOLLOW_UP',
            synthesis: chosen.synthesisText ?? null,
          });
        }
      })
      .catch(() => {
        // Fallback only when not authenticated or list unavailable
        const stored = readStoredSession();
        if (!stored || cancelled) return;
        void Promise.all([
          ikigaiApi.getSession(stored.sessionId, stored.token).catch(() => null),
          ikigaiApi.result(stored.sessionId, stored.token).catch(() => null),
        ]).then(([res, resultRes]) => {
          if (cancelled || !res) return;
          const completed = res.session.status === 'COMPLETED' || res.session.status === 'FOLLOW_UP';
          const resObj: IkigaiResult | null = resultRes?.result ?? null;
          const primary = resObj?.selectedHypothesisId
            ? resObj.hypotheses.find((h) => h.id === resObj.selectedHypothesisId)
            : resObj?.hypotheses?.[0];
          setIkigaiInfo({
            sessionId: stored.sessionId,
            completed,
            synthesis: primary?.text?.trim() || null,
          });
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
  const ikigaiHref = ikigaiInfo
    ? ikigaiInfo.completed
      ? `/ikigai/s/${ikigaiInfo.sessionId}/resultado`
      : `/ikigai/s/${ikigaiInfo.sessionId}`
    : '/ikigai/empezar';
  const ikigaiLabel = ikigaiInfo
    ? ikigaiInfo.completed
      ? 'Consultar mi IKIGAI'
      : 'Continuar mi IKIGAI'
    : 'Explorar mi IKIGAI';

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
                ? `Hoja de propósito: ${workedCount} de ${totalComponents} perspectivas con reflexión.`
                : 'Herramientas independientes para profundizar tu dirección cuando lo desees.'}
            </p>
            {ikigaiInfo?.synthesis ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  border: '1px solid rgba(221, 184, 120, 0.22)',
                  background: 'rgba(221, 184, 120, 0.04)',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#ddb878' }}>
                  Síntesis de IKIGAI
                </span>
                <p style={{ margin: 0, fontFamily: 'var(--font-editorial)', fontSize: 14.5, lineHeight: 1.45, color: '#f4f1ea' }}>
                  «{ikigaiInfo.synthesis}»
                </p>
              </div>
            ) : null}
            <div className={styles.links}>
              <Link href="/proposito" className={styles.goldLink}>
                <span>Revisar mi dirección</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/proposito/hoja" className={styles.subtleLink}>
                <span>Hoja de propósito</span>
                <ChevronRight size={16} aria-hidden="true" />
              </Link>
              <Link href={ikigaiHref} className={styles.subtleLink}>
                <span>{ikigaiLabel}</span>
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
