'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ClockField } from '@/components/time/ClockField';
import { blocksOnDay, clockLabel, conflictRange } from '@/lib/life/blocks';
import styles from '@/components/time/Fundacion.module.css';
import { DAY_LABEL, type Activity, type Schedule } from '@/lib/life/model';
import { moveClockOnDay } from '@/lib/life/schedule-edit';
import { typeColor } from '@/components/time/TypeMark';
import { scheduleContribution, type ConflictPair } from '@/lib/life/time';

export function ConflictSheet({
  pair,
  activities,
  onClose,
  onMove,
  onEdit,
  onCompatible,
  elevation = 'default',
}: {
  pair: ConflictPair | null;
  activities: Activity[];
  onClose: () => void;
  onMove: (id: string, schedule: Schedule) => void;
  onEdit: (id: string) => void;
  onCompatible: (a: string, b: string) => void;
  elevation?: 'default' | 'raised';
}) {
  const left = pair ? activities.find((activity) => activity.id === pair.a) ?? null : null;
  const right = pair ? activities.find((activity) => activity.id === pair.b) ?? null : null;
  const mover = shorter(left, right);
  const base = left && right && mover ? (mover.id === left.id ? right : left) : null;
  const overlap = pair ? conflictRange(activities, pair) : null;
  const suggestion = pair && base && mover ? moveAfter(base, mover, pair.day) : { start: '18:00', end: '19:00' };
  const [start, setStart] = useState(suggestion.start);
  const [end, setEnd] = useState(suggestion.end);
  const [sure, setSure] = useState(false);

  useEffect(() => {
    setStart(suggestion.start);
    setEnd(suggestion.end);
    setSure(false);
  }, [pair?.a, pair?.b, pair?.day, suggestion.start, suggestion.end]);

  return (
    <BottomSheet
      open={pair !== null && left !== null && right !== null}
      elevation={elevation}
      layout="wide"
      onOpenChange={(open) => {
        if (!open) {
          setSure(false);
          onClose();
        }
      }}
      title="Dos actividades coinciden"
      description={
        pair && left && right
          ? `${left.name} y ${right.name}, ${DAY_LABEL[pair.day]}${overlap ? `, de ${clockLabel(overlap.start)} a ${clockLabel(overlap.end)}` : ''}.`
          : undefined
      }
      actions={
        mover && pair ? (
          <Button
            variant="secondary"
            className={styles.cta}
            onClick={() => {
              onMove(mover.id, moveClockOnDay(mover.schedule, pair.day, start, end));
              onClose();
            }}
          >
            Guardar nuevo horario
          </Button>
        ) : null
      }
    >
      {pair && left && right && mover && base ? (
        <div className={styles.sheetGrid}>
          <ParallelPreview base={base} mover={mover} overlap={overlap} />
          <h3 className={styles.sheetQuestion}>Mover {mover.name}</h3>
          <div className={styles.clockRow}>
            <ClockField label="Desde" value={start} onChange={setStart} />
            <ClockField label="Hasta" value={end} onChange={setEnd} />
          </div>
          <button type="button" className={styles.rename} onClick={() => onEdit(mover.id)}>
            Abrir la actividad
          </button>
          {sure ? (
            <div className={styles.warnCard}>
              <p>Confirma solo si en tu vida estas dos actividades ocurren realmente al mismo tiempo.</p>
              <Button
                variant="secondary"
                onClick={() => {
                  onCompatible(left.id, right.id);
                  setSure(false);
                  onClose();
                }}
              >
                Sí, pueden ocurrir juntas
              </Button>
            </div>
          ) : (
            <button type="button" className={styles.rename} onClick={() => setSure(true)}>
              Estas actividades realmente pueden ocurrir juntas
            </button>
          )}
        </div>
      ) : null}
    </BottomSheet>
  );
}

function ParallelPreview({
  base,
  mover,
  overlap,
}: {
  base: Activity;
  mover: Activity;
  overlap: { start: number; end: number } | null;
}) {
  return (
    <div className={styles.sharePreview}>
      <div className={styles.shareLane} style={{ background: typeColor(base.type) }}>
        {base.name}
      </div>
      <div className={styles.shareLane} style={{ background: typeColor(mover.type) }}>
        {mover.name}
      </div>
      {overlap ? (
        <p className={styles.muted}>
          Coinciden de {clockLabel(overlap.start)} a {clockLabel(overlap.end)}.
        </p>
      ) : null}
    </div>
  );
}

function shorter(a: Activity | null, b: Activity | null): Activity | null {
  if (!a) return b;
  if (!b) return a;
  return scheduleContribution(a).reserved <= scheduleContribution(b).reserved ? a : b;
}

function moveAfter(base: Activity, mover: Activity, day: number): { start: string; end: string } {
  const lastEnd = blocksOnDay([base], day).reduce((max, block) => Math.max(max, block.span.end), 18 * 60);
  const moverBlock = blocksOnDay([mover], day)[0];
  const duration = moverBlock ? Math.max(30, moverBlock.span.end - moverBlock.span.start) : 60;
  const start = Math.min(lastEnd, 23 * 60);
  const end = Math.min(start + duration, 23 * 60 + 55);
  return { start: clockLabel(start), end: clockLabel(end) };
}
