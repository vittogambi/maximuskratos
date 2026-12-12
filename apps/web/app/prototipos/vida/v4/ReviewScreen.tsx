'use client';

import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { groupPendingCopy, isPendingConfig } from './copy';
import styles from './Fundacion.module.css';
import type { Activity, ReviewGroup } from './model';
import { formatMinutes, overloadWarning, reservedMinutes, type TimeReport } from './time';
import type { Blocker, GroupStatus } from './sufficiency';
import { restHabitual, setupReady } from './progression';

export function ReviewScreen({
  activities,
  report,
  groups,
  blockers,
  overloadAccepted,
  persistBlocked = false,
  onSkip,
  onAcceptOverload,
  onBackToInventory,
  onBackToCalendar,
  onEdit,
  onConfigureStep,
}: {
  activities: Activity[];
  report: TimeReport;
  groups: { id: ReviewGroup; label: string; status: GroupStatus }[];
  blockers: Blocker[];
  overloadAccepted: boolean;
  persistBlocked?: boolean;
  onSkip: (group: ReviewGroup) => void;
  onAcceptOverload: (accepted: boolean) => void;
  onBackToInventory: () => void;
  onBackToCalendar: () => void;
  onEdit: (id: string) => void;
  onConfigureStep: (step: number) => void;
}) {
  const pendingGroups = groups.filter((group) => group.status === 'pending');
  const overload = overloadWarning(report);
  const habitual = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const metrics = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric');
  const wishes = activities.filter((activity) => activity.incorporation === 'ASPIRATIONAL');
  const pendingActivities = habitual.filter(isPendingConfig);
  const rest = restHabitual(activities);
  const restOk = Boolean(rest && !isPendingConfig(rest));
  const ready = !persistBlocked && blockers.length === 0 && !(overload && !overloadAccepted);

  return (
    <section>
      <h1 className={styles.titleCompact}>
        {ready ? 'Tu semana está lista para confirmar' : 'Hay algo pendiente antes de confirmar'}
      </h1>
      <p className={styles.leadTight}>
        {ready
          ? 'Revisa el resumen. Si algo no refleja tu vida actual, puedes editarlo antes de confirmar.'
          : 'Resuelve lo que falta. No es un paso más de configuración: es la revisión de lo ya organizado.'}
      </p>
      <dl className={styles.reviewSummary}>
        <div>
          <dt>Actividades habituales</dt>
          <dd>{habitual.length}</dd>
        </div>
        <div>
          <dt>Con horario</dt>
          <dd>{formatMinutes(reservedMinutes(report))}</dd>
        </div>
        <div>
          <dt>Flexibles estimadas</dt>
          <dd>{formatMinutes(report.estimatedMinutes)}</dd>
        </div>
        <div>
          <dt>Indicadores</dt>
          <dd>{metrics.length}</dd>
        </div>
        <div>
          <dt>Deseos</dt>
          <dd>{wishes.length}</dd>
        </div>
      </dl>
      {persistBlocked ? null : (
      <ul className={styles.checkList}>
        <li data-ok={restOk ? '1' : '0'}>{restOk ? 'Descanso configurado' : 'Falta el descanso configurado'}</li>
        <li data-ok={setupReady(activities) ? '1' : '0'}>
          {setupReady(activities) ? 'Actividades suficientes' : 'Faltan actividades habituales configuradas'}
        </li>
        <li data-ok={report.conflictMinutes === 0 ? '1' : '0'}>
          {report.conflictMinutes === 0 ? 'Sin conflictos exclusivos pendientes' : 'Hay conflictos exclusivos'}
        </li>
      </ul>
      )}
      {blockers.length > 0 || pendingActivities.length > 0 ? (
        <div className={styles.recovery} role="alert">
          {blockers.map((blocker) => (
            <div key={blocker.code}>
              <p>{blocker.text}</p>
              {blocker.action ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (blocker.activityId) onEdit(blocker.activityId);
                    else if (blocker.code === 'conflict') onBackToCalendar();
                    else onConfigureStep(blocker.step);
                  }}
                >
                  {blocker.action}
                </Button>
              ) : null}
            </div>
          ))}
          {pendingActivities.map((activity) => (
            <button key={activity.id} type="button" className={styles.overloadItem} onClick={() => onEdit(activity.id)}>
              <span>{activity.name}</span>
              <span>Configurar</span>
            </button>
          ))}
        </div>
      ) : null}
      {overload ? (
        <div className={styles.warnCard}>
          <strong>La estimación supera las 168 h</strong>
          <p className={styles.muted}>Puedes confirmarla si es así en tu vida, con una aceptación explícita.</p>
          <CheckboxField
            checked={overloadAccepted}
            onCheckedChange={onAcceptOverload}
            label="Mantengo esta estimación, aunque supere la semana"
          />
        </div>
      ) : null}
      <details className={styles.details}>
        <summary>¿Quieres comprobar si olvidaste algo?</summary>
        <p className={styles.muted}>{groupPendingCopy(pendingGroups.length)}</p>
        {groups.map((group) => {
          const members = activities.filter(
            (activity) =>
              activity.incorporation === 'INCORPORATED' &&
              activity.reviewGroup === group.id &&
              activity.role !== 'metric' &&
              !isPendingConfig(activity),
          );
          const selectedPending = activities.filter(
            (activity) =>
              activity.incorporation === 'INCORPORATED' &&
              activity.reviewGroup === group.id &&
              activity.role !== 'metric' &&
              isPendingConfig(activity),
          );
          return (
            <div key={group.id} className={styles.groupRow}>
              <div>
                <strong>{group.label}</strong>
                <p className={styles.muted}>
                  {group.status === 'represented'
                    ? members.length
                      ? `Incluido: ${members.map((item) => item.name).join(', ')}`
                      : 'Incluido'
                    : selectedPending.length > 0
                      ? `Seleccionado, pendiente: ${selectedPending.map((item) => item.name).join(', ')}`
                      : group.status === 'skipped'
                        ? 'Revisado sin añadir'
                        : 'No revisado'}
                </p>
              </div>
              {group.status === 'pending' ? (
                <div className={styles.groupActions}>
                  {group.id !== 'rest_care' ? (
                    <Button variant="ghost" onClick={() => onSkip(group.id)}>
                      Revisado, sin añadir
                    </Button>
                  ) : null}
                  <Button variant="ghost" onClick={onBackToInventory}>
                    {group.id === 'rest_care' ? 'Añadir descanso' : 'Añadir'}
                  </Button>
                </div>
              ) : null}
              {group.status === 'skipped' ? (
                <Button variant="ghost" onClick={() => onSkip(group.id)}>
                  Deshacer
                </Button>
              ) : null}
            </div>
          );
        })}
      </details>
    </section>
  );
}

