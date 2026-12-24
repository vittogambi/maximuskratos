'use client';

import { useEffect, useState, type RefObject } from 'react';
import { AlertTriangle, Clock, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ClockField } from '@/components/time/ClockField';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { clockAfter, type WeekSession } from '@/lib/life/life-overlay';
import { isoFromWeekday, longCivilDay } from '@/lib/life/life-week';
import { CollapseMotion } from '@/components/motion/MkMotion';
import styles from '@/features/week/calendar/WeekLive.module.css';

export type DayPreview = { clocked: number; open: number; undescribed: number };

export type OverlapNotice = {
  kind: 'allowed' | 'conflict';
  names: string[];
  rangeLabel: string;
};

export type DayContextBlock = {
  id: string;
  name: string;
  startMin: number;
  endMin: number;
  color: string;
};

const QUICK_STARTS = ['07:00', '18:00', '19:00', '20:00'];

function computeOpenStarts(blocks: DayContextBlock[], durationMinutes: number): string[] {
  const dur = Math.max(15, Math.round(durationMinutes || 30));
  const slots: string[] = [];
  for (let cursor = 7 * 60; cursor + dur <= 21 * 60 + 30; cursor += 30) {
    const end = cursor + dur;
    const overlaps = blocks.some((b) => cursor < b.endMin && end > b.startMin);
    if (!overlaps) {
      slots.push(`${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`);
    }
  }
  return slots;
}

