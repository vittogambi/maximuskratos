'use client';

import { useEffect, useMemo, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ChoiceToggle } from '@/components/ui/ChoiceControl';
import {
  downloadCalendarExport,
  fetchCalendarExportPreview,
  type CalendarExportPreview,
} from '@/lib/life/calendar-export-api';
import { addIsoDays, civilRangeLabel } from '@/lib/life/life-week';
import styles from './CalendarExportSheet.module.css';

type Status = 'loading' | 'ready' | 'empty' | 'generating' | 'started' | 'error';

function countLabel(life: boolean, plans: boolean, preview: CalendarExportPreview): string | null {
  const total = (life ? preview.lifeCount : 0) + (plans ? preview.planCount : 0);
  if (total === 1) return 'Se exportará 1 evento.';
  if (total > 1) return `Se exportarán ${total} eventos.`;
  return null;
}

export function CalendarExportSheet({
  open,
  token,
  weekStart,
  today,
  onClose,
}: {
  open: boolean;
  token: string;
  weekStart: string;
  today: string;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<Status>('loading');
  const [preview, setPreview] = useState<CalendarExportPreview | null>(null);
  const [life, setLife] = useState(true);
  const [plans, setPlans] = useState(true);
  const [generic, setGeneric] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setPreview(null);
    void fetchCalendarExportPreview(token, weekStart).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.message);
        setStatus('error');
        return;
      }
      setPreview(result.preview);
      setLife(result.preview.lifeCount > 0);
      setPlans(result.preview.planCount > 0);
      const empty = result.preview.lifeCount === 0 && result.preview.planCount === 0;
      setStatus(empty ? 'empty' : 'ready');
    });
    return () => {
      cancelled = true;
    };
  }, [open, token, weekStart]);

  const range = useMemo(
    () => civilRangeLabel(weekStart, addIsoDays(weekStart, 6), today || weekStart),
    [weekStart, today],
  );

  const selectedCount = preview ? (life ? preview.lifeCount : 0) + (plans ? preview.planCount : 0) : 0;
  const omittedCount = preview
    ? (life ? preview.omittedLifeClock ?? 0 : 0) + (plans ? preview.omittedPlanClock ?? 0 : 0)
    : 0;
  const canDownload = Boolean(preview) && selectedCount > 0 && (life || plans) && status !== 'generating';

  async function download() {
    if (!preview || !canDownload) return;
    setStatus('generating');
    setError(null);
    const result = await downloadCalendarExport(token, { weekStart, life, plans, generic });
    if (!result.ok) {
      setError(result.message);
      setStatus('error');
      return;
    }
    setStatus('started');
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Exportar calendario"
      description="El archivo no se sincroniza solo. Puedes abrirlo en otro calendario."
      actions={
        <>
          <Button variant="primary" size="lg" block loading={status === 'generating'} disabled={!canDownload} onClick={() => void download()}>
            Descargar calendario
          </Button>
          <Button variant="ghost" block onClick={onClose}>
            Cerrar
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        <p className={styles.period}>Semana del {range}</p>
        {status === 'loading' ? <p className={styles.status}>Leyendo las sesiones de esta semana…</p> : null}
        {preview?.previewOnly ? (
          <p className={styles.note}>
            Esta semana todavía muestra tu rutina habitual. Aún no hay actividades programadas para exportar.
          </p>
        ) : null}
        {status === 'empty' ? (
          <p className={styles.note}>
            {preview?.emptyReason === 'preview'
              ? 'Cuando apliques la rutina, o si hay sesiones de planes con hora, podrás descargarlas aquí.'
              : 'No hay sesiones con fecha y hora para exportar en esta semana.'}
          </p>
        ) : null}
        {preview && status !== 'loading' ? (
          <div className={styles.choices}>
            <ChoiceToggle
              selected={life}
              disabled={preview.lifeCount === 0}
              onSelect={() => setLife((value) => !value)}
              title="Actividades de la vida habitual"
              description={
                preview.lifeCount === 1
                  ? '1 actividad programada'
                  : `${preview.lifeCount} actividades programadas`
              }
            />
            <ChoiceToggle
              selected={plans}
              disabled={preview.planCount === 0}
              onSelect={() => setPlans((value) => !value)}
              title="Sesiones de planes"
              description={
                preview.planCount === 1 ? '1 sesión con fecha y hora' : `${preview.planCount} sesiones con fecha y hora`
              }
            />
            <ChoiceToggle
              selected={generic}
              onSelect={() => setGeneric((value) => !value)}
              title="Usar nombres genéricos"
              description="Oculta los nombres de actividades y sesiones en el archivo."
            />
          </div>
        ) : null}
        {preview && status !== 'empty' && status !== 'loading' ? (
          <p className={styles.count}>{countLabel(life, plans, preview) ?? 'Elige al menos una categoría con sesiones.'}</p>
        ) : null}
        {omittedCount > 0 && status !== 'loading' ? (
          <p className={styles.note}>
            {omittedCount === 1
              ? 'Hay 1 sesión que no se exporta porque su hora no existe o se repite por el cambio de horario.'
              : `Hay ${omittedCount} sesiones que no se exportan porque su hora no existe o se repite por el cambio de horario.`}
          </p>
        ) : null}
        {status === 'started' ? <p className={styles.status}>Descarga iniciada.</p> : null}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {status === 'error' ? (
          <Button
            variant="secondary"
            onClick={() => {
              setStatus('loading');
              setError(null);
              void fetchCalendarExportPreview(token, weekStart).then((result) => {
                if (!result.ok) {
                  setError(result.message);
                  setStatus('error');
                  return;
                }
                setPreview(result.preview);
                const empty = result.preview.lifeCount === 0 && result.preview.planCount === 0;
                setStatus(empty ? 'empty' : 'ready');
              });
            }}
          >
            Reintentar
          </Button>
        ) : null}
      </div>
    </BottomSheet>
  );
}
