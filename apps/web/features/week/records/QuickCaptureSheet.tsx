'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Calendar, Check, ChevronRight, Compass } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { saveLifeActivityLog, type LifeActivityLogDto } from '@/lib/life/life-records-api';
import styles from './QuickCaptureSheet.module.css';

type ActivityOption = { id: string; name: string };
type PlanOption = { id: string; title: string };

type Props = {
  open: boolean;
  initialMode?: 'menu' | 'spontaneous';
  initialActivity?: ActivityOption | null;
  todayIso: string;
  selectedDate?: string;
  activities?: ActivityOption[];
  plans?: PlanOption[];
  onClose: () => void;
  onOpenReflection: () => void;
  onLogged: (log: LifeActivityLogDto) => void;
};

export function QuickCaptureSheet({
  open,
  initialMode = 'menu',
  initialActivity = null,
  todayIso,
  selectedDate,
  activities = [],
  plans = [],
  onClose,
  onOpenReflection,
  onLogged,
}: Props) {
  const effectiveDefaultDay = selectedDate && selectedDate <= todayIso ? selectedDate : todayIso;
  const router = useRouter();
  const [mode, setMode] = useState<'menu' | 'spontaneous'>(initialMode);
  const [title, setTitle] = useState('');
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [day, setDay] = useState(effectiveDefaultDay);
  const [status, setStatus] = useState<'DONE' | 'PARTIAL' | 'SKIPPED'>('DONE');
  const [minutesText, setMinutesText] = useState('');
  const [linkedPlanId, setLinkedPlanId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialActivity) {
      setMode('spontaneous');
      setSelectedActivityId(initialActivity.id);
      setTitle(initialActivity.name);
    } else {
      setMode(initialMode);
      setSelectedActivityId(null);
      setTitle('');
    }
    setDay(effectiveDefaultDay);
    setStatus('DONE');
    setMinutesText('');
    setLinkedPlanId('');
    setNote('');
    setError(null);
    setBusy(false);
  }, [open, initialMode, initialActivity, effectiveDefaultDay]);

  function pickHabitual(act: ActivityOption) {
    if (selectedActivityId === act.id) {
      setSelectedActivityId(null);
      setTitle('');
      return;
    }
    setSelectedActivityId(act.id);
    setTitle(act.name);
  }

  async function handleSaveLog() {
    const token = getAccessToken();
    if (!token || busy) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Indica qué actividad realizaste.');
      return;
    }
    if (day > todayIso) {
      setError('Podrás registrar lo ocurrido cuando llegue este día.');
      return;
    }
    const parsedMinutes = minutesText.trim() ? Number(minutesText.trim()) : null;
    if (
      parsedMinutes !== null &&
      (!Number.isInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 1440)
    ) {
      setError('Si indicas una duración, usa minutos enteros positivos.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await saveLifeActivityLog(token, {
      day,
      source: selectedActivityId ? 'HABITUAL' : 'SPONTANEOUS',
      lifeActivityId: selectedActivityId,
      title: cleanTitle,
      status,
      actualMinutes: parsedMinutes,
      note: note.trim() || null,
      linkedPlanId: linkedPlanId || null,
    });
    setBusy(false);
    if (!res.ok || !res.log) {
      setError(res.message ?? 'No se pudo guardar el registro.');
      return;
    }
    onLogged(res.log);
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={mode === 'menu' ? '¿Qué quieres hacer?' : 'Algo que hice.'}
      description={
        mode === 'menu'
          ? 'Reconoce algo de tu vida o dale un lugar a lo que viene.'
          : 'No hace falta que estuviera en tus planes.'
      }
      actions={
        mode === 'spontaneous' ? (
          <div className={styles.footer}>
            <Button
              variant="primary"
              size="lg"
              block
              loading={busy}
              loadingLabel="Guardando…"
              disabled={!title.trim()}
              onClick={() => void handleSaveLog()}
            >
              Guardar lo que hice
            </Button>
            <Button variant="ghost" block disabled={busy} onClick={() => setMode('menu')}>
              Volver
            </Button>
          </div>
        ) : (
          <Button variant="ghost" block onClick={onClose}>
            Cerrar
          </Button>
        )
      }
    >
      {mode === 'menu' ? (
        <div className={styles.body}>
          <div className={styles.menuList}>
            <button type="button" className={styles.menuBtn} onClick={() => setMode('spontaneous')}>
              <span className={`${styles.menuIcon} ${styles.menuIconGreen}`} aria-hidden="true">
                <Check size={18} />
              </span>
              <span className={styles.menuCopy}>
                <strong>Registrar algo que hice</strong>
                <span>Algo que ya ocurrió.</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => {
                onClose();
                router.push(`/semana?dia=${encodeURIComponent(todayIso)}`);
              }}
            >
              <span className={`${styles.menuIcon} ${styles.menuIconBlue}`} aria-hidden="true">
                <Calendar size={18} />
              </span>
              <span className={styles.menuCopy}>
                <strong>Organizar una actividad</strong>
                <span>Algo que quiero hacer próximamente.</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => {
                onClose();
                onOpenReflection();
              }}
            >
              <span className={`${styles.menuIcon} ${styles.menuIconViolet}`} aria-hidden="true">
                <BookOpen size={18} />
              </span>
              <span className={styles.menuCopy}>
                <strong>Guardar una reflexión</strong>
                <span>Algo que quiero recordar o comprender.</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => {
                onClose();
                router.push('/disenar');
              }}
            >
              <span className={styles.menuIcon} aria-hidden="true">
                <Compass size={18} />
              </span>
              <span className={styles.menuCopy}>
                <strong>Anotar algo que quiero cambiar</strong>
                <span>Una intención que puedo desarrollar.</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.noObligations}>
            <span className={styles.noObligationsEyebrow}>Sin obligaciones</span>
            <p>No necesitas crear un plan, indicar una duración ni modificar tu rutina para reconocer algo que pasó.</p>
          </div>
        </div>
      ) : (
        <div className={styles.body}>
          {activities.length > 0 ? (
            <div className={styles.field}>
              <span className={styles.fieldLabel}>De tu rutina habitual (opcional)</span>
              <div className={styles.chipRow}>
                {activities.slice(0, 8).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    className={`${styles.chip} ${selectedActivityId === act.id ? styles.chipActive : ''}`}
                    onClick={() => pickHabitual(act)}
                  >
                    {act.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <label className={styles.field}>
            <span className={styles.fieldLabel}>¿Qué hiciste?</span>
            <input
              type="text"
              className={styles.input}
              maxLength={140}
              placeholder="Ej. Salir a caminar, leer 20 minutos…"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (selectedActivityId) setSelectedActivityId(null);
              }}
            />
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>¿Cómo fue?</span>
            <div className={styles.statusRow} role="radiogroup" aria-label="Estado de la actividad">
              <button
                type="button"
                role="radio"
                aria-checked={status === 'DONE'}
                className={`${styles.statusBtn} ${status === 'DONE' ? styles.statusBtnActive : ''}`}
                onClick={() => setStatus('DONE')}
              >
                Realizada
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={status === 'PARTIAL'}
                className={`${styles.statusBtn} ${status === 'PARTIAL' ? styles.statusBtnActive : ''}`}
                onClick={() => setStatus('PARTIAL')}
              >
                Parcial
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={status === 'SKIPPED'}
                className={`${styles.statusBtn} ${status === 'SKIPPED' ? styles.statusBtnActive : ''}`}
                onClick={() => setStatus('SKIPPED')}
              >
                No realizada
              </button>
            </div>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>
              {day < todayIso ? 'Fecha (registro retrospectivo)' : 'Fecha'}
            </span>
            <input
              type="date"
              max={todayIso}
              className={styles.input}
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
                setError(null);
              }}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Duración en minutos (opcional)</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              className={styles.input}
              placeholder="No indicada"
              value={minutesText}
              onChange={(event) => setMinutesText(event.target.value)}
            />
          </label>

          {plans.length > 0 ? (
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Relacionar con un cambio (opcional)</span>
              <select
                className={styles.select}
                value={linkedPlanId}
                onChange={(event) => setLinkedPlanId(event.target.value)}
              >
                <option value="">Ninguno</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Algo que quieras recordar (opcional)</span>
            <textarea
              className={styles.textarea}
              rows={2}
              maxLength={1500}
              placeholder="Escribe si te apetece…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>

          <p className={styles.helper}>
            Este registro no modifica tu rutina habitual ni se suma a tu presupuesto de 168 h.
          </p>

          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </BottomSheet>
  );
}
