'use client';

import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { groupPendingCopy, isPendingConfig } from './copy';
import styles from './Fundacion.module.css';
import type { Activity, ReviewGroup } from './model';
import { formatMinutes, overloadWarning, reservedMinutes, type TimeReport } from './time';
import type { Blocker, GroupStatus } from './sufficiency';

export function ReviewScreen({
  activities,
  report,
  groups,
  blockers,
  overloadAccepted,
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
  const ready = blockers.length === 0 && !(overload && !overloadAccepted);

  return (
    <section>
      <h1 className={styles.titleCompact}>
        {ready ? 'Tu semana está lista para confirmar' : 'Terminemos de organizar tu semana'}
      </h1>
      <p className={styles.leadTight}>
        {ready
          ? 'Revisa el resumen. Si algo no refleja tu vida actual, puedes editarlo antes de confirmar.'
          : 'Resuelve lo que falta. Cada problema abre el editor o el paso correspondiente.'}
      </p>
      <p className={styles.muted}>
        {habitual.length === 1 ? '1 actividad habitual' : `${habitual.length} actividades habituales`}
        {metrics.length ? `, ${metrics.length === 1 ? '1 indicador' : `${metrics.length} indicadores`}` : ''}
        {wishes.length ? `, ${wishes.length === 1 ? '1 deseo' : `${wishes.length} deseos`}` : ''}.{' '}
        {formatMinutes(reservedMinutes(report))} con horario, {formatMinutes(report.estimatedMinutes)} estimadas.
      </p>
      {blockers.map((blocker) => (
        <div key={blocker.code} className={styles.warnCard}>
          <strong>{blocker.text}</strong>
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
      {pendingActivities.length > 0 ? (
        <ul className={styles.overloadList}>
          {pendingActivities.map((activity) => (
            <li key={activity.id}>
              <button type="button" className={styles.overloadItem} onClick={() => onEdit(activity.id)}>
                <span>{activity.name}</span>
                <span>Configurar</span>
              </button>
            </li>
          ))}
        </ul>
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
      <h2 className={styles.sectionTitle}>¿Falta algo de tu vida?</h2>
      <p className={styles.muted}>{groupPendingCopy(pendingGroups.length)}</p>
      {groups.map((group) => {
        const members = activities.filter(
          (activity) =>
            activity.incorporation === 'INCORPORATED' &&
            activity.reviewGroup === group.id &&
            activity.role !== 'metric' &&
            !isPendingConfig(activity),
        );
        return (
          <div key={group.id} className={styles.groupRow}>
            <div>
              <strong>{group.label}</strong>
              <p className={styles.muted}>
                {group.status === 'represented'
                  ? members.length
                    ? `Incluido en tu semana: ${members.map((item) => item.name).join(', ')}`
                    : 'Incluido en tu semana'
                  : group.status === 'skipped'
                    ? 'Revisado: no necesito añadir nada'
                    : 'Todavía puedes añadir actividades'}
              </p>
            </div>
            {group.status === 'pending' ? (
              <div className={styles.groupActions}>
                {group.id !== 'rest_care' ? (
                  <Button variant="ghost" onClick={() => onSkip(group.id)}>
                    No aplica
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
      <h1 className={styles.title}>Tu punto de partida está listo</h1>
      <p className={styles.lead}>
        Ya conoces cómo se organiza tu semana. Ahora podrás trabajar en tus objetivos teniendo en cuenta tu vida real.
      </p>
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
      <p className={styles.muted}>Podrás modificarla cuando tu vida cambie.</p>
    </section>
  );
}
