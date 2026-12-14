'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ClockField } from '@/app/prototipos/vida/v4/ClockField';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/app/prototipos/vida/v4/model';
import { formatMinutes } from '@/app/prototipos/vida/v4/time';
import { TypeMark, typeColor } from '@/app/prototipos/vida/v4/TypeMark';
import { clockAfter, type WeekSession } from '@/lib/life-overlay';
import { isoFromWeekday, longCivilDay } from '@/lib/life-week';
import styles from './WeekLive.module.css';

export type DayPreview = { clocked: number; open: number; undescribed: number };

const QUICK_STARTS = ['07:00', '09:00', '12:00', '18:00', '19:00', '20:00'];

export function SessionEditor({
  session,
  weekStart,
  pending,
  error,
  conflict,
  before,
  previewFor,
  previewTitle,
  figureLabels,
  previewNote,
  onDismiss,
  onSave,
  onClearHour,
  onClearDay,
  onOmit,
  onLoadAccepted,
  onReplace,
}: {
  session: WeekSession | null;
  weekStart: string;
  pending: string | null;
  error: string | null;
  conflict: boolean;
  before: DayPreview | null;
  previewFor: (day: number, start: string | null) => DayPreview | null;
  previewTitle?: string;
  figureLabels?: [string, string, string];
  previewNote?: string | null;
  onDismiss: () => void;
  onSave: (draft: { day: number; start: string | null }) => void;
  onClearHour: (day: number) => void;
  onClearDay: () => void;
  onOmit: () => void;
  onLoadAccepted: () => void;
  onReplace: (draft: { day: number; start: string | null }) => void;
}) {
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('19:00');
  const [withHour, setWithHour] = useState(false);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  useEffect(() => {
    if (!session) return;
    setDay(session.day ?? 1);
    setStart(session.start ?? '19:00');
    setWithHour(Boolean(session.start));
    setDayPickerOpen(!session.iso);
    setMoreActionsOpen(false);
    setConfirmReplace(false);
  }, [session?.id, session?.revision, session?.day, session?.start, session?.iso]);

  const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
  const end = withHour ? clockAfter(start, session?.minutes ?? 0) : null;
  const after = previewFor(day, withHour ? start : null);
  const busy = pending !== null;
  const label = (value: number | undefined) => (value == null ? '—' : formatMinutes(value));

  const clockedDelta = before && after ? after.clocked - before.clocked : 0;
  const openDelta = before && after ? after.open - before.open : 0;
  const overlapsOther =
    Boolean(session && withHour && before && after && !session.start && clockedDelta < (session.minutes ?? 0));

  const titleNode = session ? (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
      <span
        className={styles.iconBadge}
        style={{
          background: `color-mix(in srgb, ${typeColor(session.type)} 18%, transparent)`,
          color: typeColor(session.type),
        }}
      >
        <TypeMark type={session.type} size={16} />
      </span>
      <span>{session.name}</span>
    </span>
  ) : (
    'Sesión'
  );

  return (
    <BottomSheet
      open={session !== null}
      size="default"
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
      title={titleNode}
      description={
        session ? `Solo el ${longCivilDay(iso).toLowerCase()}. Tu rutina habitual se mantiene.` : undefined
      }
      actions={
        session ? (
          <>
            <Button
              variant="primary"
              block
              loading={pending === 'save'}
              disabled={busy && pending !== 'save'}
              onClick={() => onSave({ day, start: withHour ? start : null })}
            >
              Guardar horario
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={onDismiss}>
              Cerrar sin guardar
            </Button>
          </>
        ) : null
      }
    >
      {session ? (
        <div className={styles.editor}>
          <div className={styles.editorRangeCard}>
            <div>
              <div className={styles.clockLine}>
                <span>{withHour ? start : 'Sin hora fija'}</span>
                {end ? <span className={styles.clockArrow}>→</span> : null}
                {end ? <span>{end.end}</span> : null}
              </div>
              {end?.spansNextDay ? (
                <p className={styles.sub}>Continúa al día siguiente.</p>
              ) : null}
            </div>
            <span className={styles.durationBadge}>{formatMinutes(session.minutes)}</span>
          </div>

          {!withHour ? (
            <Button variant="secondary" block disabled={busy} onClick={() => setWithHour(true)}>
              Elegir hora
            </Button>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              <div className={styles.quickHours} role="group" aria-label="Horas habituales">
                {QUICK_STARTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={start === preset ? styles.quickHourBtnOn : styles.quickHourBtn}
                    aria-pressed={start === preset}
                    onClick={() => setStart(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <ClockField label="Hora de inicio" value={start} onChange={setStart} />
            </div>
          )}

          {dayPickerOpen ? (
            <div className={styles.days} role="group" aria-label="Día de esta semana">
              {WEEKDAYS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={styles.day}
                  aria-pressed={item === day}
                  aria-label={DAY_LABEL[item]}
                  onClick={() => setDay(item)}
                >
                  <small>{DAY_SHORT[item]}</small>
                  <span>{weekStart ? isoFromWeekday(weekStart, item).slice(8) : item}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.editorDayRow}>
              <span>{longCivilDay(iso)}</span>
              <button
                type="button"
                className={styles.editorLinkBtn}
                onClick={() => setDayPickerOpen(true)}
              >
                Cambiar día
              </button>
            </div>
          )}

          {before && after ? (
            <div className={styles.preview} aria-label="Impacto sobre la semana">
              <div className={styles.previewHead}>
                <span>{previewTitle ?? `Tu ${DAY_LABEL[day].toLowerCase()}`}</span>
                <span>Antes</span>
                <span>Después</span>
              </div>
              <div className={styles.previewRow}>
                <span>{figureLabels?.[0] ?? 'Con horario'}</span>
                <b>{label(before.clocked)}</b>
                <b className={clockedDelta > 0 ? styles.previewChanged : undefined}>{label(after.clocked)}</b>
              </div>
              <div className={styles.previewRow}>
                <span>{figureLabels?.[1] ?? 'Sin hora fija'}</span>
                <b>{label(before.open)}</b>
                <b className={openDelta < 0 ? styles.previewReduced : undefined}>{label(after.open)}</b>
              </div>
              <div className={styles.previewRow}>
                <span>{figureLabels?.[2] ?? 'Sin describir'}</span>
                <b>{label(before.undescribed)}</b>
                <b>{label(after.undescribed)}</b>
              </div>
            </div>
          ) : null}

          {overlapsOther ? (
            <p className={styles.alert} role="status">
              Esta hora coincide con otro bloque ya programado. El tiempo ocupado no se duplica.
            </p>
          ) : null}

          {previewNote ? <p className={styles.sub}>{previewNote}</p> : null}
          {error ? <p className={styles.alert} role="alert">{error}</p> : null}

          {conflict ? (
            <div className={styles.banner}>
              <p>Esta sesión cambió en otro lugar. Tu borrador sigue aquí.</p>
              <Button variant="secondary" disabled={busy} onClick={onLoadAccepted}>
                Cargar la versión aceptada
              </Button>
              {confirmReplace ? (
                <Button
                  variant="danger"
                  loading={pending === 'replace'}
                  disabled={busy && pending !== 'replace'}
                  onClick={() => onReplace({ day, start: withHour ? start : null })}
                >
                  Reemplazar ahora
                </Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmReplace(true)}>
                  Quiero reemplazarla
                </Button>
              )}
            </div>
          ) : null}

          {session.start || session.iso || !session.shield ? (
            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                className={styles.editorLinkBtn}
                style={{ justifySelf: 'start' }}
                aria-expanded={moreActionsOpen}
                onClick={() => setMoreActionsOpen((v) => !v)}
              >
                {moreActionsOpen ? 'Ocultar otras acciones' : 'Más opciones de esta sesión'}
              </button>
              {moreActionsOpen ? (
                <div className={styles.choice}>
                  {session.start ? (
                    <button type="button" disabled={busy} onClick={() => onClearHour(day)}>
                      Quitar hora
                    </button>
                  ) : null}
                  {session.iso ? (
                    <button type="button" disabled={busy} onClick={onClearDay}>
                      Quitar día
                    </button>
                  ) : null}
                  {session.shield ? (
                    <p className={styles.sub}>Esta sesión está protegida.</p>
                  ) : (
                    <button type="button" disabled={busy} onClick={onOmit}>
                      Omitir esta sesión
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <p className={styles.sub}>Esta sesión está protegida.</p>
          )}
        </div>
      ) : null}
    </BottomSheet>
  );
}
