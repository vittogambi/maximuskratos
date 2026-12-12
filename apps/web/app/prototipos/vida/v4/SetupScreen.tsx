'use client';

import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { activityLineSummary, isPendingConfig, programmingKind } from './copy';
import styles from './Fundacion.module.css';
import type { Activity } from './model';
import { TypeMark } from './TypeMark';
import { setupHint } from './progression';

export function SetupScreen({
  activities,
  onEdit,
  onIncorporate,
  onWish,
  onRemove,
  onAddRest,
}: {
  activities: Activity[];
  onEdit: (id: string) => void;
  onIncorporate: (id: string) => void;
  onWish?: (id: string) => void;
  onRemove?: (id: string) => void;
  onAddRest?: () => void;
}) {
  const temporal = activities.filter(
    (activity) => activity.incorporation === 'INCORPORATED' && activity.role !== 'metric' && activity.schedule.kind !== 'metric',
  );
  const configured = temporal.filter((activity) => !isPendingConfig(activity));
  const pending = temporal.filter(isPendingConfig);
  const rest = activities.find((activity) => activity.role === 'rest' && activity.incorporation === 'INCORPORATED');
  const metrics = activities.filter((activity) => programmingKind(activity) === 'metric');
  const wishes = activities.filter((activity) => programmingKind(activity) === 'wish');
  const empty = temporal.length === 0;

  return (
    <section>
      <h1 className={styles.titleCompact}>Dale un lugar a cada actividad</h1>
      <p className={styles.leadTight}>Cuéntanos cuándo las haces o cuánto tiempo les dedicas.</p>
      <p className={styles.progressNote}>
        {empty
          ? setupHint(activities)
          : `${configured.length} de ${temporal.length} ${temporal.length === 1 ? 'actividad lista' : 'actividades listas'}.`}
      </p>
      {empty ? (
        <div className={styles.recovery} role="status">
          <p>Los indicadores y los deseos no alcanzan para organizar tu semana.</p>
          {onAddRest ? (
            <Button variant="secondary" onClick={onAddRest}>
              Identificar mi rutina
            </Button>
          ) : null}
        </div>
      ) : null}
      {rest && isPendingConfig(rest) ? (
        <button type="button" className={styles.compactRow} onClick={() => onEdit(rest.id)} data-rest-pending="1">
          <span>
            <strong>{rest.name}</strong>
            <small>¿Cuánto duermes habitualmente?</small>
          </span>
          <span className={styles.activityHours}>
            Configurar
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </span>
        </button>
      ) : null}
      {pending.filter((activity) => activity.role !== 'rest').length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Por configurar</h2>
          <div className={styles.panel}>
            {pending
              .filter((activity) => activity.role !== 'rest')
              .map((activity) => (
                <div key={activity.id} className={styles.pendingRow}>
                  <button type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
                    <span className={styles.activityName}>
                      <TypeMark type={activity.type} />
                      {activity.name}
                    </span>
                    <span className={styles.activityHours}>
                      Configurar
                      <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </button>
                  <div className={styles.rowActions}>
                    {onWish ? (
                      <Button variant="ghost" onClick={() => onWish(activity.id)}>
                        Dejar como deseo
                      </Button>
                    ) : null}
                    {onRemove ? (
                      <Button variant="ghost" onClick={() => onRemove(activity.id)}>
                        Retirar
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : null}
      {configured.length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Configuradas</h2>
          <div className={styles.panel}>
            {configured.map((activity) => (
              <button key={activity.id} type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
                <span className={styles.activityName}>
                  <TypeMark type={activity.type} />
                  {activity.name}
                </span>
                <span className={styles.activityMeta}>{activityLineSummary(activity)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {metrics.length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Datos que también quiero registrar</h2>
          <p className={styles.hint}>Estos indicadores no ocupan tiempo en el calendario. Puedes continuar sin fijar un objetivo.</p>
          <div className={styles.panel}>
            {metrics.map((activity) => (
              <button key={activity.id} type="button" className={styles.compactRow} onClick={() => onEdit(activity.id)}>
                <span className={styles.activityName}>
                  <TypeMark type={activity.type} />
                  {activity.name}
                </span>
                <span className={styles.activityMeta}>{activityLineSummary(activity)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {wishes.length > 0 ? (
        <div>
          <h2 className={styles.sectionTitle}>Deseos</h2>
          <div className={styles.panel}>
            {wishes.map((activity) => (
              <div key={activity.id} className={styles.wishRow}>
                <div className={styles.wishHead}>
                  <span className={styles.activityName}>
                    <TypeMark type={activity.type} />
                    {activity.name}
                  </span>
                  <Button variant="ghost" onClick={() => onIncorporate(activity.id)}>
                    Incorporar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