export function SessionEditor({
  session,
  weekStart,
  pending,
  error,
  conflict,
  before,
  previewFor,
  overlapFor,
  dayBlocksFor,
  previewTitle,
  figureLabels,
  previewNote,
  initialDay,
  initialStart,
  finalFocus,
  onDismiss,
  onSave,
  onClearHour,
  onClearDay,
  onOmit,
  onLoadAccepted,
  onReplace,
  onEditRoutine,
}: {
  session: WeekSession | null;
  weekStart: string;
  pending: string | null;
  error: string | null;
  conflict: boolean;
  before: DayPreview | null;
  previewFor: (day: number, start: string | null) => DayPreview | null;
  overlapFor?: (day: number, start: string | null) => OverlapNotice | null;
  dayBlocksFor?: (day: number) => DayContextBlock[];
  previewTitle?: string;
  figureLabels?: [string, string, string];
  previewNote?: string | null;
  initialDay?: number;
  initialStart?: string | null;
  finalFocus?: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  onSave: (draft: { day: number; start: string | null }) => void;
  onClearHour: (day: number) => void;
  onClearDay: () => void;
  onOmit: () => void;
  onLoadAccepted: () => void;
  onReplace: (draft: { day: number; start: string | null }) => void;
  onEditRoutine?: () => void;
}) {
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('19:00');
  const [withHour, setWithHour] = useState(false);
  const [hourPickerOpen, setHourPickerOpen] = useState(false);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmOmit, setConfirmOmit] = useState(false);
  const [acceptConflict, setAcceptConflict] = useState(false);

  useEffect(() => {
    if (!session) return;
    setDay(initialDay ?? session.day ?? 1);
    setStart(initialStart ?? session.start ?? '19:00');
    setWithHour(initialStart ? true : Boolean(session.start));
    setHourPickerOpen(false);
    setDayPickerOpen(false);
    setMoreActionsOpen(false);
    setConfirmReplace(false);
    setConfirmOmit(false);
    setAcceptConflict(false);
  }, [session?.id, session?.revision, session?.day, session?.start, session?.iso, initialDay, initialStart]);

  useEffect(() => {
    setAcceptConflict(false);
  }, [start, day]);

  const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
  const end = withHour ? clockAfter(start, session?.minutes ?? 0) : null;
  const after = previewFor(day, withHour ? start : null);
  const overlapInfo = withHour && overlapFor ? overlapFor(day, start) : null;
  const busy = pending !== null;
  const label = (value: number | undefined) => (value == null ? '—' : formatMinutes(value));

  const clockedDelta = before && after ? after.clocked - before.clocked : 0;
  const openDelta = before && after ? after.open - before.open : 0;
  const undescribedDelta = before && after ? after.undescribed - before.undescribed : 0;
  const fallbackOverlap =
    !overlapInfo &&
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
      finalFocus={finalFocus}
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
      title={titleNode}
      description={
        session ? `${longCivilDay(iso)}. Solo cambia esta fecha. La rutina habitual sigue igual.` : undefined
      }
      actions={
        session ? (
          <>
            <Button
              variant="primary"
              block
              loading={pending === 'save'}
              disabled={Boolean(session.shield) || (busy && pending !== 'save')}
              onClick={() => {
                if (session.shield) return;
                if (overlapInfo?.kind === 'conflict' && !acceptConflict) {
                  setAcceptConflict(true);
                  return;
                }
                onSave({ day, start: withHour ? start : null });
              }}
            >
              {overlapInfo?.kind === 'conflict' && !acceptConflict
                ? 'Aceptar esta coincidencia'
                : overlapInfo?.kind === 'conflict'
                  ? 'Guardar de todas formas'
                  : 'Guardar horario'}
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={onDismiss}>
              Cancelar
            </Button>
          </>
        ) : null
      }
    >
      {session ? (
        <div className={styles.editor}>
          {/* 1. Time Range Display + Real 24h Contextual Day Timeline */}
          <div className={styles.editorRangeCard}>
            <div className={styles.editorRangeTop}>
              <div>
                <div className={styles.clockLine}>
                  <span>{withHour ? start : 'Sin hora fija'}</span>
                  {end ? <span className={styles.clockArrow}>→</span> : null}
                  {end ? <span>{end.end}</span> : null}
                </div>
                {end?.spansNextDay ? (
                  <p className={styles.sub}>{`Termina el ${DAY_LABEL[day === 7 ? 1 : day + 1].toLowerCase()} a las ${end.end}.`}</p>
                ) : null}
              </div>
              <span className={styles.durationBadge}>{formatMinutes(session.minutes)}</span>
            </div>

            {dayBlocksFor ? (() => {
              const blocks = dayBlocksFor(day);
              const [sh, sm] = start.split(':').map(Number);
              const proposedStart = withHour && Number.isFinite(sh) && Number.isFinite(sm) ? sh * 60 + sm : null;
              const proposedWidth = proposedStart !== null ? Math.min(1440 - proposedStart, Math.max(24, session.minutes)) : 0;
              return (
                <div className={styles.dayFitWrap} aria-label="Contexto horario del día">
                  <div className={styles.dayFitTrack}>
                    {blocks.map((b) => {
                      const left = Math.max(0, Math.min(100, (b.startMin / 1440) * 100));
                      const width = Math.max(1.5, Math.min(100 - left, ((b.endMin - b.startMin) / 1440) * 100));
                      return (
                        <span
                          key={b.id}
                          className={styles.dayFitBlock}
                          style={{ left: `${left}%`, width: `${width}%`, background: b.color }}
                          title={b.name}
                        >
                          {width >= 15 ? b.name : ''}
                        </span>
                      );
                    })}
                  </div>
                  {proposedStart !== null ? (
                    <div className={styles.dayFitProposedRow}>
                      <span
                        className={styles.dayFitProposedPill}
                        style={{
                          left: `${(proposedStart / 1440) * 100}%`,
                          width: `${Math.max(2.6, (proposedWidth / 1440) * 100)}%`,
                          background: overlapInfo || fallbackOverlap ? 'var(--mk-gold)' : 'var(--color-success)',
                        }}
                      />
                    </div>
                  ) : null}
                  <div className={styles.dayFitAxis} aria-hidden="true">
                    <span>00:00</span>
                    <span>06:00</span>
                    <span>12:00</span>
                    <span>18:00</span>
                    <span>24:00</span>
                  </div>
                  {withHour ? (
                    <label className={styles.scrubberWrap}>
                      <span className={styles.scrubberLabel}>Elige la hora de inicio</span>
                      <input
                        type="range"
                        min={0}
                        max={23 * 60 + 45}
                        step={15}
                        value={proposedStart ?? 19 * 60}
                        disabled={busy}
                        aria-label="Elige la hora de inicio"
                        className={styles.scrubberInput}
                        onChange={(e) => {
                          const totalMin = Number(e.target.value);
                          const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
                          const mm = String(totalMin % 60).padStart(2, '0');
                          setStart(`${hh}:${mm}`);
                        }}
                      />
                    </label>
                  ) : null}
                </div>
              );
            })() : null}
          </div>

          {/* 2. Prominent Overlap / Conflict Warning — Always ABOVE impact table and CTA, never clipped */}
          {overlapInfo ? (
            <div
              className={`${styles.overlapCard} ${overlapInfo.kind === 'allowed' ? styles.overlapCardAllowed : ''}`}
              role="alert"
            >
              <div className={styles.overlapHead}>
                {overlapInfo.kind === 'conflict' ? (
                  <AlertTriangle size={16} aria-hidden="true" />
                ) : (
                  <Info size={16} aria-hidden="true" />
                )}
                <span>
                  {overlapInfo.kind === 'conflict' ? 'Coincide con otra actividad' : 'Actividad simultánea permitida'}
                </span>
              </div>
              <p className={styles.overlapBody}>
                {overlapInfo.kind === 'conflict'
                  ? `Coincide con ${overlapInfo.names.join(' y ')} de ${overlapInfo.rangeLabel}. Esa coincidencia no está autorizada en tu rutina.`
                  : `Coincide con ${overlapInfo.names.join(' y ')} de ${overlapInfo.rangeLabel}. El horario ocupado cuenta esos minutos una sola vez.`}
              </p>
              {!hourPickerOpen ? (
                <button
                  type="button"
                  className={styles.editorLinkBtn}
                  style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  onClick={() => setHourPickerOpen(true)}
                >
                  <Clock size={14} aria-hidden="true" />
                  Cambiar horario
                </button>
              ) : null}
            </div>
          ) : fallbackOverlap ? (
            <div className={styles.overlapCard} role="alert">
              <div className={styles.overlapHead}>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>Coincide con otra actividad</span>
              </div>
              <p className={styles.overlapBody}>
                Ya tienes un bloque en este intervalo. Al coincidir ambas actividades, la ocupación horaria no se duplica.
              </p>
            </div>
          ) : withHour ? (
            <div
              className={`${styles.overlapCard} ${styles.overlapCardAllowed}`}
              style={{ borderColor: 'rgba(122, 201, 156, 0.28)', background: 'rgba(122, 201, 156, 0.08)' }}
              role="status"
            >
              <div className={styles.overlapHead} style={{ color: '#8fd4ab' }}>
                <span>Sin coincidencias registradas</span>
              </div>
              <p className={styles.overlapBody}>No garantiza que tengas tiempo disponible.</p>
            </div>
          ) : null}

          {/* 3. Open-slot suggestions (SimpleHora pattern) + On-demand Exact Hour */}
          {!withHour ? (
            <Button
              variant="secondary"
              block
              disabled={busy}
              onClick={() => {
                setWithHour(true);
              }}
            >
              Elegir hora
            </Button>
          ) : (() => {
            const blocks = dayBlocksFor ? dayBlocksFor(day) : [];
            const openStarts = computeOpenStarts(blocks, session?.minutes ?? 30);
            const shownStarts = openStarts.length > 0 ? openStarts.slice(0, 8) : QUICK_STARTS;
            return (
              <div style={{ display: 'grid', gap: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                  {openStarts.length > 0 ? 'Horarios sugeridos sin bloques conocidos' : 'Horas habituales'}
                </span>
                <div className={styles.quickHours} style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} role="group" aria-label="Horarios sugeridos">
                  {shownStarts.map((preset) => (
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
                <div className={styles.editorDayRow}>
                  <div>
                    <strong style={{ display: 'block', fontSize: '13.5px' }}>Hora exacta</strong>
                    <span style={{ fontSize: '12.5px', color: 'var(--color-text-secondary)' }}>{start}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.editorLinkBtn}
                    aria-expanded={hourPickerOpen}
                    onClick={() => setHourPickerOpen((open) => !open)}
                  >
                    {hourPickerOpen ? 'Ocultar' : 'Otra hora'}
                  </button>
                </div>
                <CollapseMotion open={hourPickerOpen}>
                  <div style={{ paddingTop: '4px' }}>
                    <ClockField label="Hora de inicio" value={start} onChange={setStart} />
                  </div>
                </CollapseMotion>
              </div>
            );
          })()}

          {/* 4. Contextual Day Selector (on-demand disclosure) */}
          <div style={{ display: 'grid', gap: '8px' }}>
            <div className={styles.editorDayRow}>
              <div>
                <strong style={{ display: 'block', fontSize: '13.5px' }}>Día de la sesión</strong>
                <span style={{ fontSize: '12.5px', color: 'var(--color-text-secondary)' }}>{longCivilDay(iso)}</span>
              </div>
              <button
                type="button"
                className={styles.editorLinkBtn}
                aria-expanded={dayPickerOpen}
                onClick={() => setDayPickerOpen((open) => !open)}
              >
                {dayPickerOpen ? 'Ocultar' : 'Cambiar'}
              </button>
            </div>
            <CollapseMotion open={dayPickerOpen}>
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
            </CollapseMotion>
          </div>

          {/* 5. Compact Impact Preview (fits cleanly with zero clipping) */}
          {before && after ? (
            <div className={styles.preview} aria-label="Impacto sobre la semana">
              <p className={styles.previewTitle}>{previewTitle ?? `Cómo cambia tu ${DAY_LABEL[day].toLowerCase()}`}</p>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[0] ?? 'Con horario'}</span>
                <span className={styles.previewPair}>
                  <span>{label(before.clocked)}</span>
                  <span aria-hidden="true">→</span>
                  <b className={clockedDelta > 0 ? styles.previewChanged : undefined}>{label(after.clocked)}</b>
                </span>
              </div>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[1] ?? 'Sin hora fija'}</span>
                <span className={styles.previewPair}>
                  <span>{label(before.open)}</span>
                  <span aria-hidden="true">→</span>
                  <b className={openDelta < 0 ? styles.previewReduced : undefined}>{label(after.open)}</b>
                </span>
              </div>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[2] ?? 'Sin describir'}</span>
                <span className={styles.previewPair}>
                  <span>{label(before.undescribed)}</span>
                  <span aria-hidden="true">→</span>
                  <b className={undescribedDelta !== 0 ? styles.previewReduced : undefined}>{label(after.undescribed)}</b>
                </span>
              </div>
            </div>
          ) : null}

          {previewNote ? (
            <p className={styles.sub} style={{ margin: 0 }}>
              {overlapInfo || fallbackOverlap
                ? 'Al coincidir ambas actividades, la ocupación horaria no aumenta. Tu rutina habitual no cambia.'
                : previewNote}
            </p>
          ) : null}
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

          {/* 6. Grouped Secondary Operations */}
          {session.start || session.iso || session.shield || onEditRoutine ? (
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
              <CollapseMotion open={moreActionsOpen}>
                <div className={styles.choice}>
                  {session.shield ? (
                    <p className={styles.sub}>Esta sesión está protegida.</p>
                  ) : (
                    <>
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
                      {confirmOmit ? (
                        <div>
                          <p className={styles.sub}>¿Omitir esta sesión?</p>
                          <p className={styles.sub}>
                            La sesión del {longCivilDay(iso)} dejará de aparecer esta semana. Tu rutina habitual no cambia. No se registra como no realizada y no podrás recuperarla desde aquí.
                          </p>
                          <button type="button" disabled={busy} onClick={() => setConfirmOmit(false)}>Cancelar</button>
                          <button type="button" disabled={busy} onClick={onOmit}>Omitir sesión</button>
                        </div>
                      ) : (
                        <button type="button" disabled={busy} onClick={() => setConfirmOmit(true)}>
                          Omitir sesión
                        </button>
                      )}
                    </>
                  )}
                  {onEditRoutine && !busy && day === (session.day ?? 1) && (withHour ? start : null) === session.start ? (
                    <button type="button" onClick={onEditRoutine}>
                      Editar rutina habitual
                    </button>
                  ) : null}
                </div>
              </CollapseMotion>
            </div>
          ) : (
            <p className={styles.sub}>Esta sesión está protegida.</p>
          )}
        </div>
      ) : null}
    </BottomSheet>
  );
}
