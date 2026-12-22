'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { StatusDot, type StatusDotTone } from '@/components/ui/StatusDot';
import { MkIcon, territoryIdentity } from '@/components/ui/MkIcon';
import { planStageTone } from '@/components/member/plan-stage-tone';
import { planStageLabel, territoryDisplayLabel } from '@/lib/territory-ui-copy';
import type { PlanRow } from '@/lib/journey-api';
import styles from './ActivePlanWidget.module.css';

export interface ActivePlanWidgetProps {
  plan: PlanRow;
  stage: string;
}

function dotTone(stage: string): StatusDotTone {
  const tone = planStageTone(stage);
  if (tone === 'success') return 'success';
  if (tone === 'warning') return 'gold';
  return 'muted';
}

/**
 * ActivePlanWidget — Differentiated personal commitment card for PlansIndex.
 * Visually distinguishes active/maintenance plans, resumable drafts (PREPARING),
 * and paused/closed history without fabricating percentages or duplicating chrome.
 */
export function ActivePlanWidget({ plan, stage }: ActivePlanWidgetProps) {
  const isActive = stage === 'ACTIVE' || stage === 'MAINTENANCE';
  const isDraft = stage === 'PREPARING';
  const isClosed = stage === 'CLOSED';
  const tone = planStageTone(stage);
  const outcomeText =
    plan.outcome?.trim() && plan.outcome.trim() !== plan.title.trim() ? plan.outcome.trim() : null;
  const activeActions = (plan.actions ?? []).filter((a) => a.active !== false && !a.pausedAt);
  const weeklyCount = activeActions.reduce(
    (sum, a) => sum + (typeof a.occasionsPerWeek === 'number' && a.occasionsPerWeek > 0 ? a.occasionsPerWeek : 1),
    0,
  );
  const actionContext =
    isActive && activeActions.length > 0
      ? `${activeActions.length === 1 ? '1 acción activa' : `${activeActions.length} acciones activas`}${weeklyCount > 0 ? ` · ${weeklyCount} por semana` : ''}`
      : null;

  const hint =
    stage === 'PAUSED'
      ? 'Retómalo desde la ficha'
      : stage === 'CLOSED'
        ? 'Consulta lo que quedó guardado'
        : isDraft
          ? 'Borrador guardado en el punto donde lo dejaste'
          : null;

  const primaryHref = isDraft
    ? `/disenar/${plan.id}`
    : isActive
      ? `/semana?planId=${encodeURIComponent(plan.id)}`
      : null;

  const primaryLabel = isDraft
    ? 'Continuar diseño'
    : isActive
      ? 'Ir a mi semana'
      : null;

  const identity = territoryIdentity(plan.territory ?? null);
  return (
    <article
      className={`${styles.card} ${
        isActive ? styles.cardActive : isDraft ? styles.cardDraft : isClosed ? styles.cardClosed : ''
      }`}
    >
      <div className={styles.top}>
        <p className={styles.eyebrow}>
          <span className={styles.iconTile} style={{ color: identity.color, background: identity.bg }} aria-hidden="true">
            <MkIcon concept={identity.concept} size={14} />
          </span>
          <span>{territoryDisplayLabel(plan.territory ?? null)}</span>
        </p>
        {isDraft ? null : (
          <span className={styles.stageChip} data-tone={tone}>
            <StatusDot tone={dotTone(stage)} />
            {planStageLabel(stage)}
          </span>
        )}
      </div>

      <Link href={`/planes/${plan.id}`} className={styles.titleLink}>
        <h2 className={styles.title}>{plan.title}</h2>
      </Link>

      {outcomeText ? <p className={styles.outcome}>{outcomeText}</p> : null}
      {actionContext ? <p className={styles.actionContext}>{actionContext}</p> : null}
      {hint ? <p className={styles.hint}>{hint}</p> : null}

      <div className={styles.footer}>
        {primaryHref && primaryLabel ? (
          <Link href={primaryHref} className={styles.actionLink}>
            <span>{primaryLabel}</span>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        ) : (
          <Link href={`/planes/${plan.id}`} className={styles.detailLink}>
            <span>Ver ficha</span>
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        )}
        {primaryHref ? (
          <Link href={`/planes/${plan.id}`} className={styles.detailLink}>
            <span>Ver plan</span>
          </Link>
        ) : null}
      </div>
    </article>
  );
}
