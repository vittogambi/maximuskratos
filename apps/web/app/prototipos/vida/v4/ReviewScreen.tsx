'use client';

import { Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckboxField } from '@/components/ui/Checkbox';
import { groupPendingCopy } from './copy';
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
}) {
  const pending = groups.filter((group) => group.status === 'pending');
  const overload = overloadWarning(report);
  const habitual = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric').length;
  const metrics = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric').length;

  return (
    <section>
      <h1 className={styles.titleCompact}>Antes de confirmar</h1>
      <p className={styles.leadTight}>Mira si falta un grupo de tu vida o si queda un problema de horario. Los grupos pendientes avisan, no bloquean.</p>
      <p className={styles.muted}>
        {habitual} {habitual === 1 ? 'actividad habitual' : 'actividades habituales'}
        {metrics ? `, ${metrics === 1 ? '1 indicador' : `${metrics} indicadores`}` : ''}. {formatMinutes(reservedMinutes(report))} con
        horario, {formatMinutes(report.estimatedMinutes)} estimadas.
      </p>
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
      {blockers.map((blocker) => (
        <p key={blocker.code} className={styles.warnCard}>
          {blocker.text}
        </p>
      ))}
      {blockers.some((blocker) => blocker.code === 'conflict') ? (
        <Button variant="ghost" onClick={onBackToCalendar}>
          Volver al calendario
        </Button>
      ) : null}
      <h2 className={styles.sectionTitle}>¿Falta algo de tu vida?</h2>
      <p className={styles.muted}>{groupPendingCopy(pending.length)}</p>
      {groups.map((group) => {
        const members = activities.filter(
          (activity) => activity.incorporation === 'INCORPORATED' && activity.reviewGroup === group.id && activity.role !== 'metric',
        );
        return (
          <div key={group.id} className={styles.groupRow}>
            <div>
              <strong>{group.label}</strong>
              <p className={styles.muted}>
                {group.status === 'represented'
                  ? members.map((item) => item.name).join(', ')
                  : group.status === 'skipped'
                    ? 'No aplica en tu vida'
                    : 'Todavía no lo revisaste'}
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
  onSeeWeek,
  onContinue,
}: {
  activities: Activity[];
  report: TimeReport;
  onSeeWeek: () => void;
  onContinue?: () => void;
}) {
  const habitual = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric').length;
  const metrics = activities.filter((activity) => activity.incorporation === 'INCORPORATED' && activity.role === 'metric').length;
  return (
    <section className={styles.done}>
      <div className={styles.doneMark} aria-hidden="true">
        <Check size={28} strokeWidth={2.4} />
      </div>
      <h1 className={styles.title}>Tu semana tiene un lugar</h1>
      <p className={styles.lead}>Ya puedes ver cómo se reparte tu tiempo y dónde encaja lo que quieres incorporar.</p>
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
          <b>{formatMinutes(reservedMinutes(report))}</b>
          <span>Con horario</span>
        </div>
        <div className={styles.doneStat}>
          <b>{formatMinutes(report.estimatedMinutes)}</b>
          <span>Estimado sin ubicar</span>
        </div>
      </div>
      <Button variant="secondary" size="lg" className={styles.cta} onClick={onSeeWeek}>
        Ver mi semana
      </Button>
      {onContinue ? (
        <Button variant="ghost" size="lg" className={styles.cta} onClick={onContinue}>
          Ir a Inicio
        </Button>
      ) : null}
      <p className={styles.muted}>Podrás modificarla cuando tu vida cambie.</p>
    </section>
  );
}