export function DoneScreen({
  activities,
  report,
}: {
  activities: Activity[];
  report: TimeReport;
  onSeeWeek?: () => void;
  onContinue?: () => void;
}) {
  const habitual = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric').length;
  const metrics = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric').length;
  const wishes = activities.filter((activity) => activity.incorporation === 'ASPIRATIONAL').length;
  return (
    <section className={styles.done}>
      <div className={styles.doneMark} aria-hidden="true">
        <Check size={28} strokeWidth={2.4} />
      </div>
      <h1 className={styles.title}>Tu rutina está lista</h1>
      <p className={styles.lead}>Ya puedes revisar cómo se organiza tu semana.</p>
      <div className={styles.doneStats}>
        <div className={styles.doneStat}>
          <b>{habitual}</b>
          <span>Actividades habituales</span>
        </div>
        <div className={styles.doneStat}>
          <b>{metrics}</b>
          <span>{metrics === 1 ? 'Indicador' : 'Indicadores'}</span>
        </div>
        <div className={styles.doneStat}>
          <b>{wishes}</b>
          <span>{wishes === 1 ? 'Deseo' : 'Deseos'}</span>
        </div>
        <div className={styles.doneStat}>
          <b>{formatMinutes(reservedMinutes(report))}</b>
          <span>Con horario</span>
        </div>
        <div className={styles.doneStat}>
          <b>{formatMinutes(report.estimatedMinutes)}</b>
          <span>Estimado sin hora fija</span>
        </div>
      </div>
    </section>
  );
}
