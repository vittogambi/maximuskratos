'use client';

import { ChevronDown, ChevronLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MemberLoading } from '@/components/member/MemberState';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceToggle } from '@/components/ui/ChoiceControl';
import { TextAreaField } from '@/components/ui/Field';
import { formatWeekRange, addDays } from '@/lib/week-screen';
import { getAccessToken } from '@/lib/auth-storage';
import {
  confirmMenA1WeekPrep,
  fetchMenA1WeekPrep,
  newCommandKey,
  saveMenA1WeekPrep,
  type MenA1WeekPrepView,
} from '@/lib/intervention-api';
import styles from './MenA1PrioritiesWorkspace.module.css';

type PriorityRow = { id: string; advance: string; recognize: string; nextStep: string };

function emptyPriority(): PriorityRow {
  return { id: `p-${Math.random().toString(36).slice(2, 9)}`, advance: '', recognize: '', nextStep: '' };
}

export function MenA1PrioritiesWorkspace({ territory, planId, weekStart }: { territory: string; planId: string; weekStart?: string }) {
  const [view, setView] = useState<MenA1WeekPrepView | null>(null);
  const [priorities, setPriorities] = useState<PriorityRow[]>([emptyPriority()]);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'edit' | 'check' | 'summary'>('edit');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const saveKeyRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    const row = await fetchMenA1WeekPrep(token, territory, planId, weekStart);
    setView(row);
    const list = row.prep.priorities.length ? row.prep.priorities : [emptyPriority()];
    setPriorities(list.slice(0, row.maxPriorities));
    setPrimaryId(row.prep.primaryId ?? (list.length === 1 ? list[0]?.id ?? null : null));
    if (row.status === 'CONFIRMED' || row.status === 'FROZEN') setPhase('summary');
    const exp: Record<string, boolean> = {};
    list.slice(0, row.maxPriorities).forEach((p, i) => { exp[p.id] = i === 0; });
    setExpanded(exp);
  }, [territory, planId, weekStart]);

  useEffect(() => { void load().catch((err: Error) => { setMessage(err.message); setStatus('error'); }); }, [load]);

  function updateRow(id: string, field: keyof PriorityRow, value: string) {
    setPriorities((rows) => rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    setStatus('idle');
  }

  async function persistDraft() {
    const token = getAccessToken();
    if (!token || !view?.editable) return;
    if (!saveKeyRef.current) saveKeyRef.current = newCommandKey(`prep-${planId}`);
    setStatus('saving');
    setMessage('');
    try {
      const row = await saveMenA1WeekPrep(token, territory, planId, {
        weekStart: view.weekStart,
        commandKey: saveKeyRef.current,
        payload: { priorities, primaryId: primaryId ?? priorities[0]?.id ?? null, prepConfirmedAt: null },
      });
      setView(row);
      setStatus('saved');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo guardar. Tu texto sigue aquí.');
      setStatus('error');
    }
  }

  async function confirmPrep() {
    const token = getAccessToken();
    if (!token || !view?.editable) return;
    setStatus('saving');
    setMessage('');
    try {
      await saveMenA1WeekPrep(token, territory, planId, {
        weekStart: view.weekStart,
        commandKey: saveKeyRef.current ?? newCommandKey(`prep-${planId}`),
        payload: { priorities, primaryId: primaryId ?? priorities[0]?.id ?? null, prepConfirmedAt: null },
      });
      const row = await confirmMenA1WeekPrep(token, territory, planId, {
        weekStart: view.weekStart,
        commandKey: newCommandKey(`prep-confirm-${planId}`),
      });
      setView(row);
      setPhase('summary');
      setStatus('saved');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo confirmar.');
      setStatus('error');
    }
  }

  const back = (
    <ButtonLink variant="ghost" className={styles.back} href={`/planes/${planId}`}>
      <ChevronLeft size={18} aria-hidden />
      Volver al plan
    </ButtonLink>
  );

  if (!view) {
    if (status === 'error') {
      return (
        <div className={styles.page}>
          {back}
          <section className={styles.alert} role="alert">
            <p className={styles.prose}>{message || 'No pudimos cargar tus prioridades. Inténtalo nuevamente.'}</p>
            <Button onClick={() => { setStatus('idle'); void load().catch((err: Error) => { setMessage(err.message); setStatus('error'); }); }}>
              Reintentar
            </Button>
          </section>
        </div>
      );
    }
    return (
      <div className={styles.page}>
        <MemberLoading label="Cargando tus prioridades" lines={2} />
      </div>
    );
  }

  const max = view.maxPriorities;
  const weekEnd = addDays(view.weekStart, 6);
  const occasions = view.load?.occasionsPerWeek ?? 1;
  const loadSummary = view.load
    ? `${view.load.weeklyMinutes} min esta semana, ${occasions} ${occasions === 1 ? 'acción programada' : 'acciones programadas'}`
    : null;
  const hasPriorityText = priorities.some((row) => row.advance.trim());

  return (
    <div className={styles.page}>
      {back}
      <header className={styles.head}>
        <h1 className={styles.title}>Prepara tus prioridades</h1>
        <div className={styles.strip}>
          <span>{formatWeekRange(view.weekStart, weekEnd)}</span>
          {loadSummary ? <span>{loadSummary}</span> : null}
        </div>
        {view.weekClosed ? <p role="status" className={styles.callout}>Esta semana ya cerró. Lo acordado queda como referencia.</p> : null}
        {status === 'saving' ? <p className={styles.meta} aria-live="polite">Guardando…</p> : null}
        {status === 'saved' && phase === 'edit' ? <p className={styles.meta} aria-live="polite">Borrador guardado.</p> : null}
        {status === 'error' && message ? <p className={styles.error} role="alert">{message}</p> : null}
      </header>

      <details className={styles.context}>
        <summary>
          Ver el resultado que buscas y qué cuidar
          <ChevronDown size={18} className={styles.summaryChevron} aria-hidden />
        </summary>
        <div className={styles.contextBody}>
          <p className={styles.prose}>{view.seeks}</p>
          {view.focusText ? <p className={styles.meta}>Meta: {view.focusText}</p> : null}
          {view.protectNote ? <p className={styles.meta}>Cuidar: {view.protectNote}</p> : null}
        </div>
      </details>

      {phase === 'edit' && view.editable ? (
        <>
          <section aria-label="Prioridades" className={styles.priorities}>
            {priorities.slice(0, max).map((row, index) => {
              const open = expanded[row.id] ?? index === 0;
              const focus = open && priorities.slice(0, max).findIndex((item, itemIndex) => expanded[item.id] ?? itemIndex === 0) === index;
              return (
                <Card key={row.id} tone={focus ? 'raised' : 'surface'} className={styles.priority} data-focus={focus || undefined}>
                  <Button
                    variant="ghost"
                    block
                    className={styles.toggle}
                    aria-expanded={open}
                    onClick={() => setExpanded({ ...expanded, [row.id]: !open })}
                  >
                    <span className={styles.toggleText}>
                      {max === 1 ? 'Tu prioridad' : `Prioridad ${index + 1}`}
                      {primaryId === row.id && priorities.length > 1 ? <span className={styles.badge}>Principal</span> : null}
                    </span>
                    <ChevronDown size={18} className={styles.chevron} aria-hidden />
                  </Button>
                  {open ? (
                    <div className={styles.fields}>
                      <TextAreaField label="¿Qué quieres dejar avanzado?" value={row.advance} onChange={(e) => updateRow(row.id, 'advance', e.target.value)} rows={2} />
                      <TextAreaField label="¿Cómo reconocerás ese avance?" value={row.recognize} onChange={(e) => updateRow(row.id, 'recognize', e.target.value)} rows={2} />
                      <TextAreaField label="¿Cuál es el siguiente paso?" value={row.nextStep} onChange={(e) => updateRow(row.id, 'nextStep', e.target.value)} rows={2} />
                      {priorities.length > 1 ? (
                        <ChoiceToggle
                          title="Prioridad principal"
                          selected={primaryId === row.id}
                          onSelect={() => setPrimaryId(row.id)}
                        />
                      ) : null}
                    </div>
                  ) : (
                    <p className={styles.preview}>{row.advance.trim() || 'Sin texto todavía'}</p>
                  )}
                </Card>
              );
            })}
            {max > 1 && priorities.length < max ? (
              <Button variant="ghost" className={styles.back} onClick={() => {
                const row = emptyPriority();
                setPriorities([...priorities, row]);
                setExpanded({ ...expanded, [row.id]: true });
              }}>
                + Añadir otra prioridad
              </Button>
            ) : null}
          </section>
          {!hasPriorityText ? (
            <p className={styles.meta}>Escribe al menos qué quieres dejar avanzado para revisar tu preparación.</p>
          ) : null}
          <div className={styles.actions}>
            <Button variant="primary" className={styles.action} disabled={status === 'saving' || !hasPriorityText} onClick={() => setPhase('check')}>
              Revisar antes de confirmar
            </Button>
            <Button className={styles.action} disabled={status === 'saving'} onClick={() => void persistDraft()}>
              Guardar borrador
            </Button>
          </div>
        </>
      ) : null}

      {phase === 'check' && view.editable ? (
        <section className={styles.panel} aria-labelledby="prep-check-title">
          <h2 id="prep-check-title" className={styles.panelTitle}>¿Cabe en tu semana?</h2>
          <p className={styles.prose}>Revisa que encaje con la carga acordada. Desde aquí no cambia la programación del plan.</p>
          <ul className={styles.list}>
            {priorities.filter((row) => row.advance.trim()).map((row) => (
              <li key={row.id} className={styles.item}>
                <p className={styles.body}>
                  {row.advance}
                  {primaryId === row.id && priorities.filter((p) => p.advance.trim()).length > 1 ? <span className={styles.badge}>Principal</span> : null}
                </p>
                <p className={styles.meta}>Siguiente paso: {row.nextStep.trim() || 'sin escribir'}</p>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button variant="primary" className={styles.action} loading={status === 'saving'} loadingLabel="Confirmando…" onClick={() => void confirmPrep()}>
              Confirmar preparación
            </Button>
            <Button className={styles.action} onClick={() => setPhase('edit')}>Ajustar prioridades</Button>
          </div>
          <p className={styles.meta}>Confirmar no marca la acción como hecha ni el resultado como conseguido.</p>
        </section>
      ) : null}

      {(phase === 'summary' || !view.editable) ? (
        <section className={styles.panel} aria-label="Resumen">
          <h2 className={styles.panelTitle}>Preparación confirmada</h2>
          <ul className={styles.list}>
            {view.prep.priorities.filter((row) => row.advance.trim()).map((row) => (
              <li key={row.id} className={styles.item}>
                <p className={styles.body}>
                  {row.advance}
                  {view.prep.primaryId === row.id && view.prep.priorities.length > 1 ? <span className={styles.badge}>Principal</span> : null}
                </p>
                {row.recognize.trim() ? <p className={styles.meta}>Lo reconocerás: {row.recognize}</p> : null}
                {row.nextStep.trim() ? <p className={styles.meta}>Siguiente paso: {row.nextStep}</p> : null}
              </li>
            ))}
          </ul>
          <ButtonLink variant="primary" className={styles.done} href={`/semana?planId=${planId}`}>
            Ir a mi semana
          </ButtonLink>
        </section>
      ) : null}
    </div>
  );
}
