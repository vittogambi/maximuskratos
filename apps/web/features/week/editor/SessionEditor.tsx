'use client';

import { useEffect, useState, type RefObject } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ClockField } from '@/components/time/ClockField';
import { DAY_LABEL, DAY_SHORT, WEEKDAYS } from '@/lib/life/model';
import { formatMinutes } from '@/lib/life/time';
import { TypeMark, typeColor } from '@/components/time/TypeMark';
import { clockAfter, type WeekSession } from '@/lib/life/life-overlay';
import { isoFromWeekday, longCivilDay } from '@/lib/life/life-week';
import styles from './SessionEditor.module.css';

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

function hourChips(openStarts: string[], current: string): string[] {
  const base = openStarts.length > 0 ? openStarts.slice(0, 8) : QUICK_STARTS;
  const chips = !current || base.includes(current) ? base : [current, ...base.filter((item) => item !== current)].slice(0, 8);
  return [...chips].sort();
}

function dayBlockReason(dayIso: string, todayIso: string, effectiveFrom: string | null): string | null {
  if (todayIso && dayIso < todayIso) return 'Ese día ya pasó.';
  if (effectiveFrom && dayIso < effectiveFrom) return 'La actividad todavía no existía ese día.';
  return null;
}

function firstPlaceableDay(
  weekStart: string,
  todayIso: string,
  preferred: number,
  effectiveFrom: string | null,
): number {
  if (!weekStart) return preferred;
  const preferredIso = isoFromWeekday(weekStart, preferred);
  if (!dayBlockReason(preferredIso, todayIso, effectiveFrom)) return preferred;
  for (const day of WEEKDAYS) {
    const iso = isoFromWeekday(weekStart, day);
    if (!dayBlockReason(iso, todayIso, effectiveFrom)) return day;
  }
  return preferred;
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
  todayIso = '',
  effectiveFrom = null,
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
  todayIso?: string;
  effectiveFrom?: string | null;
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
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmOmit, setConfirmOmit] = useState(false);
  const [acceptConflict, setAcceptConflict] = useState(false);

  useEffect(() => {
    if (!session) return;
    setDay(firstPlaceableDay(weekStart, todayIso, initialDay ?? session.day ?? 1, effectiveFrom));
    setStart(initialStart ?? session.start ?? '19:00');
    setWithHour(initialStart ? true : Boolean(session.start));
    setConfirmReplace(false);
    setConfirmOmit(false);
    setAcceptConflict(false);
  }, [session?.id, session?.revision, session?.day, session?.start, session?.iso, initialDay, initialStart, weekStart, todayIso, effectiveFrom]);

  useEffect(() => {
    setAcceptConflict(false);
  }, [start, day]);

  const iso = weekStart ? isoFromWeekday(weekStart, day) : '';
  const blockedReason = iso ? dayBlockReason(iso, todayIso, effectiveFrom) : null;
  const end = withHour ? clockAfter(start, session?.minutes ?? 0) : null;
  const after = previewFor(day, withHour ? start : null);
  const overlapInfo = withHour && overlapFor ? overlapFor(day, start) : null;
  const busy = pending !== null;
  const blocks = dayBlocksFor ? dayBlocksFor(day) : [];
  const openStarts = computeOpenStarts(blocks, session?.minutes ?? 30);
  const chips = hourChips(openStarts, start);
  const showPreview = Boolean(previewTitle && before && after);
  const draftUnchanged = Boolean(
    session && day === (session.day ?? 1) && (withHour ? start : null) === session.start,
  );

  const titleNode = session ? (
    <span className={styles.title}>
      <span
        className={styles.icon}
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
      size="full"
      finalFocus={finalFocus}
      onOpenChange={(open) => {
        if (!open && !busy) onDismiss();
      }}
      title={titleNode}
      description={session ? `${longCivilDay(iso)}, ${formatMinutes(session.minutes)}` : undefined}
      actions={
        session ? (
          <>
            <Button
              variant="primary"
              block
              loading={pending === 'save'}
              disabled={Boolean(session.shield) || Boolean(blockedReason) || (busy && pending !== 'save')}
              onClick={() => {
                if (session.shield || blockedReason) return;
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
        <div className={styles.wrap}>
          <div className={styles.section}>
            <p className={styles.label}>Día</p>
            <div className={styles.days} role="group" aria-label="Día de esta semana">
              {WEEKDAYS.map((item) => {
                const itemIso = weekStart ? isoFromWeekday(weekStart, item) : '';
                const reason = itemIso ? dayBlockReason(itemIso, todayIso, effectiveFrom) : null;
                return (
                  <button
                    key={item}
                    type="button"
                    className={item === day ? styles.dayOn : styles.day}
                    aria-pressed={item === day}
                    aria-label={reason ? `${DAY_LABEL[item]}, ${reason}` : DAY_LABEL[item]}
                    disabled={busy || Boolean(reason)}
                    onClick={() => setDay(item)}
                  >
                    <small>{DAY_SHORT[item]}</small>
                    <span>{itemIso ? itemIso.slice(8) : item}</span>
                  </button>
                );
              })}
            </div>
            {blockedReason ? (
              <p className={styles.error} role="alert">
                {`${blockedReason} Elige hoy o un día posterior.`}
              </p>
            ) : todayIso && weekStart && isoFromWeekday(weekStart, 1) < todayIso ? (
              <p className={styles.note}>Los días que ya pasaron no se agendan. Sí puedes registrar lo que hiciste.</p>
            ) : null}
          </div>

          {!withHour ? (
            <Button variant="secondary" block disabled={busy} onClick={() => setWithHour(true)}>
              Elegir hora
            </Button>
          ) : (
            <>
              <div className={styles.timeRow}>
                <ClockField
                  label="Inicio"
                  value={start}
                  onChange={(value) => {
                    if (value) setStart(value);
                  }}
                />
                <div className={styles.endCard}>
                  <span className={styles.endLabel}>Término</span>
                  <span className={styles.endValue}>{end?.end ?? start}</span>
                </div>
              </div>
              {end?.spansNextDay ? (
                <p className={styles.note}>{`Termina el ${DAY_LABEL[day === 7 ? 1 : day + 1].toLowerCase()} a las ${end.end}.`}</p>
              ) : null}

              {dayBlocksFor ? (
                <div className={styles.trackWrap} aria-label="Ocupación del día">
                  <div className={styles.track}>
                    {blocks.map((block) => {
                      const left = Math.max(0, Math.min(100, (block.startMin / 1440) * 100));
                      const width = Math.max(1.2, Math.min(100 - left, ((block.endMin - block.startMin) / 1440) * 100));
                      return (
                        <span
                          key={block.id}
                          className={styles.block}
                          title={block.name}
                          style={{ left: `${left}%`, width: `${width}%`, background: block.color }}
                        />
                      );
                    })}
                    {(() => {
                      const [sh, sm] = start.split(':').map(Number);
                      if (!Number.isFinite(sh) || !Number.isFinite(sm)) return null;
                      const proposedStart = sh * 60 + sm;
                      const proposedWidth = Math.min(1440 - proposedStart, Math.max(24, session.minutes));
                      return (
                        <span
                          className={styles.proposed}
                          style={{
                            left: `${(proposedStart / 1440) * 100}%`,
                            width: `${Math.max(2.4, (proposedWidth / 1440) * 100)}%`,
                          }}
                        />
                      );
                    })()}
                  </div>
                  <div className={styles.axis} aria-hidden="true">
                    <span>00</span>
                    <span>06</span>
                    <span>12</span>
                    <span>18</span>
                    <span>24</span>
                  </div>
                </div>
              ) : null}

              <div className={styles.section}>
                <p className={styles.label}>{openStarts.length > 0 ? 'Horarios libres' : 'Horas habituales'}</p>
                <div className={styles.hours} role="group" aria-label="Horarios sugeridos">
                  {chips.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={start === preset ? styles.hourOn : styles.hour}
                      aria-pressed={start === preset}
                      disabled={busy}
                      onClick={() => setStart(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {overlapInfo ? (
            <div
              className={`${styles.alert} ${overlapInfo.kind === 'conflict' ? styles.alertConflict : ''}`}
              role="alert"
            >
              <div className={styles.alertHead}>
                {overlapInfo.kind === 'conflict' ? (
                  <AlertTriangle size={16} aria-hidden="true" />
                ) : (
                  <Info size={16} aria-hidden="true" />
                )}
                <span>
                  {overlapInfo.kind === 'conflict' ? 'Coincide con otra actividad' : 'Puede coincidir con otra actividad'}
                </span>
              </div>
              <p className={styles.alertBody}>
                {overlapInfo.kind === 'conflict'
                  ? `Coincide con ${overlapInfo.names.join(' y ')} de ${overlapInfo.rangeLabel}. Esa coincidencia no está autorizada en tu rutina.`
                  : `Coincide con ${overlapInfo.names.join(' y ')} de ${overlapInfo.rangeLabel}. El horario ocupado cuenta esos minutos una sola vez.`}
              </p>
            </div>
          ) : null}

          {showPreview && before && after ? (
            <div className={styles.preview} aria-label={previewTitle}>
              <p className={styles.label}>{previewTitle}</p>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[0] ?? 'Con horario'}</span>
                <b>{`${formatMinutes(before.clocked)} a ${formatMinutes(after.clocked)}`}</b>
              </div>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[1] ?? 'Sin hora fija'}</span>
                <b>{`${formatMinutes(before.open)} a ${formatMinutes(after.open)}`}</b>
              </div>
              <div className={styles.previewLine}>
                <span>{figureLabels?.[2] ?? 'Sin describir'}</span>
                <b>{`${formatMinutes(before.undescribed)} a ${formatMinutes(after.undescribed)}`}</b>
              </div>
            </div>
          ) : null}

          {previewNote && showPreview ? <p className={styles.note}>{previewNote}</p> : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}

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

          {session.shield ? <p className={styles.note}>Esta sesión está protegida.</p> : null}

          {confirmOmit ? (
            <div className={styles.confirm}>
              <p className={styles.note}>
                {`La sesión del ${longCivilDay(iso)} dejará de aparecer esta semana. No se registra como no realizada.`}
              </p>
              <div className={styles.confirmActions}>
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmOmit(false)}>
                  Cancelar
                </Button>
                <Button variant="danger" disabled={busy} onClick={onOmit}>
                  Omitir sesión
                </Button>
              </div>
            </div>
          ) : !session.shield ? (
            <div className={styles.more}>
              {session.start ? (
                <Button variant="ghost" block disabled={busy} onClick={() => onClearHour(day)}>
                  Quitar hora
                </Button>
              ) : null}
              {session.iso ? (
                <Button variant="ghost" block disabled={busy} onClick={onClearDay}>
                  Quitar día
                </Button>
              ) : null}
              {onEditRoutine && draftUnchanged ? (
                <Button variant="ghost" block disabled={busy} onClick={onEditRoutine}>
                  Editar rutina habitual
                </Button>
              ) : null}
              <Button variant="ghost" block disabled={busy} onClick={() => setConfirmOmit(true)}>
                Omitir sesión
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}
