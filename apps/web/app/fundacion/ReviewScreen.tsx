'use client';

import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { activityLineSummary, groupPendingCopy, isPendingConfig } from '@/lib/life/copy';
import styles from '@/components/life/Fundacion.module.css';
import type { Activity, ReviewGroup } from '@/lib/life/model';
import { excessMinutes, formatMinutes, remainingMinutes, reservedMinutes, weekLoadMinutes, type TimeReport } from '@/lib/life/time';
import type { Blocker, GroupStatus } from '@/lib/life/sufficiency';
import { restHabitual, setupReady } from '@/lib/life/progression';
import { TypeMark } from '@/components/life/TypeMark';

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
  const overload = excessMinutes(report) > 0;
  const habitual = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric');
  const metrics = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric');
  const wishes = activities.filter((activity) => activity.incorporation === 'ASPIRATIONAL');
  const pendingActivities = habitual.filter(isPendingConfig);
  const rest = restHabitual(activities);
  const restOk = Boolean(rest && !isPendingConfig(rest));
  const ready = !persistBlocked && blockers.length === 0 && !(overload && !overloadAccepted);

  return (
    <section>
      <h1 className={styles.titleCompact}>Revisa tu rutina</h1>
      <p className={styles.leadTight}>
        {ready
          ? 'Si algo no refleja tu vida actual, edítalo antes de confirmar.'
          : 'Resuelve lo que falta. No es un paso más de configuración.'}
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
          <dt>Sin hora fija</dt>
          <dd>{formatMinutes(report.estimatedMinutes)}</dd>
        </div>
        {metrics.length > 0 ? (
          <div>
            <dt>{metrics.length === 1 ? 'Indicador' : 'Indicadores'}</dt>
            <dd>{metrics.length}</dd>
          </div>
        ) : null}
        {wishes.length > 0 ? (
          <div>
            <dt>{wishes.length === 1 ? 'Deseo' : 'Deseos'}</dt>
            <dd>{wishes.length}</dd>
          </div>
        ) : null}
      </dl>
      <p className={styles.muted}>
        Tiempo descrito: {formatMinutes(weekLoadMinutes(report))}. Tiempo sin describir según tu estimación:{' '}
        {formatMinutes(remainingMinutes(report))}.
      </p>
      <ul className={styles.setupList}>
        {habitual.map((activity) => (
          <li key={activity.id}>
            <button type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
              <span className={styles.activityName}>
                <TypeMark type={activity.type} catalogKey={activity.catalogKey} />
                {activity.name}
              </span>
              <span className={styles.activityHours}>
                {isPendingConfig(activity) ? 'Pendiente' : activityLineSummary(activity)}
              </span>
            </button>
          </li>
        ))}
        {metrics.map((activity) => (
          <li key={activity.id}>
            <button type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
              <span className={styles.activityName}>
                <TypeMark type={activity.type} catalogKey={activity.catalogKey} />
                {activity.name}
              </span>
              <span className={styles.activityHours}>{activityLineSummary(activity)}</span>
            </button>
          </li>
        ))}
        {wishes.map((activity) => (
          <li key={activity.id}>
            <button type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
              <span className={styles.activityName}>{activity.name}</span>
              <span className={styles.activityHours}>Deseo</span>
            </button>
          </li>
        ))}
      </ul>
      {persistBlocked ? null : restOk && setupReady(activities) && report.conflictMinutes === 0 ? null : (
        <p className={styles.muted}>
          {!restOk
            ? 'Falta el descanso configurado.'
            : !setupReady(activities)
              ? 'Faltan actividades habituales configuradas.'
              : 'Hay conflictos exclusivos.'}
        </p>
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
      {overload && !overloadAccepted ? (
        <div className={styles.warnCard}>
          <strong>Has indicado más de 168 h de actividades en la semana</strong>
          <p className={styles.muted}>Revisa la distribución o confirma que representa tu rutina.</p>
          <CheckboxField
            checked={overloadAccepted}
            onCheckedChange={(next) => onAcceptOverload(next === true)}
            label="Mantengo esta estimación, aunque supere la semana"
          />
        </div>
      ) : null}
      {overload && overloadAccepted ? (
        <p className={styles.okLine}>Mantienes esta estimación aunque supere la semana.</p>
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
        {metrics > 0 ? (
          <div className={styles.doneStat}>
            <b>{metrics}</b>
            <span>{metrics === 1 ? 'Indicador' : 'Indicadores'}</span>
          </div>
        ) : null}
        {wishes > 0 ? (
          <div className={styles.doneStat}>
            <b>{wishes}</b>
            <span>{wishes === 1 ? 'Deseo' : 'Deseos'}</span>
          </div>
        ) : null}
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
